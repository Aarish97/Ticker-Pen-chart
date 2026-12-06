import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { ExtendedLine } from './extended-line';
import { extendLineToViewport } from '../../core/geometry';
import { applyStyle, drawLine, drawControlPoints, drawTwoPointLineDecorations } from '../../rendering/canvas-utils';

export class ExtendedLinePaneView implements IPrimitivePaneView {
  private _renderer: ExtendedLinePaneRenderer;

  constructor(drawing: ExtendedLine) {
    this._renderer = new ExtendedLinePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class ExtendedLinePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: ExtendedLine;

  constructor(drawing: ExtendedLine) {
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
    const start = this._drawing.anchorToPixel(anchors[0], viewport);
    const end = this._drawing.anchorToPixel(anchors[1], viewport);

    if (!start || !end) return;

    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Extend line in both directions
    const extended = extendLineToViewport(
      start,
      end,
      viewport.width,
      viewport.height,
      true,
      true
    );

    drawLine(ctx, extended.start, extended.end, pixelRatio);

    drawTwoPointLineDecorations(ctx, start, end, this._drawing, { ...this._drawing.extendedLineOptions, showDistance: false }, pixelRatio);

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
