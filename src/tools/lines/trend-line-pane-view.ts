import type {
  IPrimitivePaneView,
  IPrimitivePaneRenderer,
} from 'lightweight-charts';
import type {
  CanvasRenderingTarget2D,
  BitmapCoordinatesRenderingScope,
} from 'fancy-canvas';

import type { TrendLine } from './trend-line';
import type { Point, Viewport } from '../../core/types';
import { extendLineToViewport } from '../../core/geometry';
import { applyStyle, drawLine, drawControlPoints, drawTwoPointLineDecorations } from '../../rendering/canvas-utils';

/**
 * Specialized pane view for TrendLine with label support
 */
export class TrendLinePaneView implements IPrimitivePaneView {
  private _renderer: TrendLinePaneRenderer;

  constructor(drawing: TrendLine) {
    this._renderer = new TrendLinePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

/**
 * Renderer for TrendLine
 */
class TrendLinePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: TrendLine;

  constructor(drawing: TrendLine) {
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

    // Get viewport
    const viewport = this._drawing.getViewport();
    if (!viewport) return;

    // Check visibility
    if (!this._drawing.options.visible) return;

    // Check validity
    if (!this._drawing.isValid()) return;

    // Get anchor points
    const anchors = this._drawing.anchors;
    const start = this._drawing.anchorToPixel(anchors[0], viewport);
    const end = this._drawing.anchorToPixel(anchors[1], viewport);

    if (!start || !end) return;

    // Apply style
    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Render line with extensions
    this.renderLine(ctx, start, end, viewport, pixelRatio);

    // Render labels if enabled
    this.renderLabels(ctx, start, end, pixelRatio);

    // Draw control points if selected, editing, or hovered
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, this._drawing.style.lineColor);
    }
  }

  private renderLine(
    ctx: CanvasRenderingContext2D,
    start: Point,
    end: Point,
    viewport: Viewport,
    pixelRatio: number
  ): void {
    let drawStart = start;
    let drawEnd = end;

    const options = this._drawing.options;

    // Extend line if needed
    if (options.extendLeft || options.extendRight) {
      const extended = extendLineToViewport(
        start,
        end,
        viewport.width,
        viewport.height,
        options.extendLeft ?? false,
        options.extendRight ?? false
      );
      drawStart = extended.start;
      drawEnd = extended.end;
    }

    drawLine(ctx, drawStart, drawEnd, pixelRatio);
  }

  private renderLabels(
    ctx: CanvasRenderingContext2D,
    start: Point,
    end: Point,
    pixelRatio: number
  ): void {
    const options = this._drawing.trendLineOptions;
    drawTwoPointLineDecorations(ctx, start, end, this._drawing, { ...options, showDistance: false }, pixelRatio);
  }
}
