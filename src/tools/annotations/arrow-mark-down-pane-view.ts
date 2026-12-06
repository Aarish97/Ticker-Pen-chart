import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { ArrowMarkDown } from './arrow-mark-down';
import { drawControlPoints, drawCrispPillLabel, resolveLabelBadgeStyle } from '../../rendering/canvas-utils';

export class ArrowMarkDownPaneView implements IPrimitivePaneView {
  private _renderer: ArrowMarkDownPaneRenderer;

  constructor(drawing: ArrowMarkDown) {
    this._renderer = new ArrowMarkDownPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'top';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class ArrowMarkDownPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: ArrowMarkDown;

  constructor(drawing: ArrowMarkDown) {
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

    const vertices = this._drawing.getArrowVertices(viewport);
    if (!vertices || vertices.length < 3) return;

    const style = this._drawing.style;

    ctx.save();
    ctx.setLineDash([]);

    // Draw filled arrow
    ctx.beginPath();
    ctx.moveTo(vertices[0].x * pixelRatio, vertices[0].y * pixelRatio);
    for (let i = 1; i < vertices.length; i++) {
      ctx.lineTo(vertices[i].x * pixelRatio, vertices[i].y * pixelRatio);
    }
    ctx.closePath();

    ctx.fillStyle = style.lineColor;
    ctx.fill();

    // Smooth rounded stroke for edges
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = style.lineColor;
    ctx.lineWidth = 4 * pixelRatio;
    ctx.stroke();

    ctx.restore();

    const opts = this._drawing.arrowOptions;
    const customLabel = opts.showLabel !== false ? (opts.labelText || '').trim() : '';
    if (customLabel) {
      const badgeStyle = resolveLabelBadgeStyle(opts, style.lineColor, 'rgba(19, 23, 34, 0.88)', true);
      drawCrispPillLabel(
        ctx,
        customLabel,
        { x: vertices[0].x, y: vertices[1].y - Math.max(14, (badgeStyle.fontSize ?? 11) + 4) },
        { ...badgeStyle, align: opts.labelAlign ?? 'center' },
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
