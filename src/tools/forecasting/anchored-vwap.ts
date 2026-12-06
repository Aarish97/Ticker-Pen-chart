import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing, ControlPoint } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import type { ChartOverlayContext } from './chart-context-types';
import { AnchoredVwapPaneView } from './anchored-vwap-pane-view';

export type VwapSource =
  | 'open'
  | 'high'
  | 'low'
  | 'close'
  | 'volume'
  | 'hl2'
  | 'hlc3'
  | 'ohlc4'
  | 'hlcc4';

export type VwapBandsCalcMode = 'stdDev' | 'percentage';

export interface VwapVisibilityOptions {
  seconds?: boolean;
  minutes?: boolean;
  hours?: boolean;
  days?: boolean;
  weeks?: boolean;
  months?: boolean;
}

export interface VwapSample {
  barIndex: number;
  vwap: number;
  upperBand: number;
  lowerBand: number;
  upper1: number;
  lower1: number;
  upper2: number;
  lower2: number;
  upper3: number;
  lower3: number;
}

export interface AnchoredVwapOptions extends DrawingOptions {
  calcMode?: VwapBandsCalcMode;
  source?: VwapSource;
  showBand1?: boolean;
  bandMult1?: number;
  showBand2?: boolean;
  bandMult2?: number;
  showBand3?: boolean;
  bandMult3?: number;
  showBands?: boolean;
  showLabel?: boolean;
  bandsOpacity?: number;
  showLowerBand1?: boolean;
  lowerBand1Color?: string;
  lowerBand1Style?: 'solid' | 'dashed' | 'dotted';
  lowerBand1Width?: number;
  lowerBand1Opacity?: number;
  showUpperBand1?: boolean;
  upperBand1Color?: string;
  upperBand1Style?: 'solid' | 'dashed' | 'dotted';
  upperBand1Width?: number;
  upperBand1Opacity?: number;
  showBg1?: boolean;
  bg1Color?: string;
  showLowerBand2?: boolean;
  lowerBand2Color?: string;
  lowerBand2Style?: 'solid' | 'dashed' | 'dotted';
  lowerBand2Width?: number;
  lowerBand2Opacity?: number;
  showUpperBand2?: boolean;
  upperBand2Color?: string;
  upperBand2Style?: 'solid' | 'dashed' | 'dotted';
  upperBand2Width?: number;
  upperBand2Opacity?: number;
  showLowerBand3?: boolean;
  lowerBand3Color?: string;
  lowerBand3Style?: 'solid' | 'dashed' | 'dotted';
  lowerBand3Width?: number;
  lowerBand3Opacity?: number;
  showUpperBand3?: boolean;
  upperBand3Color?: string;
  upperBand3Style?: 'solid' | 'dashed' | 'dotted';
  upperBand3Width?: number;
  upperBand3Opacity?: number;
  visibility?: VwapVisibilityOptions;
}

function getSourcePrice(bar: { open: number; high: number; low: number; close: number; volume?: number }, source: VwapSource): number {
  const o = Number(bar.open);
  const h = Number(bar.high);
  const l = Number(bar.low);
  const c = Number(bar.close);
  switch (source) {
    case 'open':
      return o;
    case 'high':
      return h;
    case 'low':
      return l;
    case 'close':
      return c;
    case 'volume':
      return Number(bar.volume ?? 0);
    case 'hl2':
      return (h + l) / 2;
    case 'ohlc4':
      return (o + h + l + c) / 4;
    case 'hlcc4':
      return (h + l + c + c) / 4;
    case 'hlc3':
    default:
      return (h + l + c) / 3;
  }
}

/**
 * Anchored VWAP - Cumulative volume-weighted average price starting from the chosen bar.
 */
export class AnchoredVwap extends Drawing {
  readonly type = 'anchored-vwap';

  protected static readonly REQUIRED_ANCHORS = 1;
  protected static readonly HIT_THRESHOLD = 8;

  private _vwapOptions: AnchoredVwapOptions;
  private _chartContext: ChartOverlayContext | null = null;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<AnchoredVwapOptions> = {}
  ) {
    const {
      calcMode,
      source,
      showBand1,
      bandMult1,
      showBand2,
      bandMult2,
      showBand3,
      bandMult3,
      showBands,
      showLabel,
      bandsOpacity,
      showLowerBand1,
      lowerBand1Color,
      lowerBand1Style,
      lowerBand1Width,
      lowerBand1Opacity,
      showUpperBand1,
      upperBand1Color,
      upperBand1Style,
      upperBand1Width,
      upperBand1Opacity,
      showBg1,
      bg1Color,
      showLowerBand2,
      lowerBand2Color,
      lowerBand2Style,
      lowerBand2Width,
      lowerBand2Opacity,
      showUpperBand2,
      upperBand2Color,
      upperBand2Style,
      upperBand2Width,
      upperBand2Opacity,
      showLowerBand3,
      lowerBand3Color,
      lowerBand3Style,
      lowerBand3Width,
      lowerBand3Opacity,
      showUpperBand3,
      upperBand3Color,
      upperBand3Style,
      upperBand3Width,
      upperBand3Opacity,
      visibility,
      ...baseOptions
    } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#2962FF' }, baseOptions);
    const resolvedShowBand1 = showBand1 ?? showBands ?? true;
    this._vwapOptions = {
      ...this._options,
      calcMode: calcMode ?? 'stdDev',
      source: source ?? 'hlc3',
      showBand1: resolvedShowBand1,
      bandMult1: typeof bandMult1 === 'number' && Number.isFinite(bandMult1) ? bandMult1 : 1,
      showBand2: showBand2 ?? false,
      bandMult2: typeof bandMult2 === 'number' && Number.isFinite(bandMult2) ? bandMult2 : 2,
      showBand3: showBand3 ?? false,
      bandMult3: typeof bandMult3 === 'number' && Number.isFinite(bandMult3) ? bandMult3 : 3,
      showBands: resolvedShowBand1,
      showLabel: showLabel ?? true,
      bandsOpacity: typeof bandsOpacity === 'number' && Number.isFinite(bandsOpacity)
        ? Math.max(0, Math.min(1, bandsOpacity))
        : 0.08,
      showLowerBand1: showLowerBand1 ?? true,
      lowerBand1Color: lowerBand1Color || '#4caf50',
      lowerBand1Style: lowerBand1Style ?? 'solid',
      lowerBand1Width: lowerBand1Width ?? 1,
      lowerBand1Opacity: lowerBand1Opacity ?? 1,
      showUpperBand1: showUpperBand1 ?? true,
      upperBand1Color: upperBand1Color || '#4caf50',
      upperBand1Style: upperBand1Style ?? 'solid',
      upperBand1Width: upperBand1Width ?? 1,
      upperBand1Opacity: upperBand1Opacity ?? 1,
      showBg1: showBg1 ?? true,
      bg1Color: bg1Color || 'rgba(76, 175, 80, 0.08)',
      showLowerBand2: showLowerBand2 ?? true,
      lowerBand2Color: lowerBand2Color || '#808000',
      lowerBand2Style: lowerBand2Style ?? 'solid',
      lowerBand2Width: lowerBand2Width ?? 1,
      lowerBand2Opacity: lowerBand2Opacity ?? 1,
      showUpperBand2: showUpperBand2 ?? true,
      upperBand2Color: upperBand2Color || '#808000',
      upperBand2Style: upperBand2Style ?? 'solid',
      upperBand2Width: upperBand2Width ?? 1,
      upperBand2Opacity: upperBand2Opacity ?? 1,
      showLowerBand3: showLowerBand3 ?? true,
      lowerBand3Color: lowerBand3Color || '#00897b',
      lowerBand3Style: lowerBand3Style ?? 'solid',
      lowerBand3Width: lowerBand3Width ?? 1,
      lowerBand3Opacity: lowerBand3Opacity ?? 1,
      showUpperBand3: showUpperBand3 ?? true,
      upperBand3Color: upperBand3Color || '#00897b',
      upperBand3Style: upperBand3Style ?? 'solid',
      upperBand3Width: upperBand3Width ?? 1,
      upperBand3Opacity: upperBand3Opacity ?? 1,
      visibility: visibility ?? {
        seconds: true,
        minutes: true,
        hours: true,
        days: true,
        weeks: true,
        months: true,
      },
    };
  }

  get vwapOptions(): AnchoredVwapOptions {
    return this._vwapOptions;
  }

  get chartContext(): ChartOverlayContext | null {
    return this._chartContext;
  }

  setChartContext(ctx: ChartOverlayContext): void {
    this._chartContext = ctx;
  }

  isValid(): boolean {
    return this._anchors.length >= AnchoredVwap.REQUIRED_ANCHORS;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new AnchoredVwapPaneView(this)];
  }

  computeVwapSeries(): VwapSample[] {
    const ctx = this._chartContext;
    const data = ctx?.dataList;
    if (!Array.isArray(data) || data.length === 0) return [];

    const rawStart = ctx?.anchorIndices?.[0];
    if (rawStart === undefined || !Number.isFinite(rawStart)) return [];
    const startIdx = Math.max(0, Math.min(data.length - 1, Math.round(rawStart)));

    const source = this._vwapOptions.source ?? 'hlc3';
    const calcMode = this._vwapOptions.calcMode ?? 'stdDev';
    const mult1 = this._vwapOptions.bandMult1 ?? 1;
    const mult2 = this._vwapOptions.bandMult2 ?? 2;
    const mult3 = this._vwapOptions.bandMult3 ?? 3;

    const samples: VwapSample[] = [];
    let cumPV = 0;
    let cumPV2 = 0;
    let cumV = 0;

    for (let i = startIdx; i < data.length; i++) {
      const bar = data[i];
      const srcVal = getSourcePrice(bar, source);
      if (!Number.isFinite(srcVal)) continue;
      const vRaw = Number(bar.volume);
      const vol = Number.isFinite(vRaw) && vRaw > 0 ? vRaw : 1;

      cumPV += srcVal * vol;
      cumPV2 += srcVal * srcVal * vol;
      cumV += vol;

      const vwap = cumPV / cumV;
      const baseDeviation = calcMode === 'percentage'
        ? Math.abs(vwap) / 100
        : Math.sqrt(Math.max(0, cumPV2 / cumV - vwap * vwap));

      const off1 = baseDeviation * mult1;
      const off2 = baseDeviation * mult2;
      const off3 = baseDeviation * mult3;

      samples.push({
        barIndex: i,
        vwap,
        upperBand: vwap + off1,
        lowerBand: vwap - off1,
        upper1: vwap + off1,
        lower1: vwap - off1,
        upper2: vwap + off2,
        lower2: vwap - off2,
        upper3: vwap + off3,
        lower3: vwap - off3,
      });
    }

    return samples;
  }

  override getControlPoints(viewport: Viewport): (Point | ControlPoint)[] {
    if (!this.isValid()) return [];
    const samples = this.computeVwapSeries();
    const ctx = this._chartContext;
    if (samples.length > 0 && ctx) {
      const firstX = ctx.barToPixelX(samples[0].barIndex);
      const firstY = viewport.priceScale.priceToCoordinate(samples[0].vwap);
      if (firstX !== null && firstY !== null && Number.isFinite(firstX) && Number.isFinite(firstY)) {
        return [{ index: 0, x: firstX, y: firstY, radius: 6 }];
      }
    }
    return super.getControlPoints(viewport);
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    if (!this.isValid()) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    if (!p0) return [];
    return [{ type: 'line', start: p0, end: { x: viewport.width, y: p0.y } } as LineGeometry];
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    if (p0 && Math.hypot(point.x - p0.x, point.y - p0.y) <= 12) return true;

    const samples = this.computeVwapSeries();
    const ctx = this._chartContext;
    if (samples.length >= 2 && ctx) {
      let prevPt: Point | null = null;
      for (const s of samples) {
        const x = ctx.barToPixelX(s.barIndex);
        const y = viewport.priceScale.priceToCoordinate(s.vwap);
        if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
        const curPt = { x, y };
        if (prevPt && distanceToLineSegment(point, prevPt, curPt) <= AnchoredVwap.HIT_THRESHOLD) {
          return true;
        }
        prevPt = curPt;
      }
      return false;
    }

    if (!p0) return false;
    return distanceToLineSegment(point, p0, { x: viewport.width, y: p0.y }) <= AnchoredVwap.HIT_THRESHOLD;
  }

  clone(newId: string): IDrawing {
    return new AnchoredVwap(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._vwapOptions }
    );
  }
}
