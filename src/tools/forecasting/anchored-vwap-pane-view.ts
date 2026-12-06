import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { AnchoredVwap, VwapVisibilityOptions } from './anchored-vwap';
import { applyStyle, drawControlPoints, drawLabel, formatPrice } from '../../rendering/canvas-utils';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

export function isPeriodVisible(visibility?: VwapVisibilityOptions): boolean {
  if (!visibility || typeof window === 'undefined') return true;
  const activeChart = (window as any).__active_chart_instance__ || (globalThis as any).__active_chart_instance__;
  const currentPeriod =
    (activeChart && typeof activeChart.getPeriod === 'function' ? activeChart.getPeriod() : null) ||
    (activeChart && typeof activeChart._chartStore?.getPeriod === 'function' ? activeChart._chartStore.getPeriod() : null) ||
    (window as any).__last_chart_period__;
  const timespan = String(currentPeriod?.timespan || currentPeriod?.type || '').toLowerCase();
  const text = String(currentPeriod?.text || '').toUpperCase();
  const bucket =
    timespan === 'second' || text.endsWith('S')
      ? 'seconds'
      : timespan === 'minute' || (text.endsWith('M') && text !== 'M' && text !== '1M')
      ? 'minutes'
      : timespan === 'hour' || text.endsWith('H')
      ? 'hours'
      : timespan === 'day' || text === 'D' || text.endsWith('D')
      ? 'days'
      : timespan === 'week' || text === 'W' || text.endsWith('W')
      ? 'weeks'
      : timespan === 'month' || text === 'M' || text === '1M'
      ? 'months'
      : '';
  if (!bucket) return true;
  return visibility[bucket as keyof VwapVisibilityOptions] !== false;
}

export class AnchoredVwapPaneView implements IPrimitivePaneView {
  private _renderer: AnchoredVwapPaneRenderer;

  constructor(drawing: AnchoredVwap) {
    this._renderer = new AnchoredVwapPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

interface ProjectedPoint {
  x: number;
  y: number;
  yu1: number;
  yl1: number;
  yu2: number;
  yl2: number;
  yu3: number;
  yl3: number;
  vwap: number;
}

class AnchoredVwapPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: AnchoredVwap;

  constructor(drawing: AnchoredVwap) {
    this._drawing = drawing;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope: BitmapCoordinatesRenderingScope) => {
      this.drawImpl(scope);
    });
  }

  private drawBandLine(
    ctx: CanvasRenderingContext2D,
    pts: ProjectedPoint[],
    pickY: (pt: ProjectedPoint) => number,
    color: string,
    opacity: number,
    style: 'solid' | 'dashed' | 'dotted',
    width: number,
    pixelRatio: number
  ): void {
    if (!color || color === 'transparent' || opacity <= 0 || pts.length < 2) return;
    ctx.save();
    applyStyle(
      ctx,
      {
        lineColor: resolveColorWithOpacity(color, '#4caf50', opacity),
        lineWidth: Math.max(1, width),
        lineStyle: style,
      } as any,
      pixelRatio
    );
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const py = pickY(pt) * pixelRatio;
      if (idx === 0) ctx.moveTo(pt.x * pixelRatio, py);
      else ctx.lineTo(pt.x * pixelRatio, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  private drawImpl(scope: BitmapCoordinatesRenderingScope): void {
    const { context: ctx, horizontalPixelRatio } = scope;
    const pixelRatio = horizontalPixelRatio;
    const viewport = this._drawing.getViewport();
    const opts = this._drawing.vwapOptions;
    if (!viewport || !this._drawing.options.visible || !this._drawing.isValid()) return;
    if (!isPeriodVisible(opts.visibility)) return;

    const lineColor = this._drawing.style.lineColor || '#2962FF';
    const samples = this._drawing.computeVwapSeries();
    const chartCtx = this._drawing.chartContext;
    const p0 = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);

    ctx.save();

    if (samples.length >= 1 && chartCtx) {
      const mainPts: ProjectedPoint[] = [];
      for (const s of samples) {
        const x = chartCtx.barToPixelX(s.barIndex);
        const y = viewport.priceScale.priceToCoordinate(s.vwap);
        if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
        const coordOrY = (price: number) => {
          const val = viewport.priceScale.priceToCoordinate(price);
          return val !== null && Number.isFinite(val) ? val : y;
        };
        mainPts.push({
          x,
          y,
          yu1: coordOrY(s.upper1),
          yl1: coordOrY(s.lower1),
          yu2: coordOrY(s.upper2),
          yl2: coordOrY(s.lower2),
          yu3: coordOrY(s.upper3),
          yl3: coordOrY(s.lower3),
          vwap: s.vwap,
        });
      }

      if (mainPts.length > 0) {
        const showBand1 = opts.showBand1 !== false;
        const showBand2 = opts.showBand2 === true;
        const showBand3 = opts.showBand3 === true;

        // 1. Background #1 fill between Upper Band #1 and Lower Band #1
        if (showBand1 && opts.showBg1 !== false && mainPts.length >= 2) {
          const bandsAlpha = opts.bandsOpacity ?? 0.08;
          const bgBase = opts.bg1Color || 'rgba(76, 175, 80, 0.08)';
          if (bgBase !== 'transparent' && bandsAlpha > 0) {
            ctx.save();
            ctx.fillStyle = resolveColorWithOpacity(bgBase, '#4caf50', bandsAlpha);
            ctx.beginPath();
            mainPts.forEach((pt, i) => {
              if (i === 0) ctx.moveTo(pt.x * pixelRatio, pt.yu1 * pixelRatio);
              else ctx.lineTo(pt.x * pixelRatio, pt.yu1 * pixelRatio);
            });
            for (let i = mainPts.length - 1; i >= 0; i--) {
              ctx.lineTo(mainPts[i].x * pixelRatio, mainPts[i].yl1 * pixelRatio);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }

        // 2. Band #3, #2, #1 lines (outer to inner)
        if (showBand3) {
          if (opts.showLowerBand3 !== false) {
            this.drawBandLine(
              ctx,
              mainPts,
              (p) => p.yl3,
              opts.lowerBand3Color || '#00897b',
              opts.lowerBand3Opacity ?? 1,
              opts.lowerBand3Style ?? 'solid',
              opts.lowerBand3Width ?? 1,
              pixelRatio
            );
          }
          if (opts.showUpperBand3 !== false) {
            this.drawBandLine(
              ctx,
              mainPts,
              (p) => p.yu3,
              opts.upperBand3Color || '#00897b',
              opts.upperBand3Opacity ?? 1,
              opts.upperBand3Style ?? 'solid',
              opts.upperBand3Width ?? 1,
              pixelRatio
            );
          }
        }

        if (showBand2) {
          if (opts.showLowerBand2 !== false) {
            this.drawBandLine(
              ctx,
              mainPts,
              (p) => p.yl2,
              opts.lowerBand2Color || '#808000',
              opts.lowerBand2Opacity ?? 1,
              opts.lowerBand2Style ?? 'solid',
              opts.lowerBand2Width ?? 1,
              pixelRatio
            );
          }
          if (opts.showUpperBand2 !== false) {
            this.drawBandLine(
              ctx,
              mainPts,
              (p) => p.yu2,
              opts.upperBand2Color || '#808000',
              opts.upperBand2Opacity ?? 1,
              opts.upperBand2Style ?? 'solid',
              opts.upperBand2Width ?? 1,
              pixelRatio
            );
          }
        }

        if (showBand1) {
          if (opts.showLowerBand1 !== false) {
            this.drawBandLine(
              ctx,
              mainPts,
              (p) => p.yl1,
              opts.lowerBand1Color || '#4caf50',
              opts.lowerBand1Opacity ?? 1,
              opts.lowerBand1Style ?? 'solid',
              opts.lowerBand1Width ?? 1,
              pixelRatio
            );
          }
          if (opts.showUpperBand1 !== false) {
            this.drawBandLine(
              ctx,
              mainPts,
              (p) => p.yu1,
              opts.upperBand1Color || '#4caf50',
              opts.upperBand1Opacity ?? 1,
              opts.upperBand1Style ?? 'solid',
              opts.upperBand1Width ?? 1,
              pixelRatio
            );
          }
        }

        // 3. Main VWAP curve
        applyStyle(ctx, { ...this._drawing.style, lineColor, lineWidth: this._drawing.style.lineWidth || 2 }, pixelRatio);
        ctx.beginPath();
        mainPts.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x * pixelRatio, pt.y * pixelRatio);
          else ctx.lineTo(pt.x * pixelRatio, pt.y * pixelRatio);
        });
        ctx.stroke();

        // 4. Anchor dot & price label
        const first = mainPts[0];
        ctx.fillStyle = lineColor;
        ctx.beginPath();
        ctx.arc(first.x * pixelRatio, first.y * pixelRatio, 4 * pixelRatio, 0, Math.PI * 2);
        ctx.fill();

        const last = mainPts[mainPts.length - 1];
        if (opts.showLabel !== false) {
          drawLabel(
            ctx,
            `VWAP ${formatPrice(last.vwap)}`,
            { x: last.x + 6, y: last.y },
            {
              font: "600 10.5px 'Rubik', sans-serif",
              textColor: '#ffffff',
              backgroundColor: lineColor,
              padding: 3,
              borderRadius: 4,
              textAlign: 'left',
            },
            pixelRatio
          );
        }
      }
    } else if (p0) {
      applyStyle(ctx, { ...this._drawing.style, lineColor }, pixelRatio);
      ctx.beginPath();
      ctx.moveTo(p0.x * pixelRatio, p0.y * pixelRatio);
      ctx.lineTo((viewport.width || p0.x + 120) * pixelRatio, p0.y * pixelRatio);
      ctx.stroke();
    }

    ctx.restore();

    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
    }
  }
}
