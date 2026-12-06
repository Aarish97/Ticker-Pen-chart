import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Arrow } from './arrow';
import { applyStyle, drawLine, drawControlPoints, drawTwoPointLineDecorations } from '../../rendering/canvas-utils';

export class ArrowPaneView implements IPrimitivePaneView {
  private _renderer: ArrowPaneRenderer;

  constructor(drawing: Arrow) {
    this._renderer = new ArrowPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class ArrowPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Arrow;

  constructor(drawing: Arrow) {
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

    // Draw the line
    drawLine(ctx, start, end, pixelRatio);

    const arrowOpts = this._drawing.arrowOptions;
    drawTwoPointLineDecorations(
      ctx,
      start,
      end,
      this._drawing,
      {
        ...arrowOpts,
        showDistance: false,
        rightArrow: true,
        leftArrow: Boolean(arrowOpts.showBothEnds),
        arrowSize: arrowOpts.arrowSize ?? 12,
      },
      pixelRatio
    );

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
