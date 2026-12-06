import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Rectangle } from './rectangle';
import type { Point } from '../../core/types';
import {
  applyStyle,
  drawRect,
  drawControlPoints,
  drawCrispPillLabel,
  drawDashedLine,
  formatShapeDimensionsLabel,
  resolveLabelBadgeStyle,
  resolveShapeFillStyle,
} from '../../rendering/canvas-utils';

export class RectanglePaneView implements IPrimitivePaneView {
  private _renderer: RectanglePaneRenderer;

  constructor(drawing: Rectangle) {
    this._renderer = new RectanglePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class RectanglePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Rectangle;

  constructor(drawing: Rectangle) {
    this._drawing = drawing;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope: BitmapCoordinatesRenderingScope) => {
      this.drawImpl(scope);
    });
  }

  private drawImpl(scope: BitmapCoordinatesRenderingScope): void {
    const { context: ctx, horizontalPixelRatio } = scope;
    const pixelRatio = horizontalPixelRatio;

    const viewport = this._drawing.getViewport();
    if (!viewport) return;
    if (!this._drawing.options.visible) return;
    if (!this._drawing.isValid()) return;

    const anchors = this._drawing.anchors;
    const p1 = this._drawing.anchorToPixel(anchors[0], viewport);
    const p2 = this._drawing.anchorToPixel(anchors[1], viewport);

    if (!p1 || !p2) return;

    const opts = this._drawing.rectangleOptions;
    const rawLeft = Math.min(p1.x, p2.x);
    const rawRight = Math.max(p1.x, p2.x);
    const drawLeft = opts.extendLeft ? 0 : rawLeft;
    const drawRight = opts.extendRight ? viewport.width : rawRight;
    const topY = Math.min(p1.y, p2.y);
    const width = Math.max(0, drawRight - drawLeft);
    const height = Math.abs(p2.y - p1.y);
    const topLeft: Point = { x: drawLeft, y: topY };

    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Draw fill if enabled
    if (opts.filled !== false && this._drawing.style.fillColor !== 'transparent') {
      ctx.fillStyle = resolveShapeFillStyle(
        this._drawing.style.fillColor,
        this._drawing.style.lineColor,
        opts.fillOpacity,
        0.2
      );
      ctx.fillRect(
        topLeft.x * pixelRatio,
        topLeft.y * pixelRatio,
        width * pixelRatio,
        height * pixelRatio
      );
    }

    // Draw border
    drawRect(ctx, topLeft, width, height, false, pixelRatio);

    // Draw horizontal middle line if enabled
    if (opts.showMiddleLine && height > 2) {
      const midY = topY + height / 2;
      drawDashedLine(ctx, { x: drawLeft, y: midY }, { x: drawRight, y: midY }, [4, 4], pixelRatio);
    }

    const boxCenterX = (rawLeft + rawRight) / 2;
    const boxCenterY = topY + height / 2;

    // Draw dimensions or custom text label inside rectangle
    const customLabel = opts.showLabel !== false ? (opts.labelText || '').trim() : '';
    const pr = this._drawing.getPriceRange();
    const metricLabel = formatShapeDimensionsLabel(
      pr.range,
      {
        showDimensions: opts.showDimensions,
        dimensionSymbol: opts.dimensionSymbol,
        showPercentChange: opts.showPercentChange,
        basePrice: pr.min,
        showBars: opts.showBars,
        anchors: this._drawing.anchors,
      },
      'Δ'
    );
    const combinedLabel = [customLabel, metricLabel].filter(Boolean).join(' · ');
    if (combinedLabel) {
      const hAlign = opts.labelAlign ?? 'center';
      const vAlign = opts.labelVAlign ?? 'middle';
      const badgeStyle = resolveLabelBadgeStyle(
        opts,
        this._drawing.style.lineColor || '#2962FF',
        'rgba(19, 23, 34, 0.86)',
        Boolean(customLabel)
      );
      const pillH = (badgeStyle.fontSize ?? 11) + 6;
      const padX = Math.min(Math.max(0, (rawRight - rawLeft) / 2), 10);
      const padY = Math.min(Math.max(0, height / 2), Math.max(12, Math.round(pillH / 2 + 4)));
      const labelX = hAlign === 'left' ? rawLeft + padX : hAlign === 'right' ? Math.max(rawLeft + padX, rawRight - padX) : boxCenterX;
      const labelY = vAlign === 'top' ? topY + padY : vAlign === 'bottom' ? Math.max(topY + padY, topY + height - padY) : boxCenterY;
      drawCrispPillLabel(
        ctx,
        combinedLabel,
        { x: labelX, y: labelY },
        { ...badgeStyle, align: hAlign },
        pixelRatio
      );
    }

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
