import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Circle } from './circle';
import { distanceBetweenPoints } from '../../core/geometry';
import {
  applyStyle,
  drawCircle,
  drawControlPoints,
  drawCrispPillLabel,
  formatShapeDimensionsLabel,
  resolveLabelBadgeStyle,
  resolveShapeFillStyle,
} from '../../rendering/canvas-utils';

export class CirclePaneView implements IPrimitivePaneView {
  private _renderer: CirclePaneRenderer;

  constructor(drawing: Circle) {
    this._renderer = new CirclePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class CirclePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Circle;

  constructor(drawing: Circle) {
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
    const center = this._drawing.anchorToPixel(anchors[0], viewport);
    const edge = this._drawing.anchorToPixel(anchors[1], viewport);

    if (!center || !edge) return;

    const radius = distanceBetweenPoints(center, edge);

    const opts = this._drawing.circleOptions;
    const isFilled = opts.filled !== false && this._drawing.style.fillColor !== 'transparent';
    applyStyle(ctx, this._drawing.style, pixelRatio);

    if (isFilled) {
      ctx.fillStyle = resolveShapeFillStyle(
        this._drawing.style.fillColor,
        this._drawing.style.lineColor,
        opts.fillOpacity,
        0.2
      );
    }

    drawCircle(ctx, center, radius, isFilled, pixelRatio);

    if (opts.showCenterPoint) {
      ctx.save();
      ctx.fillStyle = this._drawing.style.lineColor || '#2962FF';
      ctx.beginPath();
      ctx.arc(center.x * pixelRatio, center.y * pixelRatio, 3 * pixelRatio, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const customLabel = opts.showLabel !== false ? (opts.labelText || '').trim() : '';
    const radiusSpan = anchors.length >= 2 ? Math.abs(anchors[1].price - anchors[0].price) : 0;
    const metricLabel = anchors.length >= 2
      ? formatShapeDimensionsLabel(
          radiusSpan,
          {
            showDimensions: opts.showDimensions,
            dimensionSymbol: opts.dimensionSymbol,
            showPercentChange: opts.showPercentChange,
            basePrice: Math.min(anchors[0].price, anchors[1].price),
            showBars: opts.showBars,
            anchors,
          },
          'R:'
        )
      : '';
    const combinedLabel = [customLabel, metricLabel].filter(Boolean).join(' · ');
    if (combinedLabel) {
      const hAlign = opts.labelAlign ?? 'center';
      const vAlign = opts.labelVAlign ?? 'top';
      const badgeStyle = resolveLabelBadgeStyle(
        opts,
        this._drawing.style.lineColor || '#2962FF',
        'rgba(19, 23, 34, 0.86)',
        Boolean(customLabel)
      );
      const pillH = (badgeStyle.fontSize ?? 11) + 6;
      const offsetY = Math.max(16, Math.round(pillH / 2 + 8));
      const horizOffset = radius > 30 ? Math.max(12, radius - 14) : Math.max(12, radius * 0.7);
      const labelX = hAlign === 'left' ? center.x - horizOffset : hAlign === 'right' ? center.x + horizOffset : center.x;
      const labelY = vAlign === 'bottom' ? center.y + offsetY : vAlign === 'middle' ? center.y : center.y - offsetY;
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
