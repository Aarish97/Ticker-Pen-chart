import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { ControlPoint, DrawingStyle, Point } from '../../core/types';
import { getBarsPatternModePrice, type BarsPattern } from './bars-pattern';
import { applyStyle, drawCandlestickBar, drawControlPoints, drawLine } from '../../rendering/canvas-utils';
import { isPeriodVisible } from './anchored-vwap-pane-view';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

/**
 * Draw the TradingView Bars-Pattern vertical creation bracket:
 * full-height vertical line at `p0.x`, horizontal guide at `p0.y -> p1.x`,
 * and full-height vertical line at `p1.x`, followed by placed control points.
 */
export function drawVerticalBracketPreview(
  ctx: CanvasRenderingContext2D,
  viewport: { height?: number },
  p0: Point,
  p1: Point | null,
  style: Partial<DrawingStyle>,
  lineColor: string,
  pixelRatio: number,
  controlPoints: (Point | ControlPoint)[],
  drawingId?: string
): void {
  const paneH = viewport.height || 800;
  ctx.save();
  applyStyle(ctx, { ...style, lineColor, lineWidth: style.lineWidth ?? 1 }, pixelRatio);
  drawLine(ctx, { x: p0.x, y: 0 }, { x: p0.x, y: paneH }, pixelRatio);
  if (p1 && Math.abs(p1.x - p0.x) >= 1) {
    drawLine(ctx, { x: p0.x, y: p0.y }, { x: p1.x, y: p0.y }, pixelRatio);
    drawLine(ctx, { x: p1.x, y: 0 }, { x: p1.x, y: paneH }, pixelRatio);
  }
  ctx.restore();

  drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, drawingId);
}

export class BarsPatternPaneView implements IPrimitivePaneView {
  private _renderer: BarsPatternPaneRenderer;

  constructor(drawing: BarsPattern) {
    this._renderer = new BarsPatternPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class BarsPatternPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: BarsPattern;

  constructor(drawing: BarsPattern) {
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
    if (!viewport || !this._drawing.options.visible || !this._drawing.isValid()) return;

    const p0 = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);
    if (!p0) return;
    const p1 = this._drawing.anchors.length >= 2
      ? this._drawing.anchorToPixel(this._drawing.anchors[1], viewport)
      : null;

    const opts = this._drawing.barsPatternOptions;
    const lineColor = this._drawing.style.lineColor || opts.patternColor || '#2962FF';
    const isCreating = (this._drawing as any)._isDrawing === true;
    const state = this._drawing.state;
    const isHighlighted = state === 'selected' || state === 'editing' || state === 'hovered';

    if (!isCreating && !isPeriodVisible(opts.visibility)) return;

    // Creation phase (Point 1 -> horizontal line -> Point 2 vertical line):
    // Show vertical line at P0.x, horizontal line at P0.y to P1.x, and vertical line at P1.x.
    if (isCreating) {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawVerticalBracketPreview(
        ctx,
        viewport,
        p0,
        p1,
        this._drawing.style,
        lineColor,
        pixelRatio,
        controlPoints,
        this._drawing.id
      );
      return;
    }

    if (!p1) return;
    const totalDx = Math.abs(p1.x - p0.x);

    if (totalDx < 4) {
      if (isHighlighted) {
        const controlPoints = this._drawing.getControlPoints(viewport);
        drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
      }
      return;
    }

    const projected = this._drawing.getProjectedBars();
    if (!projected || projected.bars.length === 0) return;

    const { bars } = projected;
    const leftX = Math.min(p0.x, p1.x);
    const rightX = Math.max(p0.x, p1.x);
    const spanX = rightX - leftX;

    // Candle width scales cleanly with the current horizontal span [leftX .. rightX]
    // so dragging either anchor resizes the created candles horizontally without adding bars.
    const slotWidth = bars.length > 1 ? spanX / (bars.length - 1) : Math.max(8, spanX);
    const candleWidth = Math.max(2, Math.min(40, slotWidth * 0.68));

    ctx.save();

    // Once created, render ONLY the cloned candlesticks or mode line (no box, no guide lines)
    const transparency = typeof opts.transparency === 'number' &&
      Number.isFinite(opts.transparency)
      ? Math.max(0, Math.min(100, opts.transparency))
      : 55;
    const baseOpacity = Math.max(0, Math.min(1, (100 - transparency) / 100));
    const mode = opts.mode || 'bars';

    if (mode !== 'bars') {
      const lineStroke = resolveColorWithOpacity(
        lineColor,
        '#2962FF',
        baseOpacity <= 0 ? 0 : Math.min(1, baseOpacity * 1.15 + 0.15)
      );
      applyStyle(
        ctx,
        {
          ...this._drawing.style,
          lineColor: lineStroke,
          lineWidth: Math.max(1.5, (this._drawing.style.lineWidth || 1) * 1.35),
        },
        pixelRatio
      );
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < bars.length; i++) {
        const frac = bars.length > 1 ? i / (bars.length - 1) : 0.5;
        const x = leftX + spanX * frac;
        const y = viewport.priceScale.priceToCoordinate(getBarsPatternModePrice(bars[i], mode));
        if (y === null) continue;
        if (!started) {
          ctx.moveTo(x * pixelRatio, y * pixelRatio);
          started = true;
        } else {
          ctx.lineTo(x * pixelRatio, y * pixelRatio);
        }
      }
      if (started) {
        ctx.stroke();
      }
      ctx.setLineDash([]);
    } else {
      const upFill = resolveColorWithOpacity(lineColor, '#2962FF', Math.min(1, baseOpacity * 0.62));
      const downFill = resolveColorWithOpacity(lineColor, '#2962FF', Math.min(1, baseOpacity * 1.28));
      const wickStroke = resolveColorWithOpacity(lineColor, '#2962FF', baseOpacity <= 0 ? 0 : Math.min(1, baseOpacity * 1.45 + 0.22));
      const showWicks = opts.showWicks !== false;
      const showBorders = opts.showBorders !== false;

      for (let i = 0; i < bars.length; i++) {
        const bar = bars[i];
        const frac = bars.length > 1 ? i / (bars.length - 1) : 0.5;
        const x = leftX + spanX * frac;

        const yHigh = viewport.priceScale.priceToCoordinate(bar.high);
        const yLow = viewport.priceScale.priceToCoordinate(bar.low);
        const yOpen = viewport.priceScale.priceToCoordinate(bar.open);
        const yClose = viewport.priceScale.priceToCoordinate(bar.close);
        if (yHigh === null || yLow === null || yOpen === null || yClose === null) continue;

        const isUp = bar.close >= bar.open;
        drawCandlestickBar(ctx, {
          x,
          yHigh,
          yLow,
          yOpen,
          yClose,
          candleWidth,
          fillColor: isUp ? upFill : downFill,
          strokeColor: wickStroke,
          lineWidth: Math.max(1, (this._drawing.style.lineWidth || 1) * 1.1),
          minBodyHeight: 1.5,
          showWicks,
          showBorders,
          pixelRatio,
        });
      }
    }

    ctx.restore();

    if (isHighlighted) {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
    }
  }
}
