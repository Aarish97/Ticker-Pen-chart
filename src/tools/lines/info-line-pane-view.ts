import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { InfoLine } from './info-line';
import { applyStyle, drawLine, drawControlPoints, drawTwoPointLineDecorations } from '../../rendering/canvas-utils';

export class InfoLinePaneView implements IPrimitivePaneView {
  private _renderer: InfoLinePaneRenderer;

  constructor(drawing: InfoLine) {
    this._renderer = new InfoLinePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class InfoLinePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: InfoLine;

  constructor(drawing: InfoLine) {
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

    // Draw line
    drawLine(ctx, start, end, pixelRatio);



    // Draw measurement stats + optional custom text uniformly via shared renderer
    const options = this._drawing.infoLineOptions;
    drawTwoPointLineDecorations(ctx, start, end, this._drawing, options, pixelRatio);

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
