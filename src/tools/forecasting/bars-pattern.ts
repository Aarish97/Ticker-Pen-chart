import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing, ControlPoint } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import type { ChartBarData, ChartOverlayContext } from './chart-context-types';
import type { VwapVisibilityOptions } from './anchored-vwap';
import { BarsPatternPaneView } from './bars-pattern-pane-view';

export type BarsPatternMode =
  | 'bars'
  | 'open'
  | 'high'
  | 'low'
  | 'close'
  | 'hl2'
  | 'hlc3'
  | 'ohlc4';

export function getBarsPatternModePrice(bar: CapturedOhlcBar, mode: BarsPatternMode): number {
  switch (mode) {
    case 'open':
      return bar.open;
    case 'high':
      return bar.high;
    case 'low':
      return bar.low;
    case 'hl2':
      return (bar.high + bar.low) / 2;
    case 'hlc3':
      return (bar.high + bar.low + bar.close) / 3;
    case 'ohlc4':
      return (bar.open + bar.high + bar.low + bar.close) / 4;
    case 'close':
    default:
      return bar.close;
  }
}

export interface CapturedOhlcBar {
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface CapturedBarsPattern {
  bars: CapturedOhlcBar[];
  sourceP0Price: number;
  sourceP1Price: number;
  minLow: number;
  maxHigh: number;
}

/**
 * Capture historical OHLC bars spanning `[anchorIndices[0] .. anchorIndices[1]]`
 * from chart candle history so the cloned pattern persists even when dragged
 * into future right-margin space.
 */
export function captureBarsPatternFromContext(
  dataList: ChartBarData[],
  points: Array<{ value?: number }>,
  anchorIndices: number[]
): CapturedBarsPattern | null {
  if (!Array.isArray(dataList) || dataList.length === 0 || points.length < 2) {
    return null;
  }

  const rawIdx0 = Number.isFinite(anchorIndices[0]) ? Math.round(anchorIndices[0]) : 0;
  const rawIdx1 = Number.isFinite(anchorIndices[1]) ? Math.round(anchorIndices[1]) : rawIdx0;
  const startBar = Math.max(0, Math.min(rawIdx0, rawIdx1));
  const endBar = Math.min(dataList.length - 1, Math.max(rawIdx0, rawIdx1));

  let slice: ChartBarData[] = [];
  let shiftedFromHistory = false;
  if (startBar <= endBar && endBar >= 0 && startBar < dataList.length) {
    slice = dataList.slice(startBar, endBar + 1);
  } else {
    const span = Math.max(4, Math.min(40, Math.round(Math.abs(rawIdx1 - rawIdx0)) + 1));
    slice = dataList.slice(-Math.min(span, dataList.length));
    shiftedFromHistory = true;
  }

  if (slice.length === 0) return null;
  if (slice.length > 300) {
    slice = slice.slice(0, 300);
  }

  const p0Val = Number(points[0]?.value ?? slice[0].open);
  const offsetDelta = shiftedFromHistory ? p0Val - Number(slice[0].open) : 0;
  const bars: CapturedOhlcBar[] = slice.map((b) => ({
    open: Number(b.open) + offsetDelta,
    high: Number(b.high) + offsetDelta,
    low: Number(b.low) + offsetDelta,
    close: Number(b.close) + offsetDelta,
  }));

  const minLow = bars.reduce((m, b) => Math.min(m, b.low), bars[0].low);
  const maxHigh = bars.reduce((m, b) => Math.max(m, b.high), bars[0].high);

  return {
    bars,
    sourceP0Price: Number(points[0]?.value ?? bars[0].open),
    sourceP1Price: Number(points[1]?.value ?? bars[bars.length - 1].close),
    minLow,
    maxHigh,
  };
}

/**
 * Bars Pattern options
 */
export interface BarsPatternOptions extends DrawingOptions {
  showLabels?: boolean;
  filled?: boolean;
  patternColor?: string;
  mirrored?: boolean;
  flipped?: boolean;
  mode?: BarsPatternMode;
  showWicks?: boolean;
  showBorders?: boolean;
  transparency?: number;
  visibility?: VwapVisibilityOptions;
  __capturedPattern?: CapturedBarsPattern;
}

/**
 * BarsPattern - TradingView-style 2-point historical candlestick cloner.
 *
 * Workflow:
 * - Anchors [0] and [1] select the source bar span on historical candles.
 * - Captures actual OHLC bars and projects them as translucent ghost candles
 *   across [P0 .. P1] that can be dragged anywhere on the chart (including future space)
 *   or stretched/mirrored via corner handles.
 */
export class BarsPattern extends Drawing {
  readonly type = 'bars-pattern';

  protected static readonly REQUIRED_ANCHORS = 2;
  protected static readonly HIT_THRESHOLD = 8;

  private _barsPatternOptions: BarsPatternOptions;
  private _chartContext: ChartOverlayContext | null = null;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<BarsPatternOptions> = {}
  ) {
    const {
      showLabels,
      filled,
      patternColor,
      mirrored,
      flipped,
      mode,
      showWicks,
      showBorders,
      transparency,
      visibility,
      __capturedPattern,
      ...baseOptions
    } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#2962FF' }, baseOptions);

    this._barsPatternOptions = {
      ...this._options,
      showLabels: showLabels ?? true,
      filled: filled ?? true,
      patternColor: patternColor ?? style.lineColor ?? '#2962FF',
      mirrored: mirrored ?? false,
      flipped: flipped ?? false,
      mode: mode ?? 'bars',
      showWicks: showWicks ?? true,
      showBorders: showBorders ?? true,
      transparency: typeof transparency === 'number' && Number.isFinite(transparency)
        ? Math.max(0, Math.min(100, transparency))
        : 55,
      visibility: visibility ?? {
        seconds: true,
        minutes: true,
        hours: true,
        days: true,
        weeks: true,
        months: true,
      },
      __capturedPattern,
    };
  }

  get barsPatternOptions(): BarsPatternOptions {
    return this._barsPatternOptions;
  }

  get chartContext(): ChartOverlayContext | null {
    return this._chartContext;
  }

  setChartContext(ctx: ChartOverlayContext): void {
    this._chartContext = ctx;
  }

  setBarsPatternOptions(options: Partial<BarsPatternOptions>): void {
    this._barsPatternOptions = { ...this._barsPatternOptions, ...options };
    this.requestUpdate();
  }

  isValid(): boolean {
    return this._anchors.length >= 1;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new BarsPatternPaneView(this)];
  }

  /**
   * Resolve the pattern source OHLC bars (cached after click-2 completion, or
   * sampled live from `chartContext.dataList` while placing) mapped onto the
   * current anchor position and vertical scale.
   */
  getProjectedBars(): {
    bars: CapturedOhlcBar[];
    minLow: number;
    maxHigh: number;
  } | null {
    if (this._anchors.length < 2) return null;

    let captured = this._barsPatternOptions.__capturedPattern;
    if (!captured || !Array.isArray(captured.bars) || captured.bars.length === 0) {
      const dataList = this._chartContext?.dataList;
      const indices = this._chartContext?.anchorIndices ?? [];
      if (Array.isArray(dataList) && dataList.length > 0 && indices.length >= 2) {
        captured = captureBarsPatternFromContext(
          dataList,
          this._anchors.map((a) => ({ value: a.price })),
          indices
        ) ?? undefined;
      }
    }

    if (!captured || captured.bars.length === 0) return null;

    const p0Price = this._anchors[0].price;
    const p1Price = this._anchors[1].price;
    const origSpan = Math.max(1e-8, captured.maxHigh - captured.minLow);
    const targetLow = Math.min(p0Price, p1Price);
    const targetHigh = Math.max(p0Price, p1Price);
    const targetSpan = Math.max(1e-8, targetHigh - targetLow);
    const mirrored = Boolean(this._barsPatternOptions.mirrored);
    const flipped = Boolean(this._barsPatternOptions.flipped);

    const mapPrice = (v: number): number => {
      const t = (v - captured!.minLow) / origSpan;
      return targetLow + (flipped ? 1 - t : t) * targetSpan;
    };

    const sourceBars = mirrored ? [...captured.bars].reverse() : captured.bars;

    let minLow = Infinity;
    let maxHigh = -Infinity;
    const projected: CapturedOhlcBar[] = sourceBars.map((b) => {
      const open = mapPrice(b.open);
      const close = mapPrice(b.close);
      const hRaw = mapPrice(b.high);
      const lRaw = mapPrice(b.low);
      const high = Math.max(hRaw, lRaw, open, close);
      const low = Math.min(hRaw, lRaw, open, close);
      if (low < minLow) minLow = low;
      if (high > maxHigh) maxHigh = high;
      return { open, high, low, close };
    });

    return { bars: projected, minLow, maxHigh };
  }

  getPatternInfo(): {
    priceRange: number;
    timeSpan: number;
    projectedEndPrice: number;
  } {
    if (this._anchors.length < 2) {
      return { priceRange: 0, timeSpan: 0, projectedEndPrice: 0 };
    }
    const projected = this.getProjectedBars();
    if (!projected || projected.bars.length === 0) {
      return {
        priceRange: Math.abs(this._anchors[1].price - this._anchors[0].price),
        timeSpan: 0,
        projectedEndPrice: this._anchors[1].price,
      };
    }
    return {
      priceRange: Math.max(0, projected.maxHigh - projected.minLow),
      timeSpan: projected.bars.length,
      projectedEndPrice: projected.bars[projected.bars.length - 1].close,
    };
  }

  override getControlPoints(viewport: Viewport): (Point | ControlPoint)[] {
    if (this._anchors.length < 1) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    if (!p0) return [];
    const p1 = this._anchors.length >= 2 ? this.anchorToPixel(this._anchors[1], viewport) : null;
    if ((this as any)._isDrawing === true) {
      return p1
        ? [
            { index: 0, x: p0.x, y: p0.y, radius: 6 },
            { index: 1, x: p1.x, y: p0.y, radius: 6 },
          ]
        : [{ index: 0, x: p0.x, y: p0.y, radius: 6 }];
    }
    return p1
      ? [
          { index: 0, x: p0.x, y: p0.y, radius: 6 },
          { index: 1, x: p1.x, y: p1.y, radius: 6 },
        ]
      : [{ index: 0, x: p0.x, y: p0.y, radius: 6 }];
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    if (this._anchors.length < 2) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return [];
    return [{ type: 'line', start: p0, end: p1 } as LineGeometry];
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;

    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    if (this._anchors.length < 2) return false;
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return false;

    if ((this as any)._isDrawing === true) {
      if (Math.abs(point.x - p0.x) <= BarsPattern.HIT_THRESHOLD) return true;
      if (Math.abs(point.x - p1.x) <= BarsPattern.HIT_THRESHOLD) return true;
      return distanceToLineSegment(point, p0, { x: p1.x, y: p0.y }) <= BarsPattern.HIT_THRESHOLD;
    }

    const projected = this.getProjectedBars();
    if (projected && projected.bars.length > 0) {
      const leftX = Math.min(p0.x, p1.x);
      const rightX = Math.max(p0.x, p1.x);
      const spanX = Math.abs(rightX - leftX);
      const count = projected.bars.length;
      const mode = this._barsPatternOptions.mode || 'bars';

      if (mode !== 'bars') {
        let prevPt: Point | null = null;
        for (let i = 0; i < count; i++) {
          const frac = count > 1 ? i / (count - 1) : 0.5;
          const bx = leftX + spanX * frac;
          const by = viewport.priceScale.priceToCoordinate(getBarsPatternModePrice(projected.bars[i], mode));
          if (by === null) continue;
          const curPt = { x: bx, y: by };
          if (prevPt && distanceToLineSegment(point, prevPt, curPt) <= BarsPattern.HIT_THRESHOLD) {
            return true;
          }
          if (!prevPt && Math.hypot(point.x - curPt.x, point.y - curPt.y) <= BarsPattern.HIT_THRESHOLD) {
            return true;
          }
          prevPt = curPt;
        }
        return false;
      }

      const stepPx = count > 1 ? spanX / (count - 1) : Math.max(8, spanX);
      const halfHitW = Math.max(6, Math.min(18, stepPx * 0.55));

      for (let i = 0; i < count; i++) {
        const frac = count > 1 ? i / (count - 1) : 0.5;
        const bx = leftX + spanX * frac;
        if (Math.abs(point.x - bx) > halfHitW) continue;
        const yHigh = viewport.priceScale.priceToCoordinate(projected.bars[i].high);
        const yLow = viewport.priceScale.priceToCoordinate(projected.bars[i].low);
        if (yHigh === null || yLow === null) continue;
        if (point.y >= Math.min(yHigh, yLow) - 6 && point.y <= Math.max(yHigh, yLow) + 6) {
          return true;
        }
      }
    }

    return false;
  }

  clone(newId: string): IDrawing {
    return new BarsPattern(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._barsPatternOptions }
    );
  }

  static create(
    id: string,
    pointA: Anchor,
    pointB: Anchor,
    style?: Partial<DrawingStyle>,
    options?: Partial<BarsPatternOptions>
  ): BarsPattern {
    return new BarsPattern(id, [pointA, pointB], style, options);
  }
}
