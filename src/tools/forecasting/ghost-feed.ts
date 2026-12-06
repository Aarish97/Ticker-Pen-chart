import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import type { ChartBarData, ChartOverlayContext } from './chart-context-types';
import { GhostFeedPaneView } from './ghost-feed-pane-view';

export function resolveGhostTickSize(refPrice: number, explicitTickSize?: number): number {
  if (typeof explicitTickSize === 'number' && Number.isFinite(explicitTickSize) && explicitTickSize > 0) {
    return explicitTickSize;
  }
  if (typeof window !== 'undefined' && typeof (window as any).__active_price_precision__ === 'number') {
    const p = (window as any).__active_price_precision__;
    if (Number.isFinite(p) && p >= 0 && p <= 10) {
      return Math.pow(10, -p);
    }
  }
  const abs = Math.abs(refPrice);
  if (abs >= 1) return 0.01;
  if (abs >= 0.01) return 0.0001;
  return 0.00001;
}

export function computeGhostHistoricalRange(
  data: ChartBarData[] | undefined,
  p0Price: number,
  p1Price: number,
  count: number
): number {
  let histRange = Math.max(Math.abs(p1Price - p0Price) * 0.14, Math.abs(p0Price) * 0.004 || 0.5);
  if (Array.isArray(data) && data.length > 0) {
    const slice = data.slice(-Math.min(20, data.length));
    const avgRange = slice.reduce((acc, b) => acc + Math.max(0, Number(b.high) - Number(b.low)), 0) / slice.length;
    if (Number.isFinite(avgRange) && avgRange > 0) {
      histRange = Math.max(avgRange * 0.9, Math.abs(p1Price - p0Price) / Math.max(1, count));
    }
  }
  return histRange;
}

export function computeGhostFeedAutoDefaults(
  data: ChartBarData[] | undefined,
  p0Price: number,
  p1Price: number = p0Price,
  explicitTickSize?: number
): { tickSize: number; avgHlTicks: number; varianceTicks: number } {
  const tickSize = resolveGhostTickSize(p0Price, explicitTickSize);
  const histRange = computeGhostHistoricalRange(data, p0Price, p1Price, 18);
  return {
    tickSize,
    avgHlTicks: Math.max(1, Math.round(histRange / tickSize)),
    varianceTicks: Math.max(0, Math.round((histRange * 0.72) / tickSize)),
  };
}

export interface GhostBar {
  barIndex: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface GhostSegmentBars {
  segmentIndex: number;
  startAnchorIndex: number;
  endAnchorIndex: number;
  bars: GhostBar[];
}

export interface GhostFeedOptions extends DrawingOptions {
  showGuideLine?: boolean;
  /** Average candle High-Low size in min-ticks (undefined = auto-derived from recent candles) */
  avgHl?: number;
  /** Trajectory oscillation dispersion in min-ticks (undefined = auto-derived from recent candles) */
  variance?: number;
  /** Instrument tick increment used to translate min-ticks to price units */
  tickSize?: number;
  upColor?: string;
  downColor?: string;
  upBorderColor?: string;
  downBorderColor?: string;
  upWickColor?: string;
  downWickColor?: string;
  showWicks?: boolean;
  showBorders?: boolean;
  /** 0 (opaque) to 100 (invisible), default 55 */
  transparency?: number;
}

/**
 * Ghost Feed - Multi-leg simulated candlestick forecaster.
 *
 * Users place multiple trajectory marks (Click 1, Click 2, Click 3, ...) and
 * finish drawing on double-click of the last placed point (just like TradingView).
 */
export class GhostFeed extends Drawing {
  readonly type = 'ghost-feed';

  protected static readonly REQUIRED_ANCHORS = 2;
  protected static readonly HIT_THRESHOLD = 12;
  protected static readonly MAX_SEGMENT_BARS = 240;

  private _ghostOptions: GhostFeedOptions;
  private _chartContext: ChartOverlayContext | null = null;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<GhostFeedOptions> = {}
  ) {
    const {
      showGuideLine,
      avgHl,
      variance,
      tickSize,
      upColor,
      downColor,
      upBorderColor,
      downBorderColor,
      upWickColor,
      downWickColor,
      showWicks,
      showBorders,
      transparency,
      ...baseOptions
    } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#2962FF' }, baseOptions);
    this._ghostOptions = {
      ...this._options,
      showGuideLine: showGuideLine ?? true,
      avgHl: typeof avgHl === 'number' && Number.isFinite(avgHl) && avgHl > 0 ? avgHl : undefined,
      variance: typeof variance === 'number' && Number.isFinite(variance) && variance >= 0 ? variance : undefined,
      tickSize: typeof tickSize === 'number' && Number.isFinite(tickSize) && tickSize > 0 ? tickSize : undefined,
      upColor: upColor || '#089981',
      downColor: downColor || '#f23645',
      upBorderColor: upBorderColor || undefined,
      downBorderColor: downBorderColor || undefined,
      upWickColor: upWickColor || undefined,
      downWickColor: downWickColor || undefined,
      showWicks: showWicks ?? true,
      showBorders: showBorders ?? true,
      transparency: typeof transparency === 'number' && Number.isFinite(transparency)
        ? Math.max(0, Math.min(100, transparency))
        : 55,
    };
  }

  get ghostOptions(): GhostFeedOptions {
    return this._ghostOptions;
  }

  get chartContext(): ChartOverlayContext | null {
    return this._chartContext;
  }

  setChartContext(ctx: ChartOverlayContext): void {
    this._chartContext = ctx;
  }

  setGhostFeedOptions(opts: Partial<GhostFeedOptions>): void {
    this._ghostOptions = { ...this._ghostOptions, ...opts };
  }

  isValid(): boolean {
    return this._anchors.length >= GhostFeed.REQUIRED_ANCHORS;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new GhostFeedPaneView(this)];
  }

  private resolveTickSize(refPrice: number): number {
    return resolveGhostTickSize(refPrice, this._ghostOptions.tickSize);
  }

  private computeHistoricalRange(p0Price: number, p1Price: number, count: number): number {
    return computeGhostHistoricalRange(this._chartContext?.dataList, p0Price, p1Price, count);
  }

  getAutoTickDefaults(): { tickSize: number; avgHlTicks: number; varianceTicks: number } {
    const p0Price = this._anchors[0]?.price ?? Number(this._chartContext?.dataList?.[0]?.close ?? 100);
    const p1Price = this._anchors[1]?.price ?? p0Price;
    return computeGhostFeedAutoDefaults(this._chartContext?.dataList, p0Price, p1Price, this._ghostOptions.tickSize);
  }

  getSegmentMetrics(segIdx: number, p0: Point, p1: Point): { totalDx: number; barPitch: number; hintCount: number } {
    const totalDx = Math.abs(p1.x - p0.x);
    const idx0 = this._chartContext?.anchorIndices?.[segIdx];
    const idx1 = this._chartContext?.anchorIndices?.[segIdx + 1];
    const idxSpan =
      idx0 !== undefined && idx1 !== undefined && Number.isFinite(idx0) && Number.isFinite(idx1)
        ? Math.abs(idx1 - idx0)
        : 0;
    let barPitch = idxSpan > 0.2 ? totalDx / idxSpan : 12;
    if (idxSpan <= 0.2 && this._chartContext?.barToPixelX) {
      const x0 = this._chartContext.barToPixelX(0);
      const x1 = this._chartContext.barToPixelX(1);
      if (x0 !== null && x1 !== null && Number.isFinite(x0) && Number.isFinite(x1) && Math.abs(x1 - x0) > 0.5) {
        barPitch = Math.abs(x1 - x0);
      }
    }
    const hintCount = Math.max(
      2,
      Math.min(GhostFeed.MAX_SEGMENT_BARS, Math.round(totalDx / Math.max(2, barPitch)) + 1)
    );
    return { totalDx, barPitch, hintCount };
  }

  /**
   * Generate deterministic simulated candles for leg `segIdx` (`anchors[segIdx] -> anchors[segIdx + 1]`).
   */
  generateBarsForSegment(segIdx: number, barCountHint?: number): GhostBar[] {
    if (segIdx < 0 || segIdx + 1 >= this._anchors.length) return [];

    const p0Price = this._anchors[segIdx].price;
    const p1Price = this._anchors[segIdx + 1].price;
    const idx0 = this._chartContext?.anchorIndices?.[segIdx];
    const idx1 = this._chartContext?.anchorIndices?.[segIdx + 1];
    const idxSpan =
      idx0 !== undefined && idx1 !== undefined && Number.isFinite(idx0) && Number.isFinite(idx1)
        ? Math.abs(idx1 - idx0)
        : 0;
    const rawCount = idxSpan >= 0.5 ? Math.round(idxSpan) + 1 : (barCountHint ?? 18);
    const count = Math.max(2, Math.min(GhostFeed.MAX_SEGMENT_BARS, rawCount));
    const dir = idx0 !== undefined && idx1 !== undefined && idx1 < idx0 ? -1 : 1;
    const baseIdx = idx0 !== undefined && Number.isFinite(idx0) ? Math.round(idx0) : 0;

    const tickSize = this.resolveTickSize(p0Price);
    const histVolatility = this.computeHistoricalRange(p0Price, p1Price, count);
    const avgHlPrice =
      this._ghostOptions.avgHl !== undefined && Number.isFinite(this._ghostOptions.avgHl) && this._ghostOptions.avgHl > 0
        ? this._ghostOptions.avgHl * tickSize
        : histVolatility;
    const variancePrice =
      this._ghostOptions.variance !== undefined && Number.isFinite(this._ghostOptions.variance) && this._ghostOptions.variance >= 0
        ? this._ghostOptions.variance * tickSize
        : histVolatility * 0.72;

    const spanSeed = idxSpan >= 0.5 ? Math.round(idxSpan) : count;
    let seed = (Math.abs(Math.round(p0Price * 1000)) ^ ((spanSeed + segIdx * 97 + 1) * 2654435761)) >>> 0;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const bars: GhostBar[] = [];
    let prevClose = p0Price;
    for (let i = 0; i < count; i++) {
      const progress = (i + 1) / count;
      const targetAtStep = p0Price + (p1Price - p0Price) * progress;
      const noise = (nextRand() - 0.5) * 2 * variancePrice * Math.sin(progress * Math.PI);
      const open = prevClose;
      const close = i === count - 1 ? p1Price : targetAtStep + noise;
      const bodyHigh = Math.max(open, close);
      const bodyLow = Math.min(open, close);
      const targetHL = avgHlPrice * (0.55 + 0.9 * nextRand());
      const remainingWick = Math.max(avgHlPrice * 0.25, targetHL - (bodyHigh - bodyLow));
      const upperShare = 0.25 + 0.5 * nextRand();
      const high = bodyHigh + Math.max(0, remainingWick * upperShare);
      const low = bodyLow - Math.max(0, remainingWick * (1 - upperShare));
      bars.push({
        barIndex: baseIdx + dir * i,
        open,
        high,
        low,
        close,
      });
      prevClose = close;
    }

    return bars;
  }

  /**
   * Generate simulated candles across all placed legs in sequence.
   */
  generateGhostSegments(barCountHints?: number[]): GhostSegmentBars[] {
    if (!this.isValid()) return [];
    const segments: GhostSegmentBars[] = [];
    for (let s = 0; s < this._anchors.length - 1; s++) {
      const hint = barCountHints?.[s];
      segments.push({
        segmentIndex: s,
        startAnchorIndex: s,
        endAnchorIndex: s + 1,
        bars: this.generateBarsForSegment(s, hint),
      });
    }
    return segments;
  }

  /**
   * Backward-compatible flat bar getter across all legs (or leg 0 when hint provided).
   */
  generateGhostBars(barCountHint?: number): GhostBar[] {
    if (!this.isValid()) return [];
    const all: GhostBar[] = [];
    for (let s = 0; s < this._anchors.length - 1; s++) {
      const segBars = this.generateBarsForSegment(s, s === 0 ? barCountHint : undefined);
      all.push(...(s > 0 && segBars.length > 2 ? segBars.slice(1) : segBars));
    }
    return all;
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    if (!this.isValid()) return [];
    const geometries: Geometry[] = [];
    for (let s = 0; s < this._anchors.length - 1; s++) {
      const p0 = this.anchorToPixel(this._anchors[s], viewport);
      const p1 = this.anchorToPixel(this._anchors[s + 1], viewport);
      if (p0 && p1) {
        geometries.push({ type: 'line', start: p0, end: p1 } as LineGeometry);
      }
    }
    return geometries;
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    for (let s = 0; s < this._anchors.length - 1; s++) {
      const p0 = this.anchorToPixel(this._anchors[s], viewport);
      const p1 = this.anchorToPixel(this._anchors[s + 1], viewport);
      if (!p0 || !p1) continue;

      if (distanceToLineSegment(point, p0, p1) <= 16) return true;

      const { totalDx, barPitch, hintCount } = this.getSegmentMetrics(s, p0, p1);
      if (totalDx < 4) continue;
      const bars = this.generateBarsForSegment(s, hintCount);
      const halfHitW = Math.max(5, Math.min(12, barPitch * 0.45));
      const startIdx = s > 0 && bars.length > 2 ? 1 : 0;

      for (let i = startIdx; i < bars.length; i++) {
        const frac = bars.length > 1 ? i / (bars.length - 1) : 0;
        const bx = p0.x + (p1.x - p0.x) * frac;
        if (Math.abs(point.x - bx) > halfHitW) continue;
        const yHigh = viewport.priceScale.priceToCoordinate(bars[i].high);
        const yLow = viewport.priceScale.priceToCoordinate(bars[i].low);
        if (yHigh === null || yLow === null) continue;
        const topY = Math.min(yHigh, yLow) - 6;
        const bottomY = Math.max(yHigh, yLow) + 6;
        if (point.y >= topY && point.y <= bottomY) {
          return true;
        }
      }
    }

    return false;
  }

  clone(newId: string): IDrawing {
    return new GhostFeed(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._ghostOptions }
    );
  }
}
