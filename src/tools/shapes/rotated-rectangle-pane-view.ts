import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { RotatedRectangle } from './rotated-rectangle';
import {
  applyStyle,
  drawControlPoints,
  drawCrispPillLabel,
  drawDashedLine,
  drawLine,
  formatShapeDimensionsLabel,
  resolveLabelBadgeStyle,
  resolveShapeFillStyle,
} from '../../rendering/canvas-utils';

export class RotatedRectanglePaneView implements IPrimitivePaneView {
  private _renderer: RotatedRectanglePaneRenderer;

  constructor(drawing: RotatedRectangle) {
    this._renderer = new RotatedRectanglePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class RotatedRectanglePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: RotatedRectangle;

  constructor(drawing: RotatedRectangle) {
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
    // Keep the first edge visible while the user is placing the second
    // anchor. The remaining two corners are created by the third anchor.
    if (this._drawing.anchors.length === 2) {
      const first = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);
      const second = this._drawing.anchorToPixel(this._drawing.anchors[1], viewport);
      if (!first || !second) return;
      applyStyle(ctx, this._drawing.style, pixelRatio);
      drawLine(ctx, first, second, pixelRatio);
      if (this._drawing.state === 'selected' || this._drawing.state === 'editing' || this._drawing.state === 'hovered') {
        drawControlPoints(ctx, [
          { index: 0, x: first.x, y: first.y, radius: 6 },
          { index: 1, x: second.x, y: second.y, radius: 6 },
        ], null, pixelRatio);
      }
      return;
    }
    if (!this._drawing.isValid()) return;

    const corners = this._drawing.getCorners(viewport);
    if (!corners || corners.length < 4) return;

    applyStyle(ctx, this._drawing.style, pixelRatio);

    const opts = this._drawing.rotatedRectangleOptions;

    // Draw fill if enabled
    if (opts.filled !== false && this._drawing.style.fillColor !== 'transparent') {
      ctx.fillStyle = resolveShapeFillStyle(
        this._drawing.style.fillColor,
        this._drawing.style.lineColor,
        opts.fillOpacity,
        0.2
      );
      ctx.beginPath();
      ctx.moveTo(corners[0].x * pixelRatio, corners[0].y * pixelRatio);
      for (let i = 1; i < corners.length; i++) {
        ctx.lineTo(corners[i].x * pixelRatio, corners[i].y * pixelRatio);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Draw border
    ctx.beginPath();
    ctx.moveTo(corners[0].x * pixelRatio, corners[0].y * pixelRatio);
    for (let i = 1; i < corners.length; i++) {
      ctx.lineTo(corners[i].x * pixelRatio, corners[i].y * pixelRatio);
    }
    ctx.closePath();
    ctx.stroke();

    if (opts.showMiddleLine) {
      const midA = { x: (corners[0].x + corners[3].x) / 2, y: (corners[0].y + corners[3].y) / 2 };
      const midB = { x: (corners[1].x + corners[2].x) / 2, y: (corners[1].y + corners[2].y) / 2 };
      drawDashedLine(ctx, midA, midB, [4, 4], pixelRatio);
    }

    const customLabel = opts.showLabel !== false ? (opts.labelText || '').trim() : '';
    const metricLabel = (opts.showDimensions || opts.showPercentChange || opts.showBars) && this._drawing.anchors.length >= 3
      ? (() => {
          const prices = this._drawing.anchors.map((a) => a.price);
          const minP = Math.min(...prices);
          const span = Math.max(...prices) - minP;
          return formatShapeDimensionsLabel(
            span,
            {
              showDimensions: opts.showDimensions,
              dimensionSymbol: opts.dimensionSymbol,
              showPercentChange: opts.showPercentChange,
              basePrice: minP,
              showBars: opts.showBars,
              anchors: this._drawing.anchors,
            },
            'Δ'
          );
        })()
      : '';
    const combinedLabel = [customLabel, metricLabel].filter(Boolean).join(' · ');
    if (combinedLabel) {
      const xs = corners.map((c) => c.x);
      const ys = corners.map((c) => c.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const hAlign = opts.labelAlign ?? 'center';
      const vAlign = opts.labelVAlign ?? 'middle';
      const badgeStyle = resolveLabelBadgeStyle(
        opts,
        this._drawing.style.lineColor || '#2962FF',
        'rgba(19, 23, 34, 0.86)',
        Boolean(customLabel)
      );
      const pillH = (badgeStyle.fontSize ?? 11) + 6;
      const padX = Math.min(Math.max(0, (maxX - minX) / 2), 14);
      const padY = Math.min(Math.max(0, (maxY - minY) / 2), Math.max(12, Math.round(pillH / 2 + 6)));
      const labelX = hAlign === 'left' ? minX + padX : hAlign === 'right' ? maxX - padX : cx;
      const labelY = vAlign === 'top' ? minY + padY : vAlign === 'bottom' ? maxY - padY : cy;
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
