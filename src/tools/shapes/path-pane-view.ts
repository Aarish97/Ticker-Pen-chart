import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Path } from './path';
import type { Point } from '../../core/types';
import { applyStyle, drawControlPoints, drawCrispPillLabel, drawFilledArrowHead, resolveLabelBadgeStyle, resolveShapeFillStyle } from '../../rendering/canvas-utils';

export class PathPaneView implements IPrimitivePaneView {
  private _renderer: PathPaneRenderer;

  constructor(drawing: Path) {
    this._renderer = new PathPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class PathPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Path;

  constructor(drawing: Path) {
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

    const options = this._drawing.pathOptions;

    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Draw fill if enabled and closed
    if (options.filled && options.closed && this._drawing.style.fillColor !== 'transparent') {
      ctx.fillStyle = resolveShapeFillStyle(
        this._drawing.style.fillColor,
        this._drawing.style.lineColor,
        options.fillOpacity,
        0.2
      );
      ctx.beginPath();
      ctx.moveTo(points[0].x * pixelRatio, points[0].y * pixelRatio);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x * pixelRatio, points[i].y * pixelRatio);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Draw the path
    ctx.beginPath();
    ctx.moveTo(points[0].x * pixelRatio, points[0].y * pixelRatio);

    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x * pixelRatio, points[i].y * pixelRatio);
    }

    if (options.closed) {
      ctx.closePath();
    }

    ctx.stroke();

    // Draw arrow at the end of the path if not closed and enabled
    if (!options.closed && options.showEndArrow !== false && points.length >= 2) {
      const lastIdx = points.length - 1;
      const secondLastIdx = points.length - 2;
      const start = points[secondLastIdx];
      const end = points[lastIdx];

      ctx.fillStyle = ctx.strokeStyle;
      drawFilledArrowHead(ctx, start, end, options.arrowSize ?? 10, pixelRatio);
    }

    const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
    if (customLabel && points.length > 0) {
      const midPt = points[Math.floor(points.length / 2)];
      const badgeStyle = resolveLabelBadgeStyle(options, this._drawing.style.lineColor || '#2962FF', 'rgba(19, 23, 34, 0.86)', true);
      drawCrispPillLabel(ctx, customLabel, { x: midPt.x, y: midPt.y - 16 }, { ...badgeStyle, align: 'center' }, pixelRatio);
    }

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = points.map((p, i) => ({
        index: i,
        x: p.x,
        y: p.y,
        radius: 6,
      }));
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
