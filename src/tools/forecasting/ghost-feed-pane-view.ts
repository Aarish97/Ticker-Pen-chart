import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { GhostFeed } from './ghost-feed';
import { drawCandlestickBar, drawControlPoints, drawDashedLine } from '../../rendering/canvas-utils';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

export class GhostFeedPaneView implements IPrimitivePaneView {
  private _renderer: GhostFeedPaneRenderer;

  constructor(drawing: GhostFeed) {
    this._renderer = new GhostFeedPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class GhostFeedPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: GhostFeed;

  constructor(drawing: GhostFeed) {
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

    const anchors = this._drawing.anchors;
    const opts = this._drawing.ghostOptions;
    const lineColor = this._drawing.style.lineColor || '#2962FF';

    const transparency = typeof opts.transparency === 'number' && Number.isFinite(opts.transparency)
      ? Math.max(0, Math.min(100, opts.transparency))
      : 55;
    const bodyAlpha = Math.max(0, Math.min(1, (100 - transparency) / 100));
    const edgeAlpha = bodyAlpha <= 0 ? 0 : Math.max(bodyAlpha, Math.min(1, bodyAlpha * 1.45 + 0.15));

    const upBase = opts.upColor || '#089981';
    const downBase = opts.downColor || '#f23645';
    const upFill = upBase === 'transparent' ? 'transparent' : resolveColorWithOpacity(upBase, '#089981', bodyAlpha);
    const downFill = downBase === 'transparent' ? 'transparent' : resolveColorWithOpacity(downBase, '#f23645', bodyAlpha);
    const upBorder = resolveColorWithOpacity(opts.upBorderColor || upBase, '#089981', edgeAlpha);
    const downBorder = resolveColorWithOpacity(opts.downBorderColor || downBase, '#f23645', edgeAlpha);
    const upWick = resolveColorWithOpacity(opts.upWickColor || opts.upBorderColor || upBase, '#089981', edgeAlpha);
    const downWick = resolveColorWithOpacity(opts.downWickColor || opts.downBorderColor || downBase, '#f23645', edgeAlpha);
    const showWicks = opts.showWicks !== false;
    const showBorders = opts.showBorders !== false;

    ctx.save();

    for (let s = 0; s < anchors.length - 1; s++) {
      const p0 = this._drawing.anchorToPixel(anchors[s], viewport);
      const p1 = this._drawing.anchorToPixel(anchors[s + 1], viewport);
      if (!p0 || !p1) continue;

      const { totalDx, barPitch, hintCount } = this._drawing.getSegmentMetrics(s, p0, p1);
      if (totalDx < 4) continue;

      const bars = this._drawing.generateBarsForSegment(s, hintCount);
      if (bars.length === 0) continue;

      const avgSlotPx = bars.length > 1 ? totalDx / (bars.length - 1) : barPitch;
      const candleWidth = Math.max(2, Math.min(20, avgSlotPx * 0.65));

      if (opts.showGuideLine !== false) {
        ctx.save();
        ctx.strokeStyle = lineColor;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 1 * pixelRatio;
        drawDashedLine(ctx, p0, p1, [4, 4], pixelRatio);
        ctx.restore();
      }

      const startBar = s > 0 && bars.length > 2 ? 1 : 0;
      for (let i = startBar; i < bars.length; i++) {
        const bar = bars[i];
        const frac = bars.length > 1 ? i / (bars.length - 1) : 0;
        const x = p0.x + (p1.x - p0.x) * frac;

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
          strokeColor: isUp ? upBorder : downBorder,
          borderColor: isUp ? upBorder : downBorder,
          wickColor: isUp ? upWick : downWick,
          showWicks,
          showBorders,
          lineWidth: 1.2,
          minBodyHeight: 2,
          pixelRatio,
        });
      }
    }

    ctx.restore();

    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
    }
  }
}
