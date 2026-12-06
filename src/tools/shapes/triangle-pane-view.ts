import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Triangle } from './triangle';
import type { Point } from '../../core/types';
import {
  applyStyle,
  drawControlPoints,
  drawCrispPillLabel,
  resolveLabelBadgeStyle,
  resolveShapeFillStyle,
} from '../../rendering/canvas-utils';

export class TrianglePaneView implements IPrimitivePaneView {
  private _renderer: TrianglePaneRenderer;

  constructor(drawing: Triangle) {
    this._renderer = new TrianglePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class TrianglePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Triangle;

  constructor(drawing: Triangle) {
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
    const points: Point[] = [];
    for (const anchor of anchors) {
      const p = this._drawing.anchorToPixel(anchor, viewport);
      if (!p) return;
      points.push(p);
    }

    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Draw the triangle
    ctx.beginPath();
    ctx.moveTo(points[0].x * pixelRatio, points[0].y * pixelRatio);
    ctx.lineTo(points[1].x * pixelRatio, points[1].y * pixelRatio);
    ctx.lineTo(points[2].x * pixelRatio, points[2].y * pixelRatio);
    ctx.closePath();

    const opts = this._drawing.triangleOptions;

    // Fill if enabled
    if (opts.filled !== false && this._drawing.style.fillColor !== 'transparent') {
      ctx.fillStyle = resolveShapeFillStyle(
        this._drawing.style.fillColor,
        this._drawing.style.lineColor,
        opts.fillOpacity,
        0.2
      );
      ctx.fill();
    }

    ctx.stroke();

    const customLabel = opts.showLabel !== false ? (opts.labelText || '').trim() : '';
    if (customLabel) {
      const cx = (points[0].x + points[1].x + points[2].x) / 3;
      const cy = (points[0].y + points[1].y + points[2].y) / 3;
      const badgeStyle = resolveLabelBadgeStyle(opts, this._drawing.style.lineColor || '#2962FF', 'rgba(19, 23, 34, 0.86)', true);
      drawCrispPillLabel(
        ctx,
        customLabel,
        { x: cx, y: cy },
        { ...badgeStyle, align: 'center' },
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
