import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Polyline } from './polyline';
import type { Point } from '../../core/types';
import { applyStyle, drawControlPoints, drawCrispPillLabel, resolveLabelBadgeStyle, resolveShapeFillStyle } from '../../rendering/canvas-utils';

export class PolylinePaneView implements IPrimitivePaneView {
  private _renderer: PolylinePaneRenderer;

  constructor(drawing: Polyline) {
    this._renderer = new PolylinePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class PolylinePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Polyline;

  constructor(drawing: Polyline) {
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
      if (p) points.push(p);
    }

    if (points.length < 2) return;

    const options = this._drawing.polylineOptions;

    applyStyle(ctx, this._drawing.style, pixelRatio);

    if (this._drawing.isClosed() && options.filled !== false && this._drawing.style.fillColor !== 'transparent') {
      ctx.save();
      ctx.fillStyle = resolveShapeFillStyle(
        this._drawing.style.fillColor || 'rgba(41, 98, 255, 0.12)',
        this._drawing.style.lineColor,
        options.fillOpacity,
        0.16
      );
      ctx.beginPath();
      ctx.moveTo(points[0].x * pixelRatio, points[0].y * pixelRatio);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x * pixelRatio, points[i].y * pixelRatio);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Draw the polyline
    ctx.beginPath();
    ctx.moveTo(points[0].x * pixelRatio, points[0].y * pixelRatio);

    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x * pixelRatio, points[i].y * pixelRatio);
    }
    if (this._drawing.isClosed()) ctx.closePath();

    ctx.stroke();

    const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
    if (customLabel && points.length > 0) {
      const avgX = points.reduce((s, p) => s + p.x, 0) / points.length;
      const avgY = points.reduce((s, p) => s + p.y, 0) / points.length;
      const badgeStyle = resolveLabelBadgeStyle(options, this._drawing.style.lineColor || '#2962FF', 'rgba(19, 23, 34, 0.86)', true);
      drawCrispPillLabel(ctx, customLabel, { x: avgX, y: avgY - 14 }, { ...badgeStyle, align: 'center' }, pixelRatio);
    }

    // Draw persistent subtle vertices when Show Vertices is active or selection/hover highlights
    const state = this._drawing.state;
    const isHighlighted = state === 'selected' || state === 'editing' || state === 'hovered';
    const vRad = options.vertexRadius ?? 4;
    if (options.showVertices && !isHighlighted) {
      const renderPoints = this._drawing.isClosed() ? points.slice(0, -1) : points;
      ctx.save();
      ctx.fillStyle = this._drawing.style.lineColor || '#2962FF';
      for (const p of renderPoints) {
        ctx.beginPath();
        ctx.arc(p.x * pixelRatio, p.y * pixelRatio, Math.max(2, vRad * 0.75) * pixelRatio, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (isHighlighted) {
      const renderPoints = this._drawing.isClosed() ? points.slice(0, -1) : points;
      const controlPoints = renderPoints.map((p, i) => ({
        index: i,
        x: p.x,
        y: p.y,
        radius: vRad,
      }));
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
