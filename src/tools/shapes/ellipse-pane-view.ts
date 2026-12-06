import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Ellipse } from './ellipse';
import {
  applyStyle,
  drawControlPoints,
  drawCrispPillLabel,
  formatShapeDimensionsLabel,
  resolveLabelBadgeStyle,
  resolveShapeFillStyle,
} from '../../rendering/canvas-utils';

export class EllipsePaneView implements IPrimitivePaneView {
  private _renderer: EllipsePaneRenderer;

  constructor(drawing: Ellipse) {
    this._renderer = new EllipsePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class EllipsePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Ellipse;

  constructor(drawing: Ellipse) {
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

    const params = this._drawing.getEllipseParams(viewport);
    if (!params) return;

    const { center, radiusX, radiusY } = params;
    const options = this._drawing.ellipseOptions;
    const style = this._drawing.style;

    ctx.save();
    applyStyle(ctx, style, pixelRatio);

    // Draw fill if enabled
    if (options.filled !== false && style.fillColor !== 'transparent') {
      ctx.fillStyle = resolveShapeFillStyle(
        style.fillColor,
        style.lineColor,
        options.fillOpacity,
        0.2
      );
      ctx.beginPath();
      ctx.ellipse(
        center.x * pixelRatio,
        center.y * pixelRatio,
        radiusX * pixelRatio,
        radiusY * pixelRatio,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // Draw stroke
    ctx.beginPath();
    ctx.ellipse(
      center.x * pixelRatio,
      center.y * pixelRatio,
      radiusX * pixelRatio,
      radiusY * pixelRatio,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    if (options.showCenterPoint) {
      ctx.fillStyle = style.lineColor || '#2962FF';
      ctx.beginPath();
      ctx.arc(center.x * pixelRatio, center.y * pixelRatio, 3 * pixelRatio, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
    const span = this._drawing.anchors.length >= 2
      ? Math.abs(this._drawing.anchors[1].price - this._drawing.anchors[0].price)
      : 0;
    const baseP = this._drawing.anchors.length >= 2
      ? Math.min(this._drawing.anchors[0].price, this._drawing.anchors[1].price)
      : 0;
    const metricLabel = this._drawing.anchors.length >= 2
      ? formatShapeDimensionsLabel(
          span,
          {
            showDimensions: options.showDimensions,
            dimensionSymbol: options.dimensionSymbol,
            showPercentChange: options.showPercentChange,
            basePrice: baseP,
            showBars: options.showBars,
            anchors: this._drawing.anchors,
          },
          'Δ'
        )
      : '';
    const combinedLabel = [customLabel, metricLabel].filter(Boolean).join(' · ');
    if (combinedLabel) {
      const hAlign = options.labelAlign ?? 'center';
      const vAlign = options.labelVAlign ?? 'middle';
      const badgeStyle = resolveLabelBadgeStyle(
        options,
        style.lineColor || '#2962FF',
        'rgba(19, 23, 34, 0.86)',
        Boolean(customLabel)
      );
      const pillH = (badgeStyle.fontSize ?? 11) + 6;
      const offsetY = Math.max(16, Math.round(pillH / 2 + 8));
      const horizOffset = radiusX > 28 ? Math.max(10, radiusX - 12) : Math.max(8, radiusX * 0.65);
      const labelX = hAlign === 'left' ? center.x - horizOffset : hAlign === 'right' ? center.x + horizOffset : center.x;
      const labelY = vAlign === 'top' ? center.y - offsetY : vAlign === 'bottom' ? center.y + offsetY : center.y;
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
