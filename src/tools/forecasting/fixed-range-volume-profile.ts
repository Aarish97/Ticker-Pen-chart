import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing, ControlPoint } from '../../core/types';
import { type Geometry, type RectangleGeometry, distanceToLineSegment } from '../../core/geometry';
import type { ChartBarData, ChartOverlayContext } from './chart-context-types';
import type { VwapVisibilityOptions } from './anchored-vwap';
import { FixedRangeVolumeProfilePaneView } from './fixed-range-volume-profile-pane-view';

export type VolumeProfileMode = 'up-down' | 'total' | 'delta';
export type VolumeProfilePlacement = 'left' | 'right';
export type VolumeProfileRowsLayout = 'number-of-rows' | 'ticks-per-row';

export interface VolumeProfileRow {
  priceLow: number;
  priceHigh: number;
  upVolume: number;
  downVolume: number;
  totalVolume: number;
  deltaVolume: number;
  inValueArea: boolean;
}

export interface DevelopingProfileSample {
  barIndex: number;
  pocPrice: number;
  vahPrice: number;
  valPrice: number;
}

export interface VolumeProfileResult {
  minLow: number;
  maxHigh: number;
  pocPrice: number;
  vahPrice: number;
  valPrice: number;
  maxRowVolume: number;
  maxRowDelta: number;
  rows: VolumeProfileRow[];
  developing?: DevelopingProfileSample[];
}

export interface VolumeProfileCommonOptions extends DrawingOptions {
  rowsLayout?: VolumeProfileRowsLayout;
  rowCount?: number;
  tickSize?: number;
  valueAreaPercent?: number;
  volumeMode?: VolumeProfileMode;
  placement?: VolumeProfilePlacement;
  widthPercent?: number;
  showVolumeProfile?: boolean;
  showValues?: boolean;
  valuesColor?: string;
  upVolumeColor?: string;
  downVolumeColor?: string;
  vaUpColor?: string;
  vaDownColor?: string;
  showLabels?: boolean;
  showVah?: boolean;
  vahColor?: string;
  vahStyle?: 'solid' | 'dashed' | 'dotted';
  vahOpacity?: number;
  showVal?: boolean;
  valColor?: string;
  valStyle?: 'solid' | 'dashed' | 'dotted';
  valOpacity?: number;
  showPoc?: boolean;
  pocColor?: string;
  pocStyle?: 'solid' | 'dashed' | 'dotted';
  pocOpacity?: number;
  showVahVal?: boolean;
  showDevelopingPoc?: boolean;
  developingPocColor?: string;
  developingPocStyle?: 'solid' | 'dashed' | 'dotted';
  developingPocOpacity?: number;
  showDevelopingVa?: boolean;
  developingVaColor?: string;
  developingVaStyle?: 'solid' | 'dashed' | 'dotted';
  developingVaOpacity?: number;
  histogramBoxColor?: string;
  extendRight?: boolean;
  extendPocRight?: boolean;
  extendVaRight?: boolean;
  visibility?: VwapVisibilityOptions;
}

export type FixedRangeVolumeProfileOptions = VolumeProfileCommonOptions;

function inferTickSize(data: ChartBarData[], startIdx: number, endIdx: number): number {
  let maxDecimals = 2;
  const step = Math.max(1, Math.floor((endIdx - startIdx + 1) / 16));
  for (let i = startIdx; i <= endIdx; i += step) {
    const close = Number(data[i]?.close);
    if (!Number.isFinite(close)) continue;
    const text = String(close);
    const dotIdx = text.indexOf('.');
    if (dotIdx !== -1) {
      maxDecimals = Math.min(8, Math.max(maxDecimals, text.length - dotIdx - 1));
    }
  }
  return Math.pow(10, -maxDecimals);
}

/**
 * Solve POC index and dual-step Value Area `[vaLow .. vaHigh]` bounds for `rows`.
 */
function solvePocAndValueArea(
  rows: VolumeProfileRow[],
  totalVolume: number,
  valueAreaPercent: number
): { pocIdx: number; maxRowVolume: number; maxRowDelta: number; vaLow: number; vaHigh: number } {
  const rowCount = rows.length;
  let pocIdx = 0;
  let maxRowVolume = 0;
  let maxRowDelta = 0;
  for (let r = 0; r < rowCount; r++) {
    rows[r].inValueArea = false;
    if (rows[r].totalVolume > maxRowVolume) {
      maxRowVolume = rows[r].totalVolume;
      pocIdx = r;
    }
    const absDelta = Math.abs(rows[r].deltaVolume);
    if (absDelta > maxRowDelta) maxRowDelta = absDelta;
  }

  // TradingView Value Area dual-step outward expansion from POC
  const targetVaVol = totalVolume * (Math.max(5, Math.min(100, valueAreaPercent)) / 100);
  let vaLow = pocIdx;
  let vaHigh = pocIdx;
  let accVol = rows[pocIdx]?.totalVolume ?? 0;
  if (rows[pocIdx]) rows[pocIdx].inValueArea = true;

  while (accVol < targetVaVol && (vaLow > 0 || vaHigh < rowCount - 1)) {
    const up1 = vaHigh + 1 < rowCount ? rows[vaHigh + 1].totalVolume : 0;
    const up2 = vaHigh + 2 < rowCount ? rows[vaHigh + 2].totalVolume : 0;
    const down1 = vaLow - 1 >= 0 ? rows[vaLow - 1].totalVolume : 0;
    const down2 = vaLow - 2 >= 0 ? rows[vaLow - 2].totalVolume : 0;

    const canUp = vaHigh < rowCount - 1;
    const canDown = vaLow > 0;
    const upSum = canUp ? up1 + up2 : -1;
    const downSum = canDown ? down1 + down2 : -1;

    if (upSum >= downSum && canUp) {
      const steps = vaHigh + 2 < rowCount ? 2 : 1;
      for (let s = 0; s < steps; s++) {
        vaHigh++;
        rows[vaHigh].inValueArea = true;
        accVol += rows[vaHigh].totalVolume;
      }
    } else if (canDown) {
      const steps = vaLow - 2 >= 0 ? 2 : 1;
      for (let s = 0; s < steps; s++) {
        vaLow--;
        rows[vaLow].inValueArea = true;
        accVol += rows[vaLow].totalVolume;
      }
    } else {
      break;
    }
  }

  return { pocIdx, maxRowVolume, maxRowDelta, vaLow, vaHigh };
}

/**
 * Compute binned Up/Down/Delta Volume Profile, Point of Control (POC),
 * Value Area (VAH/VAL via TradingView dual-row expansion), and optional
 * progressive developing POC/VA series across `[startIdx .. endIdx]`.
 */
export function computeVolumeProfileForSlice(
  data: ChartBarData[],
  startIdx: number,
  endIdx: number,
  options: {
    rowsLayout?: VolumeProfileRowsLayout;
    rowCount?: number;
    tickSize?: number;
    valueAreaPercent?: number;
    includeDeveloping?: boolean;
  } = {}
): VolumeProfileResult | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  if (!Number.isFinite(startIdx) || !Number.isFinite(endIdx)) return null;

  const rawMin = Math.min(Math.round(startIdx), Math.round(endIdx));
  const rawMax = Math.max(Math.round(startIdx), Math.round(endIdx));
  if (rawMax < 0 || rawMin >= data.length) return null;

  const minIdx = Math.max(0, Math.min(data.length - 1, rawMin));
  const maxIdx = Math.max(0, Math.min(data.length - 1, rawMax));

  let minLow = Number.POSITIVE_INFINITY;
  let maxHigh = Number.NEGATIVE_INFINITY;
  for (let i = minIdx; i <= maxIdx; i++) {
    const lo = Number(data[i].low);
    const hi = Number(data[i].high);
    if (Number.isFinite(lo) && lo < minLow) minLow = lo;
    if (Number.isFinite(hi) && hi > maxHigh) maxHigh = hi;
  }
  if (!Number.isFinite(minLow) || !Number.isFinite(maxHigh)) return null;
  if (maxHigh <= minLow) {
    const pad = Math.max(Math.abs(minLow) * 0.002, 0.01);
    minLow -= pad;
    maxHigh += pad;
  }

  const rowsLayout = options.rowsLayout ?? 'number-of-rows';
  const rowSizePref = Math.max(1, options.rowCount ?? 24);
  let rowCount: number;
  let bucketHeight: number;

  if (rowsLayout === 'ticks-per-row') {
    const tick = options.tickSize && options.tickSize > 0
      ? options.tickSize
      : inferTickSize(data, minIdx, maxIdx);
    const desiredStep = tick * rowSizePref;
    const rawCount = Math.ceil((maxHigh - minLow) / Math.max(1e-9, desiredStep));
    rowCount = Math.max(4, Math.min(120, rawCount));
    bucketHeight = (maxHigh - minLow) / rowCount;
  } else {
    rowCount = Math.max(6, Math.min(100, Math.round(rowSizePref)));
    bucketHeight = (maxHigh - minLow) / rowCount;
  }

  const rows: VolumeProfileRow[] = Array.from({ length: rowCount }, (_, r) => ({
    priceLow: minLow + r * bucketHeight,
    priceHigh: minLow + (r + 1) * bucketHeight,
    upVolume: 0,
    downVolume: 0,
    totalVolume: 0,
    deltaVolume: 0,
    inValueArea: false,
  }));

  const valueAreaPercent = options.valueAreaPercent ?? 70;
  const includeDeveloping = options.includeDeveloping === true;
  const developing: DevelopingProfileSample[] = [];
  const devStride = includeDeveloping ? Math.max(1, Math.floor((maxIdx - minIdx + 1) / 80)) : 1;

  let totalRangeVol = 0;
  for (let i = minIdx; i <= maxIdx; i++) {
    const bar = data[i];
    const lo = Number(bar.low);
    const hi = Number(bar.high);
    const o = Number(bar.open);
    const c = Number(bar.close);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;

    const vRaw = Number(bar.volume);
    const vol = Number.isFinite(vRaw) && vRaw > 0 ? vRaw : 1;
    const barSpan = hi - lo;
    const upFrac =
      barSpan > 1e-9 && Number.isFinite(c)
        ? Math.max(0.08, Math.min(0.92, (c - lo) / barSpan))
        : (Number.isFinite(c) && Number.isFinite(o) ? (c >= o ? 1 : 0) : 0.5);

    const rStart = Math.max(0, Math.min(rowCount - 1, Math.floor((lo - minLow) / bucketHeight)));
    const rEnd = Math.max(0, Math.min(rowCount - 1, Math.floor((hi - minLow) / bucketHeight)));

    if (barSpan <= 1e-9 || rStart === rEnd) {
      const targetRow = rows[rStart];
      const upVol = vol * upFrac;
      const downVol = vol - upVol;
      targetRow.upVolume += upVol;
      targetRow.downVolume += downVol;
      targetRow.totalVolume += vol;
      targetRow.deltaVolume = targetRow.upVolume - targetRow.downVolume;
    } else {
      for (let r = rStart; r <= rEnd; r++) {
        const row = rows[r];
        const overlap = Math.max(0, Math.min(hi, row.priceHigh) - Math.max(lo, row.priceLow));
        const share = vol * (overlap / barSpan);
        if (share <= 0) continue;
        const upShare = share * upFrac;
        const downShare = share - upShare;
        row.upVolume += upShare;
        row.downVolume += downShare;
        row.totalVolume += share;
        row.deltaVolume = row.upVolume - row.downVolume;
      }
    }
    totalRangeVol += vol;

    if (includeDeveloping && ((i - minIdx) % devStride === 0 || i === maxIdx)) {
      const solved = solvePocAndValueArea(rows, totalRangeVol, valueAreaPercent);
      const devPocRow = rows[solved.pocIdx];
      developing.push({
        barIndex: i,
        pocPrice: (devPocRow.priceLow + devPocRow.priceHigh) / 2,
        vahPrice: rows[solved.vaHigh].priceHigh,
        valPrice: rows[solved.vaLow].priceLow,
      });
    }
  }

  const finalSolved = solvePocAndValueArea(rows, totalRangeVol, valueAreaPercent);
  const pocRow = rows[finalSolved.pocIdx];

  return {
    minLow,
    maxHigh,
    pocPrice: (pocRow.priceLow + pocRow.priceHigh) / 2,
    vahPrice: rows[finalSolved.vaHigh].priceHigh,
    valPrice: rows[finalSolved.vaLow].priceLow,
    maxRowVolume: Math.max(finalSolved.maxRowVolume, 1e-9),
    maxRowDelta: Math.max(finalSolved.maxRowDelta, 1e-9),
    rows,
    ...(includeDeveloping ? { developing } : {}),
  };
}

export interface VolumeProfileHitTestParams {
  point: Point;
  viewport: Viewport;
  profile: VolumeProfileResult;
  leftX: number;
  rightX: number;
  histogramRightX?: number;
  maxHistogramWidth?: number;
  anchorOnly?: boolean;
  pocFullWidth?: boolean;
  barToPixelX?: (idx: number) => number | null;
  options: VolumeProfileCommonOptions;
}

/**
 * Shared element hit-test for FRVP and AVP. Matches rendered volume bars,
 * POC, VAH/VAL, and Developing POC/VA lines while leaving the shaded
 * background box un-clickable so pointer drags inside the shade pan the chart.
 */
export function testVolumeProfileElementsHit(params: VolumeProfileHitTestParams): boolean {
  const {
    point,
    viewport,
    profile,
    leftX,
    rightX,
    histogramRightX,
    maxHistogramWidth,
    anchorOnly = false,
    pocFullWidth = false,
    barToPixelX,
    options,
  } = params;
  const tol = 8;
  const histRight = histogramRightX ?? rightX;
  const boxSpanW = Math.max(4, rightX - leftX);
  const placement = options.placement ?? (anchorOnly ? 'right' : 'left');
  const volumeMode = options.volumeMode ?? 'up-down';
  const showVolumeProfile = options.showVolumeProfile !== false;

  if (showVolumeProfile) {
    const clampedPct = Math.max(10, Math.min(100, options.widthPercent ?? (anchorOnly ? 45 : 30)));
    const defaultBasisW = anchorOnly
      ? Math.max(120, (histRight - leftX) * 0.82)
      : Math.max(24, boxSpanW);
    const maxBarW = maxHistogramWidth ?? Math.max(18, defaultBasisW * (clampedPct / 100));

    for (const row of profile.rows) {
      const rY1 = viewport.priceScale.priceToCoordinate(row.priceHigh);
      const rY2 = viewport.priceScale.priceToCoordinate(row.priceLow);
      if (rY1 === null || rY2 === null) continue;
      const rowTop = Math.min(rY1, rY2);
      const rowBot = Math.max(rY1, rY2);
      if (point.y < rowTop - 2 || point.y > rowBot + 2) continue;

      const barW =
        volumeMode === 'delta'
          ? (Math.abs(row.deltaVolume) / profile.maxRowDelta) * maxBarW
          : (row.totalVolume / profile.maxRowVolume) * maxBarW;
      if (barW < 1) continue;

      const xStart = placement === 'right' ? histRight - barW : leftX;
      const xEnd = placement === 'right' ? histRight : leftX + barW;
      if (point.x >= xStart - 3 && point.x <= xEnd + 3) {
        return true;
      }
    }
  }

  if (options.showPoc !== false) {
    const yPoc = viewport.priceScale.priceToCoordinate(profile.pocPrice);
    if (yPoc !== null && Math.abs(point.y - yPoc) <= tol) {
      const pocStart = pocFullWidth ? 0 : leftX;
      const pocEnd = pocFullWidth || options.extendPocRight ? viewport.width : (anchorOnly ? histRight : rightX);
      if (point.x >= pocStart - 4 && point.x <= pocEnd + 4) {
        return true;
      }
    }
  }

  const vaEnd = options.extendVaRight ? viewport.width : rightX;
  const renderVah = options.showVah ?? options.showVahVal ?? false;
  const renderVal = options.showVal ?? options.showVahVal ?? false;
  if (renderVah) {
    const yVah = viewport.priceScale.priceToCoordinate(profile.vahPrice);
    if (yVah !== null && Math.abs(point.y - yVah) <= tol && point.x >= leftX - 4 && point.x <= vaEnd + 4) {
      return true;
    }
  }
  if (renderVal) {
    const yVal = viewport.priceScale.priceToCoordinate(profile.valPrice);
    if (yVal !== null && Math.abs(point.y - yVal) <= tol && point.x >= leftX - 4 && point.x <= vaEnd + 4) {
      return true;
    }
  }

  if (
    (options.showDevelopingPoc || options.showDevelopingVa) &&
    Array.isArray(profile.developing) &&
    profile.developing.length >= 2 &&
    barToPixelX
  ) {
    const checkSeries = (getPrice: (d: NonNullable<VolumeProfileResult['developing']>[number]) => number): boolean => {
      let prevPt: Point | null = null;
      for (const sample of profile.developing!) {
        const sx = barToPixelX(sample.barIndex);
        const sy = viewport.priceScale.priceToCoordinate(getPrice(sample));
        if (sx === null || sy === null || !Number.isFinite(sx) || !Number.isFinite(sy)) continue;
        if (prevPt) {
          const corner = { x: sx, y: prevPt.y };
          if (distanceToLineSegment(point, prevPt, corner) <= tol) return true;
          if (distanceToLineSegment(point, corner, { x: sx, y: sy }) <= tol) return true;
        }
        prevPt = { x: sx, y: sy };
      }
      if (prevPt && prevPt.x < rightX && distanceToLineSegment(point, prevPt, { x: rightX, y: prevPt.y }) <= tol) {
        return true;
      }
      return false;
    };
    if (options.showDevelopingPoc && checkSeries((d) => d.pocPrice)) return true;
    if (options.showDevelopingVa && (checkSeries((d) => d.vahPrice) || checkSeries((d) => d.valPrice))) return true;
  }

  return false;
}

/**
 * Fixed Range Volume Profile - Computes volume histogram by price level, POC, VAH, VAL,
 * and optional Developing POC / VA across a user-selected bar range.
 */
export class FixedRangeVolumeProfile extends Drawing {
  readonly type = 'fixed-range-volume-profile';

  protected static readonly REQUIRED_ANCHORS = 2;
  protected static readonly HIT_THRESHOLD = 8;

  private _profileOptions: FixedRangeVolumeProfileOptions;
  private _chartContext: ChartOverlayContext | null = null;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<FixedRangeVolumeProfileOptions> = {}
  ) {
    const {
      rowsLayout,
      rowCount,
      tickSize,
      valueAreaPercent,
      volumeMode,
      placement,
      widthPercent,
      showVolumeProfile,
      showValues,
      valuesColor,
      upVolumeColor,
      downVolumeColor,
      vaUpColor,
      vaDownColor,
      showLabels,
      showVah,
      vahColor,
      vahStyle,
      vahOpacity,
      showVal,
      valColor,
      valStyle,
      valOpacity,
      showPoc,
      pocColor,
      pocStyle,
      pocOpacity,
      showVahVal,
      showDevelopingPoc,
      developingPocColor,
      developingPocStyle,
      developingPocOpacity,
      showDevelopingVa,
      developingVaColor,
      developingVaStyle,
      developingVaOpacity,
      histogramBoxColor,
      extendRight,
      extendPocRight,
      extendVaRight,
      visibility,
      ...baseOptions
    } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#2962FF' }, baseOptions);
    this._profileOptions = {
      ...this._options,
      rowsLayout: rowsLayout ?? 'number-of-rows',
      rowCount: rowCount ?? 24,
      tickSize,
      valueAreaPercent: valueAreaPercent ?? 70,
      volumeMode: volumeMode ?? 'up-down',
      placement: placement ?? 'left',
      widthPercent: widthPercent ?? 30,
      showVolumeProfile: showVolumeProfile ?? true,
      showValues: showValues ?? false,
      valuesColor: valuesColor ?? '#787b86',
      upVolumeColor: upVolumeColor ?? 'rgba(8, 153, 129, 0.5)',
      downVolumeColor: downVolumeColor ?? 'rgba(218, 52, 102, 0.5)',
      vaUpColor: vaUpColor ?? 'rgba(26, 178, 172, 0.86)',
      vaDownColor: vaDownColor ?? 'rgba(218, 52, 102, 0.86)',
      showLabels: showLabels ?? false,
      showVah: showVah ?? showVahVal ?? false,
      vahColor: vahColor ?? '#787b86',
      vahStyle: vahStyle ?? 'solid',
      vahOpacity: vahOpacity ?? 1,
      showVal: showVal ?? showVahVal ?? false,
      valColor: valColor ?? '#787b86',
      valStyle: valStyle ?? 'solid',
      valOpacity: valOpacity ?? 1,
      showPoc: showPoc ?? true,
      pocColor: pocColor ?? '#e0e3eb',
      pocStyle: pocStyle ?? 'solid',
      pocOpacity: pocOpacity ?? 1,
      showVahVal: showVahVal ?? false,
      showDevelopingPoc: showDevelopingPoc ?? false,
      developingPocColor: developingPocColor ?? '#787b86',
      developingPocStyle: developingPocStyle ?? 'solid',
      developingPocOpacity: developingPocOpacity ?? 1,
      showDevelopingVa: showDevelopingVa ?? false,
      developingVaColor: developingVaColor ?? '#089981',
      developingVaStyle: developingVaStyle ?? 'solid',
      developingVaOpacity: developingVaOpacity ?? 1,
      histogramBoxColor: histogramBoxColor ?? 'rgba(33, 150, 243, 0.08)',
      extendRight: extendRight ?? false,
      extendPocRight: extendPocRight ?? false,
      extendVaRight: extendVaRight ?? false,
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

  get profileOptions(): FixedRangeVolumeProfileOptions {
    return this._profileOptions;
  }

  get chartContext(): ChartOverlayContext | null {
    return this._chartContext;
  }

  setChartContext(ctx: ChartOverlayContext): void {
    this._chartContext = ctx;
  }

  isValid(): boolean {
    return this._anchors.length >= 1;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new FixedRangeVolumeProfilePaneView(this)];
  }

  getEffectiveRightX(p0X: number, p1X: number): number {
    const baseRight = Math.max(p0X, p1X);
    if (!this._profileOptions.extendRight) return baseRight;
    const ctx = this._chartContext;
    const dataLen = ctx?.dataList?.length ?? 0;
    if (dataLen > 0 && ctx?.barToPixelX) {
      const endX = ctx.barToPixelX(dataLen - 1);
      if (endX !== null && Number.isFinite(endX)) {
        return Math.max(baseRight, endX);
      }
    }
    return baseRight;
  }

  computeProfile(): VolumeProfileResult | null {
    const ctx = this._chartContext;
    const data = ctx?.dataList;
    if (!Array.isArray(data) || data.length === 0) return null;
    if (!ctx?.anchorIndices || ctx.anchorIndices.length < 2) return null;

    const startIdx = Math.min(ctx.anchorIndices[0], ctx.anchorIndices[1]);
    const endIdx = this._profileOptions.extendRight
      ? data.length - 1
      : Math.max(ctx.anchorIndices[0], ctx.anchorIndices[1]);

    return computeVolumeProfileForSlice(data, startIdx, endIdx, {
      rowsLayout: this._profileOptions.rowsLayout,
      rowCount: this._profileOptions.rowCount ?? 24,
      tickSize: this._profileOptions.tickSize,
      valueAreaPercent: this._profileOptions.valueAreaPercent ?? 70,
      includeDeveloping:
        this._profileOptions.showDevelopingPoc === true ||
        this._profileOptions.showDevelopingVa === true,
    });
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

    if (!p1) return [{ index: 0, x: p0.x, y: p0.y, radius: 6 }];

    const profile = this.computeProfile();
    if (!profile) {
      return [
        { index: 0, x: p0.x, y: p0.y, radius: 6 },
        { index: 1, x: p1.x, y: p1.y, radius: 6 },
      ];
    }
    const yTop = viewport.priceScale.priceToCoordinate(profile.maxHigh);
    const yBot = viewport.priceScale.priceToCoordinate(profile.minLow);
    if (yTop === null || yBot === null) {
      return [
        { index: 0, x: p0.x, y: p0.y, radius: 6 },
        { index: 1, x: p1.x, y: p1.y, radius: 6 },
      ];
    }
    const boxTop = Math.min(yTop, yBot);
    const boxBot = Math.max(yTop, yBot);
    return [
      { index: 0, x: p0.x, y: boxTop, radius: 6 },
      { index: 1, x: p1.x, y: boxBot, radius: 6 },
    ];
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    if (this._anchors.length < 2) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return [];
    const left = Math.min(p0.x, p1.x);
    const right = this.getEffectiveRightX(p0.x, p1.x);
    const profile = this.computeProfile();
    const yTop = profile ? viewport.priceScale.priceToCoordinate(profile.maxHigh) : null;
    const yBot = profile ? viewport.priceScale.priceToCoordinate(profile.minLow) : null;
    const top = yTop !== null && yBot !== null ? Math.min(yTop, yBot) : Math.min(p0.y, p1.y);
    const height = yTop !== null && yBot !== null ? Math.max(8, Math.abs(yBot - yTop)) : Math.abs(p1.y - p0.y);
    return [{
      type: 'rectangle',
      topLeft: { x: left, y: top },
      width: Math.max(1, right - left),
      height,
    } as RectangleGeometry];
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this._anchors.length >= 2 ? this.anchorToPixel(this._anchors[1], viewport) : null;
    if (!p0) return false;

    if ((this as any)._isDrawing === true) {
      if (Math.abs(point.x - p0.x) <= FixedRangeVolumeProfile.HIT_THRESHOLD) return true;
      if (p1 && Math.abs(point.x - p1.x) <= FixedRangeVolumeProfile.HIT_THRESHOLD) return true;
      return p1 ? distanceToLineSegment(point, p0, { x: p1.x, y: p0.y }) <= FixedRangeVolumeProfile.HIT_THRESHOLD : false;
    }

    if (!p1) return false;

    const left = Math.min(p0.x, p1.x);
    const right = this.getEffectiveRightX(p0.x, p1.x);
    const profile = this.computeProfile();
    if (profile) {
      return testVolumeProfileElementsHit({
        point,
        viewport,
        profile,
        leftX: left,
        rightX: right,
        barToPixelX: this._chartContext?.barToPixelX,
        options: this._profileOptions,
      });
    }

    return distanceToLineSegment(point, p0, p1) <= FixedRangeVolumeProfile.HIT_THRESHOLD;
  }

  clone(newId: string): IDrawing {
    return new FixedRangeVolumeProfile(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._profileOptions }
    );
  }
}
