import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Arc } from './arc';
import {
  applyStyle,
  drawControlPoints,
  drawCrispPillLabel,
  resolveLabelBadgeStyle,
  resolveShapeFillStyle,
} from '../../rendering/canvas-utils';

export class ArcPaneView implements IPrimitivePaneView {
  private _renderer: ArcPaneRenderer;

  constructor(drawing: Arc) {
    this._renderer = new ArcPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class ArcPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Arc;

  constructor(drawing: Arc) {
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

    const params = this._drawing.getArcParams(viewport);
    if (!params) return;

    const startPoint = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);
    const endPoint = this._drawing.anchorToPixel(this._drawing.anchors[1], viewport);
    if (!startPoint || !endPoint) return;

    const style = this._drawing.style;

    ctx.save();
    applyStyle(ctx, style, pixelRatio);

    if (params.isCollinear) {
      ctx.beginPath();
      ctx.moveTo(startPoint.x * pixelRatio, startPoint.y * pixelRatio);
      ctx.lineTo(endPoint.x * pixelRatio, endPoint.y * pixelRatio);
      ctx.stroke();
      ctx.restore();

      // Draw control points if selected
      const state = this._drawing.state;
      if (state === 'selected' || state === 'editing' || state === 'hovered') {
        const controlPoints = this._drawing.getControlPoints(viewport);
        drawControlPoints(ctx, controlPoints, null, pixelRatio);
      }
      return;
    }

    const { center, radius, startAngle, endAngle, anticlockwise } = params;
    const options = this._drawing.arcOptions;

    // Draw fill if enabled (circular segment)
    if (options.filled !== false && style.fillColor !== 'transparent') {
      ctx.fillStyle = resolveShapeFillStyle(
        style.fillColor,
        style.lineColor,
        options.fillOpacity,
        0.2
      );
      ctx.beginPath();
      ctx.arc(
        center.x * pixelRatio,
        center.y * pixelRatio,
        radius * pixelRatio,
        startAngle,
        endAngle,
        anticlockwise
      );
      ctx.closePath();
      ctx.fill();
    }

    // Draw arc stroke
    ctx.beginPath();
    ctx.arc(
      center.x * pixelRatio,
      center.y * pixelRatio,
      radius * pixelRatio,
      startAngle,
      endAngle,
      anticlockwise
    );
    ctx.stroke();

    ctx.restore();

    const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
    if (customLabel) {
      const midPt = this._drawing.anchorToPixel(this._drawing.anchors[2], viewport);
      if (midPt) {
        const badgeStyle = resolveLabelBadgeStyle(options, style.lineColor || '#2962FF', 'rgba(19, 23, 34, 0.86)', true);
        drawCrispPillLabel(
          ctx,
          customLabel,
          { x: midPt.x, y: midPt.y - 14 },
          { ...badgeStyle, align: 'center' },
          pixelRatio
        );
      }
    }

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
