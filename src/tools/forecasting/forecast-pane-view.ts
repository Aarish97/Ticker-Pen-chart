import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Forecast } from './forecast';
import { applyStyle, drawLine, drawControlPoints, drawCrispMultiLineCard, formatPrice } from '../../rendering/canvas-utils';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

export class ForecastPaneView implements IPrimitivePaneView {
  private _renderer: ForecastPaneRenderer;

  constructor(drawing: Forecast) {
    this._renderer = new ForecastPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class ForecastPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Forecast;

  constructor(drawing: Forecast) {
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
    const p0 = this._drawing.anchorToPixel(anchors[0], viewport);
    const p1 = this._drawing.anchorToPixel(anchors[1], viewport);

    if (!p0 || !p1) return;

    const options = this._drawing.forecastOptions;
    const info = this._drawing.getForecastInfo();
    const hasCustomLine = Boolean(
      this._drawing.style.lineColor &&
      this._drawing.style.lineColor !== 'auto' &&
      this._drawing.style.lineColor !== 'transparent'
    );
    const color = hasCustomLine ? this._drawing.style.lineColor : (info.isUp ? '#26a69a' : '#ef5350');
    const fillOpacity = typeof options.fillOpacity === 'number' ? options.fillOpacity : 0.1;
    const fillBase = this._drawing.style.fillColor && this._drawing.style.fillColor !== 'transparent'
      ? this._drawing.style.fillColor
      : color;

    // Draw filled zone
    if (options.filled !== false) {
      const left = Math.min(p0.x, p1.x);
      const top = Math.min(p0.y, p1.y);
      const width = Math.abs(p1.x - p0.x);
      const height = Math.abs(p1.y - p0.y);

      ctx.fillStyle = resolveColorWithOpacity(fillBase, color, fillOpacity);
      ctx.fillRect(left * pixelRatio, top * pixelRatio, width * pixelRatio, height * pixelRatio);
    }

    // Draw diagonal forecast line
    ctx.save();
    applyStyle(ctx, { ...this._drawing.style, lineColor: color, lineWidth: this._drawing.style.lineWidth || 2 }, pixelRatio);
    drawLine(ctx, p0, p1, pixelRatio);
    ctx.restore();

    // Draw info labels and/or custom text
    const lines: string[] = [];
    const customLbl = options.showLabel !== false ? (options.labelText || '').trim() : '';
    if (customLbl) lines.push(customLbl);

    if (options.showLabels) {
      if (options.showPrices) {
        const symRaw = options.dimensionSymbol;
        const sym = symRaw && symRaw !== 'none' ? (['Δ', '↕', '↔', 'R'].includes(symRaw) ? `${symRaw} ` : symRaw) : '';
        lines.push(`Target: ${sym}${formatPrice(info.targetPrice)}`);
      }

      if (options.showPercentage) {
        const sign = info.percentChange >= 0 ? '+' : '';
        lines.push(`${sign}${info.percentChange.toFixed(2)}%`);
      }
    }

    if (lines.length > 0) {
      drawCrispMultiLineCard(
        ctx,
        lines,
        { x: p1.x + 10, y: p1.y },
        options,
        { bg: '#1e222d', border: color, text: color, fontSize: 11, boldFirstLine: false, padX: 6, padY: 5, radius: 4, align: 'left' },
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
