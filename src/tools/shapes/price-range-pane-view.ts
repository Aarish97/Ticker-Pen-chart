import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { PriceRange } from './price-range';
import { applyStyle, drawLine, drawControlPoints, drawCrispPillLabel, resolveLabelBadgeStyle, getDashPattern } from '../../rendering/canvas-utils';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  if (typeof (ctx as any).roundRect === 'function') {
    (ctx as any).roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }
}

function formatPriceChangeText(priceChange: number, priceChangePercent: number): string {
  const absVal = Math.abs(priceChange);

  let formattedShort = '';
  if (absVal >= 1e9) {
    formattedShort = (absVal / 1e9).toFixed(2) + ' B';
  } else if (absVal >= 1e6) {
    formattedShort = (absVal / 1e6).toFixed(2) + ' M';
  } else if (absVal >= 1e3) {
    formattedShort = (absVal / 1e3).toFixed(2) + ' K';
  } else {
    formattedShort = absVal.toFixed(2);
  }

  const pctStr = `(${Math.abs(priceChangePercent).toFixed(2)}%)`;
  const rawAbsStr = Math.round(absVal).toLocaleString('en-US');

  return `${formattedShort} ${pctStr} ${rawAbsStr}`;
}

export class PriceRangePaneView implements IPrimitivePaneView {
  private _renderer: PriceRangePaneRenderer;

  constructor(drawing: PriceRange) {
    this._renderer = new PriceRangePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'bottom';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class PriceRangePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: PriceRange;

  constructor(drawing: PriceRange) {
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
    const p1 = (this._drawing as any).anchorToPixel ? (this._drawing as any).anchorToPixel(anchors[0], viewport) : null;
    const p2 = (this._drawing as any).anchorToPixel ? (this._drawing as any).anchorToPixel(anchors[1], viewport) : null;

    const y1 = viewport.priceScale.priceToCoordinate(anchors[0].price);
    const y2 = viewport.priceScale.priceToCoordinate(anchors[1].price);

    if (y1 === null || y2 === null) return;

    const left = p1 && p2 ? Math.min(p1.x, p2.x) : 0;
    const right = p1 && p2 ? Math.max(p1.x, p2.x) : viewport.width;
    const top = Math.min(y1, y2);
    const bottom = Math.max(y1, y2);
    const width = right - left;
    const height = bottom - top;

    const opts = this._drawing.priceRangeOptions;
    const centerX = (left + right) / 2;
    const lineColor = this._drawing.style.lineColor && this._drawing.style.lineColor !== 'transparent'
      ? this._drawing.style.lineColor
      : '#2962ff';
    const fillOpacity = typeof opts.fillOpacity === 'number' ? opts.fillOpacity : 0.2;
    const fillBase = this._drawing.style.fillColor && this._drawing.style.fillColor !== 'transparent'
      ? this._drawing.style.fillColor
      : lineColor;

    // 1. Draw filled background
    if (opts.filled !== false) {
      ctx.fillStyle = resolveColorWithOpacity(fillBase, '#2962ff', fillOpacity);
      ctx.fillRect(left * pixelRatio, top * pixelRatio, width * pixelRatio, height * pixelRatio);
    }

    // 2. Draw Top and Bottom horizontal border lines + Center vertical line with dashed styling
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = Math.max(1, this._drawing.style.lineWidth || 1) * pixelRatio;
    ctx.setLineDash([4 * pixelRatio, 4 * pixelRatio]);

    // Top border line
    ctx.beginPath();
    ctx.moveTo(left * pixelRatio, top * pixelRatio);
    ctx.lineTo(right * pixelRatio, top * pixelRatio);
    ctx.stroke();

    // Bottom border line
    ctx.beginPath();
    ctx.moveTo(left * pixelRatio, bottom * pixelRatio);
    ctx.lineTo(right * pixelRatio, bottom * pixelRatio);
    ctx.stroke();

    // 3. Center vertical line
    ctx.beginPath();
    ctx.moveTo(centerX * pixelRatio, bottom * pixelRatio);
    ctx.lineTo(centerX * pixelRatio, top * pixelRatio);
    ctx.stroke();

    // Reset line dash for arrowheads, cards, and control points
    ctx.setLineDash([]);

    // 4. Upgraded Flared Arrowhead on vertical line at dragged direction
    const isDraggedUp = p2 ? p2.y <= p1.y : y2 <= y1;
    ctx.fillStyle = lineColor;
    ctx.beginPath();
    if (isDraggedUp) {
      // Pointing Up (▲) at top line
      const tipX = centerX * pixelRatio;
      const tipY = top * pixelRatio;
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - 4 * pixelRatio, tipY + 8 * pixelRatio);
      ctx.lineTo(tipX, tipY + 5.5 * pixelRatio);
      ctx.lineTo(tipX + 4 * pixelRatio, tipY + 8 * pixelRatio);
    } else {
      // Pointing Down (▼) at bottom line
      const tipX = centerX * pixelRatio;
      const tipY = bottom * pixelRatio;
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - 4 * pixelRatio, tipY - 8 * pixelRatio);
      ctx.lineTo(tipX, tipY - 5.5 * pixelRatio);
      ctx.lineTo(tipX + 4 * pixelRatio, tipY - 8 * pixelRatio);
    }
    ctx.closePath();
    ctx.fill();

    // 5. Header card matching TradingView format + custom label style support
    const rangeInfo = this._drawing.getRangeInfo();
    const showRange = opts.showRange !== false;
    const showPct = opts.showPercentage !== false;
    const customLbl = opts.showLabel !== false ? (opts.labelText || '').trim() : '';
    let valueText = '';
    if (showRange && showPct) {
      valueText = formatPriceChangeText(rangeInfo.range, rangeInfo.percentage);
    } else if (showRange) {
      const fullStr = formatPriceChangeText(rangeInfo.range, rangeInfo.percentage);
      valueText = fullStr.replace(/\s*\([^)]*\)\s*/, ' ').trim();
    } else if (showPct) {
      valueText = `(${Math.abs(rangeInfo.percentage).toFixed(2)}%)`;
    }
    const cardText = [customLbl, valueText].filter(Boolean).join(' · ');

    if (cardText) {
      const fontSz = opts.labelFontSize ?? 12;
      const cardGap = Math.max(20, Math.round((fontSz + 12) / 2 + 8));
      const cardY = top - cardGap < 10 ? bottom + cardGap : top - cardGap;
      const badgeStyle = resolveLabelBadgeStyle(opts, opts.labelBorderColor, '#1e222d', true);
      drawCrispPillLabel(
        ctx,
        cardText,
        { x: centerX, y: cardY },
        {
          ...badgeStyle,
          fontSize: opts.labelFontSize ?? 12,
          padX: 12,
          padY: 6,
          align: 'center',
        },
        pixelRatio
      );
    }

    // Control points when selected/editing
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}
