import { registerIndicator } from 'tickerpen';

export type FootprintType = 'buy_sell' | 'delta' | 'total' | 'ladder';
export type FootprintDisplayStyle = 'profile' | 'cluster';
export type FootprintRowSizeMode = 'auto' | 'manual';

export interface FootprintSettings {
  type: FootprintType;
  displayStyle: FootprintDisplayStyle;
  rowSizeMode: FootprintRowSizeMode;
  atrLength: number;
  ticksPerRow: number;
  showPoc: boolean;
  pocColor: string;
  showVa: boolean;
  vaPercent: number;
  vaColor: string;
  showImbalance: boolean;
  imbalancePercent: number;
  buyImbalanceColor: string;
  sellImbalanceColor: string;
  showStackedImbalance: boolean;
  stackedCount: number;
  showSummary: boolean;
  showSummaryTable: boolean;
  showCandle: boolean;
  buyColor: string;
  sellColor: string;
}

export const DEFAULT_FOOTPRINT_STYLE_CONFIG = {
  footprintType: 'buy_sell' as FootprintType,
  footprintDisplayStyle: 'profile' as FootprintDisplayStyle,
  footprintRowSizeMode: 'auto' as FootprintRowSizeMode,
  footprintAtrLength: 14,
  footprintTicksPerRow: 10,
  footprintShowPoc: true,
  footprintPocColor: '#f5d547',
  footprintShowVa: true,
  footprintVaPercent: 70,
  footprintVaColor: '#2962ff',
  footprintShowImbalance: true,
  footprintImbalancePercent: 300,
  footprintBuyImbalanceColor: '#00e676',
  footprintSellImbalanceColor: '#ff5252',
  footprintShowStackedImbalance: true,
  footprintStackedCount: 3,
  footprintShowSummary: true,
  footprintShowSummaryTable: false,
  footprintShowCandle: true,
  footprintBuyColor: '#089981',
  footprintSellColor: '#f23645',
};

export interface FootprintRow {
  price: number;
  topY: number;
  bottomY: number;
  y: number;
  height: number;
  bid: number;
  ask: number;
  volume: number;
  delta: number;
  buyImbalance: boolean;
  sellImbalance: boolean;
}

export type FootprintIntrabar = {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  buyVolume?: number;
  sellVolume?: number;
};

type FootprintTrade = { id: number; timestamp: number; price: number; volume: number; buy: boolean };
type FootprintLiveTradeStore = {
  eligibleFrom: number;
  trades: FootprintTrade[];
  seenIds: Set<number>;
  incompleteCandles: Set<number>;
  gapStartTime: number | null;
};

type SideCell = { ask: number; bid: number };

const footprintIntrabarsByChart = new Map<string, FootprintIntrabar[]>();
const footprintLiveTradesByChart = new Map<string, FootprintLiveTradeStore>();
let footprintAutoSizeRevision = 0;

/** Canonical cache/lookup key shared between datafeed loaders and the renderer. */
export function buildVolumeFootprintChartKey(symbol: any, period: any): string {
  const rawTicker = typeof symbol === 'string'
    ? symbol
    : (symbol?.ticker || symbol?.name || '');
  const ticker = String(rawTicker).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const periodText = typeof period === 'string'
    ? period
    : (period?.text || `${period?.multiplier || ''}${period?.timespan || ''}`);
  return `${ticker}|${periodText || ''}`;
}

/** Supplies lower-timeframe candles for per-price footprint aggregation. */
export function setVolumeFootprintIntrabars(key: string, bars: FootprintIntrabar[]): void {
  const normalized = Array.isArray(bars)
    ? bars
      .filter(bar => [bar.timestamp, bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite))
      .sort((a, b) => a.timestamp - b.timestamp)
    : [];
  footprintIntrabarsByChart.set(key, normalized);
}

/** Merge incremental intrabar updates (e.g. live open candle sub-bars) into an existing series. */
export function mergeVolumeFootprintIntrabars(key: string, bars: FootprintIntrabar[]): void {
  if (!Array.isArray(bars) || !bars.length) return;
  const existing = footprintIntrabarsByChart.get(key) || [];
  const byTs = new Map<number, FootprintIntrabar>();
  for (const bar of existing) byTs.set(bar.timestamp, bar);
  for (const bar of bars) {
    if ([bar.timestamp, bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite)) {
      byTs.set(bar.timestamp, bar);
    }
  }
  const merged = [...byTs.values()].sort((a, b) => a.timestamp - b.timestamp);
  // Keep memory bounded while retaining deep loaded history.
  footprintIntrabarsByChart.set(key, merged.length > 60_000 ? merged.slice(-60_000) : merged);
}

/** Begin or resume exact trade capture for complete chart candles from `eligibleFrom`. */
export function startVolumeFootprintTradeCapture(key: string, eligibleFrom: number): void {
  const existing = footprintLiveTradesByChart.get(key);
  if (existing) {
    existing.eligibleFrom = Math.max(existing.eligibleFrom, eligibleFrom);
    if (existing.gapStartTime !== null) {
      existing.incompleteCandles.add(existing.gapStartTime);
      existing.gapStartTime = null;
    }
    return;
  }
  footprintLiveTradesByChart.set(key, {
    eligibleFrom,
    trades: [],
    seenIds: new Set(),
    incompleteCandles: new Set(),
    gapStartTime: null,
  });
}

/** Mark the active candle timestamp as incomplete if the live trade socket dropped mid-candle. */
export function markVolumeFootprintTradeGap(key: string, activeCandleTimestamp: number): void {
  const store = footprintLiveTradesByChart.get(key);
  if (store && Number.isFinite(activeCandleTimestamp)) {
    store.incompleteCandles.add(activeCandleTimestamp);
    store.gapStartTime = activeCandleTimestamp;
  }
}

/** Add one exchange aggregate trade, preserving its price and aggressor side. */
export function addVolumeFootprintTrade(key: string, trade: FootprintTrade): void {
  const store = footprintLiveTradesByChart.get(key);
  if (
    !store ||
    ![trade.id, trade.timestamp, trade.price, trade.volume].every(Number.isFinite) ||
    trade.volume <= 0 ||
    trade.price <= 0 ||
    trade.timestamp < store.eligibleFrom ||
    store.seenIds.has(trade.id)
  ) {
    return;
  }
  store.seenIds.add(trade.id);
  store.trades.push(trade);
  if (store.trades.length > 250_000) {
    const removed = store.trades.splice(0, 50_000);
    for (const oldTrade of removed) store.seenIds.delete(oldTrade.id);
  }
}

export function invalidateVolumeFootprintAutoRowSize(): void {
  footprintAutoSizeRevision++;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getFootprintSettings(chartStyles: Record<string, any>): FootprintSettings {
  return {
    type: (['buy_sell', 'delta', 'total', 'ladder'].includes(chartStyles.footprintType)
      ? chartStyles.footprintType
      : DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintType) as FootprintType,
    displayStyle: chartStyles.footprintDisplayStyle === 'cluster' || chartStyles.footprintDisplayStyle === 'profile'
      ? chartStyles.footprintDisplayStyle
      : DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintDisplayStyle,
    rowSizeMode: chartStyles.footprintRowSizeMode === 'manual' ? 'manual' : 'auto',
    atrLength: clamp(Number(chartStyles.footprintAtrLength) || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintAtrLength, 2, 100),
    ticksPerRow: clamp(Number(chartStyles.footprintTicksPerRow) || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintTicksPerRow, 1, 10000),
    showPoc: chartStyles.footprintShowPoc !== false,
    pocColor: chartStyles.footprintPocColor || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintPocColor,
    showVa: chartStyles.footprintShowVa !== false,
    vaPercent: clamp(Number(chartStyles.footprintVaPercent) || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintVaPercent, 10, 95),
    vaColor: chartStyles.footprintVaColor || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintVaColor,
    showImbalance: chartStyles.footprintShowImbalance !== false,
    imbalancePercent: clamp(Number(chartStyles.footprintImbalancePercent) || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintImbalancePercent, 100, 1000),
    buyImbalanceColor: chartStyles.footprintBuyImbalanceColor || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintBuyImbalanceColor,
    sellImbalanceColor: chartStyles.footprintSellImbalanceColor || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintSellImbalanceColor,
    showStackedImbalance: chartStyles.footprintShowStackedImbalance !== false,
    stackedCount: clamp(Number(chartStyles.footprintStackedCount) || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintStackedCount, 2, 10),
    showSummary: chartStyles.footprintShowSummary !== false,
    showSummaryTable: chartStyles.footprintShowSummaryTable === true,
    showCandle: chartStyles.footprintShowCandle !== false,
    buyColor: chartStyles.footprintBuyColor || chartStyles.candleUpColor || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintBuyColor,
    sellColor: chartStyles.footprintSellColor || chartStyles.candleDownColor || DEFAULT_FOOTPRINT_STYLE_CONFIG.footprintSellColor,
  };
}

export function colorWithAlpha(color: string, alpha: number): string {
  const safeAlpha = clamp(alpha, 0, 1);
  if (!color || typeof color !== 'string') return `rgba(128, 128, 128, ${safeAlpha})`;
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map(c => c + c).join('');
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].every(Number.isFinite)) {
        return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
      }
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${safeAlpha})`;
  }
  return trimmed;
}

function resolvePricePrecision(bars: any[], chart: any): number {
  const precision = Number(chart?.getSymbol?.()?.pricePrecision);
  if (Number.isFinite(precision) && precision >= 0 && precision <= 12) {
    return precision;
  }
  let maxDecimals = 0;
  let lastClose = 0;
  const sample = bars.slice(-30);
  for (const bar of sample) {
    lastClose = Number(bar?.close) || lastClose;
    for (const val of [bar?.open, bar?.high, bar?.low, bar?.close]) {
      if (!Number.isFinite(val)) continue;
      const str = String(val);
      const dotIdx = str.indexOf('.');
      if (dotIdx !== -1) {
        maxDecimals = Math.min(8, Math.max(maxDecimals, str.length - dotIdx - 1));
      }
    }
  }
  if (maxDecimals > 0) return maxDecimals;
  if (lastClose > 0 && lastClose < 0.01) return 6;
  if (lastClose > 0 && lastClose < 1) return 4;
  return 2;
}

function roundToPrecision(value: number, precision: number): number {
  const factor = Math.pow(10, Math.min(10, Math.max(0, precision)));
  return Math.round(value * factor) / factor;
}

/** Map a price onto an integer bucket index while guarding against IEEE-754 boundary underflow. */
function priceToLevel(price: number, step: number): number {
  return Math.floor((price / step) + 1e-9);
}

function addToLevel(levels: Map<number, SideCell>, level: number, askDelta: number, bidDelta: number): void {
  const cell = levels.get(level) || { ask: 0, bid: 0 };
  cell.ask += askDelta;
  cell.bid += bidDelta;
  levels.set(level, cell);
}

/**
 * Distribute known buy (ask) and sell (bid) volume of an OHLC bar or intrabar across the
 * touched price rows [lowLvl .. highLvl], weighted by range overlap, body dwell time, and
 * close proximity while conserving the exact buy and sell totals.
 */
function distributeOhlcVolumeToLevels(
  levels: Map<number, SideCell>,
  open: number,
  high: number,
  low: number,
  close: number,
  askTotal: number,
  bidTotal: number,
  rowSize: number,
): void {
  if (askTotal <= 0 && bidTotal <= 0) return;
  const lowLvl = priceToLevel(low, rowSize);
  const highLvl = Math.max(lowLvl, priceToLevel(high, rowSize));

  if (highLvl === lowLvl) {
    addToLevel(levels, lowLvl, askTotal, bidTotal);
    return;
  }

  const bodyLow = Math.min(open, close);
  const bodyHigh = Math.max(open, close);
  const barRange = Math.max(high - low, rowSize * 0.25);
  const count = highLvl - lowLvl + 1;
  const askWeights = new Array<number>(count);
  const bidWeights = new Array<number>(count);
  let sumAskW = 0;
  let sumBidW = 0;
  const typical = (open + high + low + close) / 4;

  for (let k = 0; k < count; k++) {
    const lvl = lowLvl + k;
    const bandLow = lvl * rowSize;
    const bandHigh = (lvl + 1) * rowSize;
    const bandMid = (bandLow + bandHigh) * 0.5;

    // Length of the candle's [low, high] and body [bodyLow, bodyHigh] inside this row.
    const rangeOverlap = Math.max(0, Math.min(high, bandHigh) - Math.max(low, bandLow)) / rowSize;
    const bodyOverlap = Math.max(0, Math.min(bodyHigh, bandHigh) - Math.max(bodyLow, bandLow)) / rowSize;
    // Slight minimum so extreme boundary rows still receive proportional wick activity.
    const wickBase = Math.max(0.08, rangeOverlap);
    const distNorm = Math.min(1, Math.abs(bandMid - typical) / (barRange * 0.5 + rowSize * 0.5));
    const closeProximity = Math.exp(-Math.pow((bandMid - close) / Math.max(barRange * 0.45, rowSize), 2) * 0.6);
    const baseWeight = (wickBase + 1.45 * bodyOverlap + 0.25 * closeProximity) * (1.15 - 0.35 * distNorm);

    const relPos = clamp((bandMid - low) / barRange, 0, 1);
    const askW = Math.max(1e-6, baseWeight * (0.85 + 0.3 * relPos));
    const bidW = Math.max(1e-6, baseWeight * (1.15 - 0.3 * relPos));

    askWeights[k] = askW;
    bidWeights[k] = bidW;
    sumAskW += askW;
    sumBidW += bidW;
  }

  for (let k = 0; k < count; k++) {
    const lvl = lowLvl + k;
    const ask = askTotal > 0 ? askTotal * (askWeights[k] / sumAskW) : 0;
    const bid = bidTotal > 0 ? bidTotal * (bidWeights[k] / sumBidW) : 0;
    addToLevel(levels, lvl, ask, bid);
  }
}

function resolvePeriodMs(period: any): number {
  const mult = Number(period?.multiplier || 1);
  switch (period?.timespan) {
    case 'second': return mult * 1_000;
    case 'minute': return mult * 60_000;
    case 'hour': return mult * 3_600_000;
    case 'day': return mult * 86_400_000;
    case 'week': return mult * 604_800_000;
    case 'month': return mult * 2_592_000_000;
    case 'year': return mult * 31_536_000_000;
    default: return 0;
  }
}

/** Resolve buy, sell, and delta totals for a bar using the same source hierarchy as the renderer. */
export function getVolumeFootprintBarSummary(
  symbol: any,
  period: any,
  bar: any,
  allBars?: any[],
): { buyVolume: number; sellVolume: number; delta: number; totalVolume: number } {
  const volume = Math.max(0, Number(bar?.volume) || 0);
  const open = Number(bar?.open);
  const high = Number(bar?.high);
  const low = Number(bar?.low);
  const close = Number(bar?.close);
  if (![open, high, low, close].every(Number.isFinite) || volume <= 0) {
    return { buyVolume: 0, sellVolume: 0, delta: 0, totalVolume: volume };
  }

  const reportedBuy = Number(bar?.buyVolume ?? bar?.takerBuyVolume ?? bar?.takerBuyBaseAssetVolume ?? bar?.askVolume);
  const reportedSell = Number(bar?.sellVolume ?? bar?.takerSellVolume ?? bar?.bidVolume);
  const hasReportedSides =
    Number.isFinite(reportedBuy) && reportedBuy >= 0 &&
    (Number.isFinite(reportedSell) ? reportedSell >= 0 : true) &&
    reportedBuy <= volume * 1.0001;

  if (hasReportedSides) {
    const buyVolume = clamp(reportedBuy, 0, volume);
    const sellVolume = Number.isFinite(reportedSell)
      ? clamp(reportedSell, 0, Math.max(0, volume - buyVolume))
      : Math.max(0, volume - buyVolume);
    const total = buyVolume + sellVolume;
    const adjustedBuy = total > 0 ? volume * (buyVolume / total) : buyVolume;
    const adjustedSell = Math.max(0, volume - adjustedBuy);
    return {
      buyVolume: adjustedBuy,
      sellVolume: adjustedSell,
      delta: adjustedBuy - adjustedSell,
      totalVolume: volume,
    };
  }

  // Fallback for feeds without reported taker sides: sum classified intrabars if available.
  const chartKey = buildVolumeFootprintChartKey(symbol, period);
  const periodMs = resolvePeriodMs(period);
  const intrabars = footprintIntrabarsByChart.get(chartKey);
  const barTs = Number(bar?.timestamp);
  if (intrabars?.length && Number.isFinite(barTs) && periodMs > 0) {
    let buySum = 0;
    let sellSum = 0;
    let prevClose: number | null = null;
    let prevSide = true;
    const endTs = barTs + periodMs;
    for (const ib of intrabars) {
      if (ib.timestamp >= endTs) break;
      if (ib.timestamp >= barTs) {
        let buySide: boolean;
        if (ib.close > ib.open) buySide = true;
        else if (ib.close < ib.open) buySide = false;
        else if (prevClose !== null && ib.close !== prevClose) buySide = ib.close > prevClose;
        else buySide = prevSide;
        prevSide = buySide;
        if (buySide) buySum += ib.volume;
        else sellSum += ib.volume;
      }
      prevClose = ib.close;
    }
    if (buySum + sellSum > 0) {
      const total = buySum + sellSum;
      const buyVolume = volume * (buySum / total);
      const sellVolume = Math.max(0, volume - buyVolume);
      return { buyVolume, sellVolume, delta: buyVolume - sellVolume, totalVolume: volume };
    }
  }

  const range = Math.max(high - low, 1e-12);
  const posRatio = high > low ? (close - low) / range : (close >= open ? 0.65 : 0.35);
  const bodyRatio = close > open ? 0.62 : close < open ? 0.38 : 0.5;
  const buyFraction = clamp(posRatio * 0.6 + bodyRatio * 0.4, 0.12, 0.88);
  const buyVolume = volume * buyFraction;
  const sellVolume = Math.max(0, volume - buyVolume);
  void allBars;
  return { buyVolume, sellVolume, delta: buyVolume - sellVolume, totalVolume: volume };
}

/**
 * Compute Value Area boundaries [vaTopIdx, vaBottomIdx] expanding outward from the POC
 * until the captured volume reaches or exceeds `vaPercent` of total volume.
 */
function computeValueAreaRange(
  rows: FootprintRow[],
  pocIndex: number,
  totalVolume: number,
  vaPercent: number,
): [number, number] {
  if (!rows.length || totalVolume <= 0) return [pocIndex, pocIndex];
  const target = totalVolume * (vaPercent / 100);
  let topIdx = pocIndex;
  let bottomIdx = pocIndex;
  let covered = rows[pocIndex].volume;

  while (covered < target && (topIdx > 0 || bottomIdx < rows.length - 1)) {
    const upIdx = topIdx > 0 ? topIdx - 1 : -1;
    const downIdx = bottomIdx < rows.length - 1 ? bottomIdx + 1 : -1;
    if (upIdx < 0 && downIdx < 0) break;

    const upVol = upIdx >= 0 ? rows[upIdx].volume : -1;
    const downVol = downIdx >= 0 ? rows[downIdx].volume : -1;
    // Equal volume tie-breaker: closer to POC, then higher price row.
    const chooseAbove = upIdx >= 0 && (
      downIdx < 0 ||
      upVol > downVol ||
      (upVol === downVol && (pocIndex - upIdx) <= (downIdx - pocIndex))
    );
    if (chooseAbove) {
      topIdx = upIdx;
      covered += upVol;
    } else {
      bottomIdx = downIdx;
      covered += downVol;
    }
  }
  return [topIdx, bottomIdx];
}

export function findStackedRuns(flags: boolean[], minRun: number): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  let start = -1;
  for (let i = 0; i <= flags.length; i++) {
    if (i < flags.length && flags[i]) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      if (i - start >= minRun) runs.push([start, i - 1]);
      start = -1;
    }
  }
  return runs;
}

/**
 * Flags diagonal Buy (Ask[P] vs Bid[P-1]) and Sell (Bid[P] vs Ask[P+1]) imbalances
 * across descending price rows using the given ratio threshold.
 */
export function markDiagonalImbalances(
  rows: FootprintRow[],
  maxRowVol: number,
  imbalanceRatio: number,
): void {
  const significantZeroMin = maxRowVol * 0.015;
  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const below = rows[rIdx + 1];
    const above = rows[rIdx - 1];
    row.buyImbalance = Boolean(
      below &&
      row.ask > below.bid &&
      row.ask >= imbalanceRatio * below.bid &&
      (below.bid > 0 || row.ask >= significantZeroMin),
    );
    row.sellImbalance = Boolean(
      above &&
      row.bid > above.ask &&
      row.bid >= imbalanceRatio * above.ask &&
      (above.ask > 0 || row.bid >= significantZeroMin),
    );
  }
}

function pickCleanCoalesceFactor(minFactor: number): number {
  const baseSteps = [1, 2, 4, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  for (const step of baseSteps) {
    if (step >= minFactor) return step;
  }
  return Math.ceil(minFactor / 500) * 500;
}

/** Binary search the last candle index whose timestamp <= targetTs. */
function findCandleIndexForTimestamp(bars: any[], targetTs: number): number {
  let lo = 0;
  let hi = bars.length - 1;
  let result = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (Number(bars[mid]?.timestamp) <= targetTs) {
      result = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result;
}

function computeWilderAtr(bars: any[], atrLength: number): number {
  const trueRanges: number[] = [];
  for (let index = 0; index < bars.length; index++) {
    const high = Number(bars[index]?.high);
    const low = Number(bars[index]?.low);
    const prevClose = index > 0 ? Number(bars[index - 1]?.close) : Number(bars[index]?.close);
    if ([high, low, prevClose].every(Number.isFinite)) {
      const tr = index === 0
        ? Math.max(0, high - low)
        : Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
      if (tr > 0) trueRanges.push(tr);
    }
  }
  if (!trueRanges.length) return 0;
  const seedCount = Math.min(atrLength, trueRanges.length);
  let atr = trueRanges.slice(0, seedCount).reduce((sum, v) => sum + v, 0) / seedCount;
  for (let i = seedCount; i < trueRanges.length; i++) {
    atr = ((atr * (atrLength - 1)) + trueRanges[i]) / atrLength;
  }
  return atr;
}

const autoRowSizeByChart = new Map<string, { key: string; value: number }>();
const intrabarsIndexByChart = new Map<string, {
  intrabarsRef: FootprintIntrabar[];
  dataLen: number;
  firstTs: number;
  lastTs: number;
  periodMs: number;
  byCandle: Map<number, FootprintIntrabar[]>;
}>();

export interface LadderSceneOptions {
  rowSizeMode: FootprintRowSizeMode;
  atrLength: number;
  ticksPerRow: number;
  buyColor: string;
  sellColor: string;
  maxCellWidth: number;
  cellWidthRatio: number;
}

export interface LadderBarLevelsData {
  barBuyTotal: number;
  barSellTotal: number;
  measuredVolume: number;
  rows: FootprintRow[];
  pocIndex: number;
  maxRowVol: number;
  maxSideVol: number;
  maxAbsDelta: number;
}

/**
 * Shared balanced Y-axis margin helper so Footprint and Order Flow candles sit centered
 * in the usable plot area without offscreen wicks pulling the scale downward.
 */
export function computeBalancedScaleMargins(
  bars: any[],
  topMarginFactor: number,
  bottomMarginFactor: number,
  topFieldKey: string,
  bottomFieldKey: string,
): Array<Record<string, number>> {
  const dataList = Array.isArray(bars) ? bars : [];
  if (topMarginFactor <= 0 && bottomMarginFactor <= 0) return dataList.map(() => ({}));
  return dataList.map((bar, index) => {
    const barLow = Number(bar?.low);
    const barHigh = Number(bar?.high);
    if (!Number.isFinite(barLow) || !Number.isFinite(barHigh)) return {};
    const from = Math.max(0, index - 6);
    const to = Math.min(dataList.length, index + 7);
    let tightLow = Number.POSITIVE_INFINITY;
    let tightHigh = Number.NEGATIVE_INFINITY;
    for (let i = from; i < to; i++) {
      const low = Number(dataList[i]?.low);
      const high = Number(dataList[i]?.high);
      if (Number.isFinite(low)) tightLow = Math.min(tightLow, low);
      if (Number.isFinite(high)) tightHigh = Math.max(tightHigh, high);
    }
    const localSpan = Math.max(
      Number.isFinite(tightHigh) && Number.isFinite(tightLow) ? (tightHigh - tightLow) : 0,
      barHigh - barLow,
      Math.abs(barLow) * 0.004,
      Number.EPSILON,
    );
    const out: Record<string, number> = {};
    if (topMarginFactor > 0) out[topFieldKey] = barHigh + localSpan * topMarginFactor;
    if (bottomMarginFactor > 0) out[bottomFieldKey] = barLow - localSpan * bottomMarginFactor;
    return out;
  });
}

/** Shared frame setup: resolves spacing, compact ATR/tick row sizing, intrabar/trade sources, and candle fallback. */
export function createBarVolumeLadderContext(params: any, opts: LadderSceneOptions) {
  const { ctx, chart, xAxis, yAxis, bounding } = params || {};
  const data = (typeof chart?.getDataList === 'function' ? chart.getDataList() : null) as any[] | null;
  if (!ctx || !xAxis || !yAxis || !bounding || !Array.isArray(data) || !data.length) return null;
  const width = Number(bounding.width) || 0;
  const height = Number(bounding.height) || 0;
  if (width <= 0 || height <= 0) return null;

  const xAt = (index: number) => Number(xAxis.convertToPixel(index));
  let spacing = 0;
  for (let i = data.length - 1; i > 0 && i >= data.length - 12; i--) {
    const delta = Math.abs(xAt(i) - xAt(i - 1));
    if (Number.isFinite(delta) && delta > 0) {
      spacing = delta;
      break;
    }
  }
  if (!spacing) spacing = 8;

  const cellWidth = Math.max(4, Math.min(opts.maxCellWidth, spacing * opts.cellWidthRatio));
  const halfWidth = cellWidth / 2;
  const chartStyles = typeof window !== 'undefined' ? ((window as any).__chart_styles__ || {}) : {};
  const isLightTheme = typeof document !== 'undefined' && (
    document.body.getAttribute('data-chrome-theme') === 'light' ||
    document.documentElement.getAttribute('data-chrome-theme') === 'light'
  );

  const precision = resolvePricePrecision(data, chart);
  const tickSize = Math.pow(10, -precision);
  const manualRowSize = roundToPrecision(Math.max(tickSize * opts.ticksPerRow, Number.EPSILON), precision + 2);
  const symbol = chart?.getSymbol?.();
  const period = chart?.getPeriod?.();
  const chartKey = buildVolumeFootprintChartKey(symbol, period);
  const chartCacheId = String(chart?.id || chartKey);
  const atrSampleBucket = data.length >= opts.atrLength ? 'full' : String(data.length);
  const autoKey = `${chartKey}|${opts.atrLength}|${tickSize}|${atrSampleBucket}|${footprintAutoSizeRevision}`;

  if (opts.rowSizeMode === 'auto' && autoRowSizeByChart.get(chartCacheId)?.key !== autoKey) {
    const atr = computeWilderAtr(data, opts.atrLength);
    const rawStep = Math.max(tickSize, atr * 0.12);
    const ticks = Math.max(1, Math.round(rawStep / tickSize));
    autoRowSizeByChart.set(chartCacheId, {
      key: autoKey,
      value: roundToPrecision(ticks * tickSize, precision + 2),
    });
  }
  const baseRowSize = opts.rowSizeMode === 'manual'
    ? manualRowSize
    : (autoRowSizeByChart.get(chartCacheId)?.value || manualRowSize);

  const visibleIndices: number[] = [];
  let midPriceSum = 0;
  let maxVisiblePriceSpan = baseRowSize;
  for (let i = 0; i < data.length; i++) {
    const x = xAt(i);
    if (!Number.isFinite(x) || x + halfWidth < 0 || x - halfWidth > width) continue;
    const h = Number(data[i]?.high);
    const l = Number(data[i]?.low);
    if (!Number.isFinite(h) || !Number.isFinite(l) || h < l) continue;
    visibleIndices.push(i);
    midPriceSum += (h + l) * 0.5;
    maxVisiblePriceSpan = Math.max(maxVisiblePriceSpan, h - l);
  }

  const refPrice = visibleIndices.length > 0 ? midPriceSum / visibleIndices.length : Number(data[data.length - 1]?.close || 1);
  const pxPerBaseStep = Math.abs(
    Number(yAxis.convertToPixel(refPrice + baseRowSize)) - Number(yAxis.convertToPixel(refPrice)),
  );
  let adjustedBaseRowSize = baseRowSize;
  if (opts.rowSizeMode === 'auto' && Number.isFinite(pxPerBaseStep) && pxPerBaseStep > 30) {
    for (const div of [2, 4, 5, 10, 20, 25, 40, 50, 100]) {
      const candidateTicks = Math.max(1, Math.round((baseRowSize / div) / tickSize));
      const candidate = roundToPrecision(candidateTicks * tickSize, precision + 2);
      const candidatePx = pxPerBaseStep * (candidate / baseRowSize);
      adjustedBaseRowSize = candidate;
      if (candidatePx <= 28 || candidate <= tickSize) break;
    }
  }
  const pxPerAdjStep = Number.isFinite(pxPerBaseStep) && baseRowSize > 0
    ? pxPerBaseStep * (adjustedBaseRowSize / baseRowSize)
    : 0;
  const minPixelFactor = pxPerAdjStep > 0 ? Math.ceil(11.5 / pxPerAdjStep) : 1;
  const adjRawRows = Math.max(1, Math.ceil(maxVisiblePriceSpan / Math.max(adjustedBaseRowSize, tickSize)) + 1);
  const maxRowCapFactor = Math.ceil(adjRawRows / 52);
  const coalesceFactor = pickCleanCoalesceFactor(Math.max(1, minPixelFactor, maxRowCapFactor));
  const rowSize = roundToPrecision(adjustedBaseRowSize * coalesceFactor, precision + 2);
  const pxPerFinalStep = pxPerAdjStep * coalesceFactor;

  const drawCandle = (
    x: number,
    open: number,
    high: number,
    low: number,
    close: number,
    alpha = 1,
    customWidth?: number,
    centerX?: number,
  ) => {
    const highY = Number(yAxis.convertToPixel(high));
    const lowY = Number(yAxis.convertToPixel(low));
    const openY = Number(yAxis.convertToPixel(open));
    const closeY = Number(yAxis.convertToPixel(close));
    if (![highY, lowY, openY, closeY].every(Number.isFinite)) return;
    const up = close >= open;
    const baseColor = up
      ? (chartStyles.candleUpColor || opts.buyColor)
      : (chartStyles.candleDownColor || opts.sellColor);
    const color = alpha < 1 ? colorWithAlpha(baseColor, alpha) : baseColor;
    const drawX = centerX ?? x;
    const bodyWidth = customWidth ?? Math.max(2.5, Math.min(9, spacing * 0.2));
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, Math.min(2.4, Math.max(spacing * 0.018, bodyWidth * 0.14)));
    ctx.beginPath();
    ctx.moveTo(drawX, highY);
    ctx.lineTo(drawX, lowY);
    ctx.stroke();
    const bodyTop = Math.min(openY, closeY);
    const bodyHeight = Math.max(1, Math.abs(closeY - openY));
    ctx.fillStyle = color;
    ctx.fillRect(drawX - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight);
    ctx.restore();
  };

  const renderNormalCandlesFallback = () => {
    const normalCandleWidth = Math.max(1, Math.min(24, spacing * 0.68));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    for (const i of visibleIndices) {
      const bar = data[i];
      const o = Number(bar.open), h = Number(bar.high), l = Number(bar.low), c = Number(bar.close);
      const x = xAt(i);
      if ([o, h, l, c].every(Number.isFinite) && Number.isFinite(x)) {
        drawCandle(x, o, h, l, c, 1, normalCandleWidth);
      }
    }
    ctx.restore();
  };

  const initVolumeSources = () => {
    const chartPeriodMs = resolvePeriodMs(period);
    const footprintIntrabars = footprintIntrabarsByChart.get(chartKey) || [];
    const dataFirstTs = Number(data[0]?.timestamp);
    const dataLastTs = Number(data[data.length - 1]?.timestamp);
    let intrabarsByCandle: Map<number, FootprintIntrabar[]>;
    const cachedIndex = intrabarsIndexByChart.get(chartCacheId);
    if (
      cachedIndex &&
      cachedIndex.intrabarsRef === footprintIntrabars &&
      cachedIndex.dataLen === data.length &&
      cachedIndex.firstTs === dataFirstTs &&
      cachedIndex.lastTs === dataLastTs &&
      cachedIndex.periodMs === chartPeriodMs
    ) {
      intrabarsByCandle = cachedIndex.byCandle;
    } else {
      intrabarsByCandle = new Map<number, FootprintIntrabar[]>();
      if (chartPeriodMs > 0 && footprintIntrabars.length) {
        let previousClose: number | null = null;
        let previousSide = true;
        for (const intrabar of footprintIntrabars) {
          let buySide: boolean;
          if (intrabar.close > intrabar.open) buySide = true;
          else if (intrabar.close < intrabar.open) buySide = false;
          else if (previousClose !== null && intrabar.close !== previousClose) buySide = intrabar.close > previousClose;
          else buySide = previousSide;
          (intrabar as any).__classifiedBuySide = buySide;
          previousClose = intrabar.close;
          previousSide = buySide;

          const candleIndex = findCandleIndexForTimestamp(data, intrabar.timestamp);
          if (candleIndex < 0) continue;
          const candleStart = Number(data[candleIndex].timestamp);
          const nextCandleStart = candleIndex + 1 < data.length
            ? Number(data[candleIndex + 1].timestamp)
            : candleStart + chartPeriodMs;
          if (intrabar.timestamp >= nextCandleStart) continue;

          const list = intrabarsByCandle.get(candleStart) || [];
          list.push(intrabar);
          intrabarsByCandle.set(candleStart, list);
        }
      }
      intrabarsIndexByChart.set(chartCacheId, {
        intrabarsRef: footprintIntrabars,
        dataLen: data.length,
        firstTs: dataFirstTs,
        lastTs: dataLastTs,
        periodMs: chartPeriodMs,
        byCandle: intrabarsByCandle,
      });
    }

    const liveTradeStore = footprintLiveTradesByChart.get(chartKey);
    const liveTradeRowsByCandle = new Map<number, { levels: Map<number, SideCell>; totalVol: number; incomplete: boolean }>();

    if (liveTradeStore?.trades.length && chartPeriodMs > 0) {
      for (const trade of liveTradeStore.trades) {
        const candleIndex = findCandleIndexForTimestamp(data, trade.timestamp);
        if (candleIndex < 0) continue;
        const candleStart = Number(data[candleIndex].timestamp);
        const nextCandleStart = candleIndex + 1 < data.length
          ? Number(data[candleIndex + 1].timestamp)
          : candleStart + chartPeriodMs;
        if (trade.timestamp >= nextCandleStart) continue;

        const rowLevel = priceToLevel(trade.price, rowSize);
        let entry = liveTradeRowsByCandle.get(candleStart);
        if (!entry) {
          entry = {
            levels: new Map<number, SideCell>(),
            totalVol: 0,
            incomplete: liveTradeStore.incompleteCandles.has(candleStart),
          };
          liveTradeRowsByCandle.set(candleStart, entry);
        }
        addToLevel(entry.levels, rowLevel, trade.buy ? trade.volume : 0, trade.buy ? 0 : trade.volume);
        entry.totalVol += trade.volume;
      }
    }

    const resolveBarVolumeTotals = (
      barIdx: number,
      levels: Map<number, SideCell> | null,
    ): { buyVol: number; sellVol: number } => {
      const b = data[barIdx];
      const bOpen = Number(b?.open);
      const bHigh = Number(b?.high);
      const bLow = Number(b?.low);
      const bClose = Number(b?.close);
      const bVolume = Math.max(0, Number(b?.volume) || 0);
      if (![bOpen, bHigh, bLow, bClose].every(Number.isFinite) || bHigh < bLow || bVolume <= 0) {
        return { buyVol: 0, sellVol: 0 };
      }

      let bBuyTotal = 0;
      let bSellTotal = 0;
      const candleTimestamp = Number(b.timestamp);
      const lowerBars = intrabarsByCandle.get(candleTimestamp) || [];
      const liveTradeEntry = liveTradeRowsByCandle.get(candleTimestamp);
      const isLastBar = barIdx === data.length - 1;
      const hasReliableLiveTrades = Boolean(
        liveTradeEntry &&
        liveTradeEntry.levels.size > 0 &&
        !liveTradeEntry.incomplete &&
        (bVolume <= 0 || liveTradeEntry.totalVol >= bVolume * 0.85 || !lowerBars.length),
      );

      const barSummary = getVolumeFootprintBarSummary(symbol, period, b, data);

      if (hasReliableLiveTrades && liveTradeEntry) {
        for (const [level, tradeRow] of liveTradeEntry.levels) {
          if (levels) addToLevel(levels, level, tradeRow.ask, tradeRow.bid);
          bBuyTotal += tradeRow.ask;
          bSellTotal += tradeRow.bid;
        }
        // If live kline volume is slightly ahead of streamed ticks on the forming candle,
        // attribute the tiny unstreamed tail at `close` so totals always reconcile cleanly.
        if (isLastBar && bVolume > bBuyTotal + bSellTotal) {
          const diff = bVolume - (bBuyTotal + bSellTotal);
          const missingBuy = Math.max(0, Math.min(diff, barSummary.buyVolume - bBuyTotal));
          const missingSell = Math.max(0, diff - missingBuy);
          if (levels) {
            addToLevel(levels, priceToLevel(bClose, rowSize), missingBuy, missingSell);
          }
          bBuyTotal += missingBuy;
          bSellTotal += missingSell;
        }
      } else if (lowerBars.length) {
        for (const lowerBar of lowerBars) {
          if (lowerBar.volume <= 0) continue;
          const hasExchangeSides = Number.isFinite(lowerBar.buyVolume) && lowerBar.buyVolume! >= 0;
          let ibAsk: number;
          let ibBid: number;
          if (hasExchangeSides) {
            ibAsk = clamp(lowerBar.buyVolume!, 0, lowerBar.volume);
            ibBid = Number.isFinite(lowerBar.sellVolume)
              ? clamp(lowerBar.sellVolume!, 0, Math.max(0, lowerBar.volume - ibAsk))
              : Math.max(0, lowerBar.volume - ibAsk);
          } else {
            const buySide = (lowerBar as any).__classifiedBuySide === true;
            ibAsk = buySide ? lowerBar.volume : 0;
            ibBid = buySide ? 0 : lowerBar.volume;
          }
          if (levels) {
            distributeOhlcVolumeToLevels(
              levels,
              lowerBar.open,
              lowerBar.high,
              lowerBar.low,
              lowerBar.close,
              ibAsk,
              ibBid,
              rowSize,
            );
          }
          bBuyTotal += ibAsk;
          bSellTotal += ibBid;
        }
        // Reconcile the live open bar when REST intrabars slightly trail real-time WS volume.
        const measuredSoFar = bBuyTotal + bSellTotal;
        if (isLastBar && bVolume > measuredSoFar * 1.002 && measuredSoFar >= 0) {
          const tailTotal = bVolume - measuredSoFar;
          const tailBuy = clamp(barSummary.buyVolume - bBuyTotal, 0, tailTotal);
          const tailSell = Math.max(0, tailTotal - tailBuy);
          if (levels) {
            distributeOhlcVolumeToLevels(
              levels,
              bOpen,
              Math.max(bOpen, bClose),
              Math.min(bOpen, bClose),
              bClose,
              tailBuy,
              tailSell,
              rowSize,
            );
          }
          bBuyTotal += tailBuy;
          bSellTotal += tailSell;
        }
      } else {
        bBuyTotal = barSummary.buyVolume;
        bSellTotal = barSummary.sellVolume;
        if (levels) {
          distributeOhlcVolumeToLevels(levels, bOpen, bHigh, bLow, bClose, bBuyTotal, bSellTotal, rowSize);
        }
      }

      return { buyVol: bBuyTotal, sellVol: bSellTotal };
    };

    const buildBarRows = (barIdx: number): LadderBarLevelsData | null => {
      const bar = data[barIdx];
      const high = Number(bar?.high);
      const low = Number(bar?.low);
      const close = Number(bar?.close);
      const levels = new Map<number, SideCell>();
      const { buyVol: barBuyTotal, sellVol: barSellTotal } = resolveBarVolumeTotals(barIdx, levels);
      const measuredVolume = barBuyTotal + barSellTotal;

      let firstLevel = priceToLevel(low, rowSize);
      let lastLevel = Math.max(firstLevel, priceToLevel(high, rowSize));
      // Include any trade/intrabar level that landed slightly across a boundary due to price ticks.
      for (const lvl of levels.keys()) {
        if (lvl < firstLevel) firstLevel = lvl;
        if (lvl > lastLevel) lastLevel = lvl;
      }
      // Trim an empty overhang row when `high` touches an exact row boundary with zero activity above.
      if (lastLevel > firstLevel && Math.abs(high - lastLevel * rowSize) <= rowSize * 1e-6) {
        const topCell = levels.get(lastLevel);
        if (!topCell || (topCell.ask + topCell.bid) <= 0) {
          lastLevel -= 1;
        }
      }

      // Build rows strictly from highest price (top) to lowest price (bottom).
      const rows: FootprintRow[] = [];
      for (let level = lastLevel; level >= firstLevel; level--) {
        const cell = levels.get(level);
        const ask = cell?.ask ?? 0;
        const bid = cell?.bid ?? 0;
        const topPrice = (level + 1) * rowSize;
        const bottomPrice = level * rowSize;
        const pxTop = Number(yAxis.convertToPixel(topPrice));
        const pxBottom = Number(yAxis.convertToPixel(bottomPrice));
        if (!Number.isFinite(pxTop) || !Number.isFinite(pxBottom)) continue;
        const cellTop = Math.min(pxTop, pxBottom);
        const cellBottom = Math.max(pxTop, pxBottom);
        const rowHeight = Math.max(2, cellBottom - cellTop);
        rows.push({
          price: (bottomPrice + topPrice) * 0.5,
          topY: cellTop,
          bottomY: cellBottom,
          y: (cellTop + cellBottom) * 0.5,
          height: rowHeight,
          bid,
          ask,
          volume: bid + ask,
          delta: ask - bid,
          buyImbalance: false,
          sellImbalance: false,
        });
      }
      if (!rows.length) return null;

      const closeRowIdx = clamp(lastLevel - priceToLevel(close, rowSize), 0, rows.length - 1);
      let pocIndex = closeRowIdx;
      let maxRowVol = -1;
      let maxSideVol = 0;
      let maxAbsDelta = 0;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        if (
          row.volume > maxRowVol ||
          (row.volume === maxRowVol && Math.abs(rIdx - closeRowIdx) < Math.abs(pocIndex - closeRowIdx))
        ) {
          maxRowVol = row.volume;
          pocIndex = rIdx;
        }
        if (row.bid > maxSideVol) maxSideVol = row.bid;
        if (row.ask > maxSideVol) maxSideVol = row.ask;
        const absD = Math.abs(row.delta);
        if (absD > maxAbsDelta) maxAbsDelta = absD;
      }
      maxRowVol = Math.max(maxRowVol, 1e-9);
      maxSideVol = Math.max(maxSideVol, 1e-9);
      maxAbsDelta = Math.max(maxAbsDelta, 1e-9);

      return {
        barBuyTotal,
        barSellTotal,
        measuredVolume,
        rows,
        pocIndex,
        maxRowVol,
        maxSideVol,
        maxAbsDelta,
      };
    };

    return { resolveBarVolumeTotals, buildBarRows };
  };

  return {
    ctx,
    chart,
    xAxis,
    yAxis,
    data,
    width,
    height,
    isLightTheme,
    chartStyles,
    spacing,
    cellWidth,
    halfWidth,
    visibleIndices,
    xAt,
    rowSize,
    pxPerFinalStep,
    precision,
    drawCandle,
    renderNormalCandlesFallback,
    initVolumeSources,
  };
}

/**
 * Volume Footprint chart rendering aligned with TradingView's Volume Footprint specification:
 * supports Buy & Sell, Delta, Total, and Ladder modes; Profile & Cluster fills;
 * Auto (0.12 * ATR) and Manual (ticks per row) globally-aligned row sizing;
 * POC, Value Area (VAH/VAL), diagonal & stacked imbalances, per-bar summary, and docked Summary Table Info.
 */
export function registerVolumeFootprint(): void {
  registerIndicator({
    name: 'FOOTPRINT_OVERLAY',
    shortName: 'Volume Footprint',
    calcParams: [],
    shouldUpdate: () => ({ calc: true, draw: true }),
    // Transparent scale-only bounds center candles while reserving space for footers / summary table.
    figures: [
      {
        key: '__footprintScaleLow',
        title: '',
        type: 'line',
        noRange: true,
        styles: () => ({ color: 'rgba(0, 0, 0, 0)', size: 0 }),
      },
      {
        key: '__footprintScaleHigh',
        title: '',
        type: 'line',
        noRange: true,
        styles: () => ({ color: 'rgba(0, 0, 0, 0)', size: 0 }),
      },
    ],
    calc: (bars: any[]) => {
      const chartStyles = typeof window !== 'undefined' ? ((window as any).__chart_styles__ || {}) : {};
      const settings = getFootprintSettings(chartStyles);
      const topMarginFactor = 0.22;
      const bottomMarginFactor = settings.showSummary && settings.showSummaryTable
        ? 0.30
        : settings.showSummary
          ? 0.26
          : settings.showSummaryTable
            ? 0.28
            : 0.22;
      return computeBalancedScaleMargins(
        bars,
        topMarginFactor,
        bottomMarginFactor,
        '__footprintScaleHigh',
        '__footprintScaleLow',
      );
    },
    draw: (params: any) => {
      const chartStyles = typeof window !== 'undefined' ? ((window as any).__chart_styles__ || {}) : {};
      const settings = getFootprintSettings(chartStyles);
      const scene = createBarVolumeLadderContext(params, {
        rowSizeMode: settings.rowSizeMode,
        atrLength: settings.atrLength,
        ticksPerRow: settings.ticksPerRow,
        buyColor: settings.buyColor,
        sellColor: settings.sellColor,
        maxCellWidth: 260,
        cellWidthRatio: 0.85,
      });
      if (!scene) return true;

      const {
        ctx,
        yAxis,
        data,
        width,
        height,
        isLightTheme,
        spacing,
        cellWidth,
        halfWidth,
        visibleIndices,
        xAt,
        pxPerFinalStep,
        drawCandle,
        renderNormalCandlesFallback,
        initVolumeSources,
      } = scene;

      const isTwoColumnMode = settings.type === 'buy_sell' || settings.type === 'ladder';
      const estFontSize = Math.max(7.5, Math.min(16, spacing * 0.11));
      const candleWidth = spacing > 88
        ? clamp(Math.max(estFontSize * 1.15, spacing * 0.14), 8, Math.min(cellWidth * 0.24, 24))
        : Math.min(cellWidth * 0.28, Math.max(3, Math.min(9, spacing * 0.14)));
      const candleGap = candleWidth * 0.25;
      const hasCenterCandle = settings.showCandle && isTwoColumnMode && spacing >= 14;
      const sideWidth = hasCenterCandle
        ? Math.max(1, (cellWidth - candleWidth - 2 * candleGap) / 2)
        : Math.max(1, (cellWidth - 1) / 2);
      const canFitTwoColumns = spacing >= 48 && sideWidth >= 18;
      const canFitOneColumn = spacing >= 34;
      const canFitFootprintValues =
        (isTwoColumnMode ? canFitTwoColumns : canFitOneColumn) &&
        (!Number.isFinite(pxPerFinalStep) || pxPerFinalStep <= 0 || pxPerFinalStep >= 10.5);

      if (!canFitFootprintValues) {
        renderNormalCandlesFallback();
        return true;
      }

      const { resolveBarVolumeTotals, buildBarRows } = initVolumeSources();

      const showSummaryTable = settings.showSummaryTable && spacing >= 28 && height >= 240;
      const tableRowHeight = 15;
      const summaryRowCount = 5;
      const tableHeight = showSummaryTable ? tableRowHeight * summaryRowCount + 2 : 0;
      const chartAreaHeight = Math.max(40, height - tableHeight);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, chartAreaHeight);
      ctx.clip();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const summaryColumns: Array<{
        x: number;
        totalVol: number;
        buyVol: number;
        sellVol: number;
        delta: number;
        cumDelta: number;
      }> = [];

      const imbalanceRatio = settings.imbalancePercent / 100;

      let runningCumDelta = 0;
      let cumCursorIdx = 0;

      for (const i of visibleIndices) {
        const bar = data[i];
        const open = Number(bar.open);
        const high = Number(bar.high);
        const low = Number(bar.low);
        const close = Number(bar.close);
        const volume = Math.max(0, Number(bar.volume) || 0);
        if (![open, high, low, close].every(Number.isFinite) || high < low) continue;

        if (showSummaryTable) {
          for (; cumCursorIdx < i; cumCursorIdx++) {
            const prevTotals = resolveBarVolumeTotals(cumCursorIdx, null);
            runningCumDelta += prevTotals.buyVol - prevTotals.sellVol;
          }
        }

        const x = xAt(i);
        const highY = Number(yAxis.convertToPixel(high));
        const lowY = Number(yAxis.convertToPixel(low));
        if (!Number.isFinite(highY) || !Number.isFinite(lowY)) continue;

        if (volume <= 0) {
          if (showSummaryTable) cumCursorIdx = i + 1;
          if (settings.showCandle) drawCandle(x, open, high, low, close);
          continue;
        }

        const profileLeft = x - halfWidth;
        const profileCenter = x;
        const bidLeft = profileLeft;
        const askLeft = x + halfWidth - sideWidth;
        const bidCenter = bidLeft + sideWidth / 2;
        const askCenter = askLeft + sideWidth / 2;

        const barData = buildBarRows(i);
        if (!barData) {
          if (showSummaryTable) cumCursorIdx = i + 1;
          continue;
        }
        const {
          barBuyTotal,
          barSellTotal,
          measuredVolume,
          rows,
          pocIndex,
          maxRowVol,
          maxSideVol,
          maxAbsDelta,
        } = barData;

        const [vaTopIdx, vaBottomIdx] = settings.showVa
          ? computeValueAreaRange(rows, pocIndex, measuredVolume, settings.vaPercent)
          : [-1, -1];

        // Diagonal imbalances (rows ordered highest price -> lowest price):
        // Buy imbalance compares Ask[P] against Bid[P - 1] (below = rIdx + 1).
        // Sell imbalance compares Bid[P] against Ask[P + 1] (above = rIdx - 1).
        if (settings.showImbalance && isTwoColumnMode) {
          markDiagonalImbalances(rows, maxRowVol, imbalanceRatio);
        }

        // Stacked imbalance zones confined to their own Ask / Bid column boundaries.
        if (settings.showImbalance && settings.showStackedImbalance && isTwoColumnMode) {
          const buyRuns = findStackedRuns(rows.map(r => r.buyImbalance), settings.stackedCount);
          for (const [startIdx, endIdx] of buyRuns) {
            const zoneTop = Math.min(rows[startIdx].topY, rows[endIdx].topY);
            const zoneBottom = Math.max(rows[startIdx].bottomY, rows[endIdx].bottomY);
            const zoneHeight = Math.max(2, zoneBottom - zoneTop);
            ctx.fillStyle = colorWithAlpha(settings.buyImbalanceColor, 0.16);
            ctx.fillRect(askLeft, zoneTop, sideWidth, zoneHeight);
            ctx.strokeStyle = colorWithAlpha(settings.buyImbalanceColor, 0.78);
            ctx.lineWidth = 1;
            ctx.strokeRect(askLeft + 0.5, zoneTop + 0.5, Math.max(1, sideWidth - 1), Math.max(1, zoneHeight - 1));
          }

          const sellRuns = findStackedRuns(rows.map(r => r.sellImbalance), settings.stackedCount);
          for (const [startIdx, endIdx] of sellRuns) {
            const zoneTop = Math.min(rows[startIdx].topY, rows[endIdx].topY);
            const zoneBottom = Math.max(rows[startIdx].bottomY, rows[endIdx].bottomY);
            const zoneHeight = Math.max(2, zoneBottom - zoneTop);
            ctx.fillStyle = colorWithAlpha(settings.sellImbalanceColor, 0.16);
            ctx.fillRect(bidLeft, zoneTop, sideWidth, zoneHeight);
            ctx.strokeStyle = colorWithAlpha(settings.sellImbalanceColor, 0.78);
            ctx.lineWidth = 1;
            ctx.strokeRect(bidLeft + 0.5, zoneTop + 0.5, Math.max(1, sideWidth - 1), Math.max(1, zoneHeight - 1));
          }
        }

        // In single-column modes (delta / total), keep center candle behind text or slim at left
        // so numbers remain crisp and readable.
        if (settings.showCandle && !isTwoColumnMode) {
          drawCandle(x, open, high, low, close, 0.22, Math.max(2, Math.min(4, cellWidth * 0.15)), profileLeft + 2);
        }

        const bullish = close >= open;

        for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
          const row = rows[rowIndex];
          if (!Number.isFinite(row.y) || row.bottomY < -row.height || row.topY > chartAreaHeight + row.height) continue;
          const cellY = row.topY;
          const cellH = row.height;
          const inVa = !settings.showVa || (rowIndex >= vaTopIdx && rowIndex <= vaBottomIdx);
          const vaFactor = inVa ? 1 : 0.45;
          const cellBgAlpha = (0.08 + 0.12 * (row.volume / maxRowVol)) * vaFactor;
          const barAlpha = (0.28 + 0.44 * (row.volume / maxRowVol)) * vaFactor;
          const canDrawRowText = cellH >= 8.5;

          if (isTwoColumnMode) {
            const bidDominant = row.bid > row.ask;
            const askDominant = row.ask >= row.bid;
            const showBidFill = settings.type === 'buy_sell' || bidDominant;
            const showAskFill = settings.type === 'buy_sell' || askDominant;

            if (settings.displayStyle === 'profile') {
              if (showBidFill && row.bid > 0) {
                ctx.fillStyle = colorWithAlpha(settings.sellColor, cellBgAlpha * 0.75);
                ctx.fillRect(bidLeft, cellY, sideWidth, cellH);
                const bidBarW = Math.max(1, sideWidth * (row.bid / maxSideVol));
                ctx.fillStyle = colorWithAlpha(settings.sellColor, barAlpha);
                ctx.fillRect(bidLeft + sideWidth - bidBarW, cellY + 0.5, bidBarW, Math.max(1, cellH - 1));
              }
              if (showAskFill && row.ask > 0) {
                ctx.fillStyle = colorWithAlpha(settings.buyColor, cellBgAlpha * 0.75);
                ctx.fillRect(askLeft, cellY, sideWidth, cellH);
                const askBarW = Math.max(1, sideWidth * (row.ask / maxSideVol));
                ctx.fillStyle = colorWithAlpha(settings.buyColor, barAlpha);
                ctx.fillRect(askLeft, cellY + 0.5, askBarW, Math.max(1, cellH - 1));
              }
            } else {
              if (showBidFill && row.bid > 0) {
                const bidAlpha = (0.14 + 0.48 * (row.bid / maxSideVol)) * vaFactor;
                ctx.fillStyle = colorWithAlpha(settings.sellColor, bidAlpha);
                ctx.fillRect(bidLeft, cellY, sideWidth, cellH);
              }
              if (showAskFill && row.ask > 0) {
                const askAlpha = (0.14 + 0.48 * (row.ask / maxSideVol)) * vaFactor;
                ctx.fillStyle = colorWithAlpha(settings.buyColor, askAlpha);
                ctx.fillRect(askLeft, cellY, sideWidth, cellH);
              }
            }

            if (row.buyImbalance) {
              ctx.fillStyle = settings.buyImbalanceColor;
              ctx.fillRect(askLeft + sideWidth - 2, cellY, 2, cellH);
            }
            if (row.sellImbalance) {
              ctx.fillStyle = settings.sellImbalanceColor;
              ctx.fillRect(bidLeft, cellY, 2, cellH);
            }

            if (canFitTwoColumns && canDrawRowText) {
              const fontSize = Math.max(7.5, Math.min(16, Math.floor(Math.min(sideWidth * 0.42, cellH * 0.68))));
              const maxColTextWidth = Math.max(1, sideWidth - 3);
              ctx.font = `400 ${fontSize}px Arial`;
              ctx.fillStyle = row.sellImbalance
                ? settings.sellImbalanceColor
                : (settings.type === 'ladder' && !bidDominant)
                  ? (isLightTheme ? 'rgba(19, 23, 34, 0.35)' : 'rgba(209, 212, 220, 0.35)')
                  : (isLightTheme ? '#b71c1c' : '#ff8a93');
              ctx.fillText(formatVolume(row.bid), bidCenter, row.y, maxColTextWidth);

              ctx.fillStyle = row.buyImbalance
                ? settings.buyImbalanceColor
                : (settings.type === 'ladder' && !askDominant)
                  ? (isLightTheme ? 'rgba(19, 23, 34, 0.35)' : 'rgba(209, 212, 220, 0.35)')
                  : (isLightTheme ? '#00695c' : '#4ef2c2');
              ctx.fillText(formatVolume(row.ask), askCenter, row.y, maxColTextWidth);
            }
          } else if (settings.type === 'delta') {
            const pos = row.delta >= 0;
            const baseColor = pos ? settings.buyColor : settings.sellColor;
            const intensity = Math.abs(row.delta) / maxAbsDelta;
            if (settings.displayStyle === 'profile') {
              ctx.fillStyle = colorWithAlpha(baseColor, (0.08 + 0.08 * intensity) * vaFactor);
              ctx.fillRect(profileLeft, cellY, cellWidth, cellH);
              const dWidth = Math.max(1.5, halfWidth * intensity);
              ctx.fillStyle = colorWithAlpha(baseColor, (0.3 + 0.45 * intensity) * vaFactor);
              ctx.fillRect(pos ? profileCenter : profileCenter - dWidth, cellY + 0.5, dWidth, Math.max(1, cellH - 1));
            } else {
              ctx.fillStyle = colorWithAlpha(baseColor, (0.14 + 0.5 * intensity) * vaFactor);
              ctx.fillRect(profileLeft, cellY, cellWidth, cellH);
            }
            if (canFitOneColumn && canDrawRowText) {
              const fontSize = Math.max(7.5, Math.min(16, Math.floor(Math.min(cellWidth * 0.34, cellH * 0.68))));
              ctx.font = `400 ${fontSize}px Arial`;
              ctx.fillStyle = pos
                ? (isLightTheme ? '#00695c' : '#4ef2c2')
                : (isLightTheme ? '#b71c1c' : '#ff8a93');
              ctx.fillText(formatSignedVolume(row.delta), profileCenter, row.y, cellWidth - 4);
            }
          } else {
            const intensity = row.volume / maxRowVol;
            const baseColor = bullish ? settings.buyColor : settings.sellColor;
            if (settings.displayStyle === 'profile') {
              ctx.fillStyle = colorWithAlpha(baseColor, 0.09 * vaFactor);
              ctx.fillRect(profileLeft, cellY, cellWidth, cellH);
              const tWidth = Math.max(1.5, cellWidth * intensity);
              ctx.fillStyle = colorWithAlpha(baseColor, (0.26 + 0.46 * intensity) * vaFactor);
              ctx.fillRect(profileLeft, cellY + 0.5, tWidth, Math.max(1, cellH - 1));
            } else {
              ctx.fillStyle = colorWithAlpha(baseColor, (0.14 + 0.5 * intensity) * vaFactor);
              ctx.fillRect(profileLeft, cellY, cellWidth, cellH);
            }
            if (canFitOneColumn && canDrawRowText) {
              const fontSize = Math.max(7.5, Math.min(16, Math.floor(Math.min(cellWidth * 0.34, cellH * 0.68))));
              ctx.font = `400 ${fontSize}px Arial`;
              ctx.fillStyle = isLightTheme ? '#131722' : '#e6e8f0';
              ctx.fillText(formatVolume(row.volume), profileCenter, row.y, cellWidth - 4);
            }
          }

          // Fine horizontal separator keeps rows crisp on adjacent ticks.
          ctx.strokeStyle = isLightTheme ? 'rgba(19, 23, 34, 0.14)' : 'rgba(220, 226, 236, 0.14)';
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(profileLeft, row.bottomY);
          ctx.lineTo(profileLeft + cellWidth, row.bottomY);
          ctx.stroke();

          if (settings.showPoc && rowIndex === pocIndex) {
            ctx.fillStyle = colorWithAlpha(settings.pocColor, 0.12);
            ctx.fillRect(profileLeft, cellY, cellWidth, cellH);
            ctx.strokeStyle = settings.pocColor;
            ctx.lineWidth = 1.25;
            ctx.strokeRect(profileLeft + 0.5, cellY + 0.5, cellWidth - 1, Math.max(1, cellH - 1));
          }
        }

        // Subtle center divider when center candle is off in 2-column modes.
        if (isTwoColumnMode && !hasCenterCandle && rows.length > 0) {
          const ladderTop = Math.min(...rows.map(r => r.topY));
          const ladderBottom = Math.max(...rows.map(r => r.bottomY));
          ctx.strokeStyle = isLightTheme ? 'rgba(19, 23, 34, 0.16)' : 'rgba(220, 226, 236, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(profileCenter, ladderTop);
          ctx.lineTo(profileCenter, ladderBottom);
          ctx.stroke();
        }

        // Draw Value Area High / Low boundaries across the ladder.
        if (settings.showVa && vaTopIdx >= 0 && vaBottomIdx >= vaTopIdx) {
          const vaTopY = Math.min(rows[vaTopIdx].topY, rows[vaBottomIdx].topY);
          const vaBottomY = Math.max(rows[vaTopIdx].bottomY, rows[vaBottomIdx].bottomY);
          if (Number.isFinite(vaTopY) && Number.isFinite(vaBottomY)) {
            ctx.strokeStyle = colorWithAlpha(settings.vaColor, 0.92);
            ctx.lineWidth = 1.5;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(profileLeft, vaTopY + 3);
            ctx.lineTo(profileLeft, vaTopY);
            ctx.lineTo(profileLeft + cellWidth, vaTopY);
            ctx.lineTo(profileLeft + cellWidth, vaTopY + 3);
            ctx.moveTo(profileLeft, vaBottomY - 3);
            ctx.lineTo(profileLeft, vaBottomY);
            ctx.lineTo(profileLeft + cellWidth, vaBottomY);
            ctx.lineTo(profileLeft + cellWidth, vaBottomY - 3);
            ctx.stroke();
            if (spacing >= 90) {
              ctx.font = '400 9px Arial';
              ctx.textAlign = 'right';
              ctx.fillStyle = settings.vaColor;
              ctx.fillText('VAH', profileLeft - 4, vaTopY, 28);
              ctx.fillText('VAL', profileLeft - 4, vaBottomY, 28);
              ctx.textAlign = 'center';
            }
          }
        }

        const barDelta = barBuyTotal - barSellTotal;
        if (showSummaryTable) {
          runningCumDelta += barDelta;
          cumCursorIdx = i + 1;
        }
        summaryColumns.push({
          x: profileCenter,
          totalVol: measuredVolume,
          buyVol: barBuyTotal,
          sellVol: barSellTotal,
          delta: barDelta,
          cumDelta: runningCumDelta,
        });

        if (settings.showCandle && isTwoColumnMode) {
          drawCandle(x, open, high, low, close, 1, hasCenterCandle ? candleWidth : undefined);
        }

        // Per-bar footer (BID/ASK totals + Delta & Total summary).
        if (settings.showSummary && spacing >= 24) {
          const totalCellWidth = cellWidth / 2;
          const showHeaders = totalCellWidth >= 24;
          const sideTotalsHeight = showHeaders ? 21 : 15;
          const ladderBottomY = rows.reduce((bottom, row) => Math.max(bottom, row.bottomY), Number.NEGATIVE_INFINITY);
          const totalRowY = ladderBottomY + 3;

          if (totalRowY + sideTotalsHeight <= chartAreaHeight) {
            ctx.fillStyle = isLightTheme ? 'rgba(242, 54, 69, 0.12)' : 'rgba(242, 54, 69, 0.18)';
            ctx.fillRect(profileLeft, totalRowY, totalCellWidth, sideTotalsHeight);
            ctx.fillStyle = isLightTheme ? 'rgba(8, 153, 129, 0.12)' : 'rgba(8, 153, 129, 0.18)';
            ctx.fillRect(profileCenter, totalRowY, totalCellWidth, sideTotalsHeight);
            ctx.strokeStyle = isLightTheme ? 'rgba(120,130,150,0.45)' : 'rgba(160,170,190,0.45)';
            ctx.lineWidth = 1;
            ctx.strokeRect(profileLeft + 0.5, totalRowY + 0.5, totalCellWidth - 1, sideTotalsHeight - 1);
            ctx.strokeRect(profileCenter + 0.5, totalRowY + 0.5, totalCellWidth - 1, sideTotalsHeight - 1);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const sideNumFont = Math.max(7.5, Math.min(12, spacing * 0.14));
            if (showHeaders) {
              ctx.font = '400 7px Arial';
              ctx.fillStyle = isLightTheme ? '#b71c1c' : '#ff8a93';
              ctx.fillText('BID', profileLeft + totalCellWidth / 2, totalRowY + 5.5, totalCellWidth - 2);
              ctx.font = `400 ${sideNumFont}px Arial`;
              ctx.fillText(formatVolume(barSellTotal), profileLeft + totalCellWidth / 2, totalRowY + 15, totalCellWidth - 2);
              ctx.font = '400 7px Arial';
              ctx.fillStyle = isLightTheme ? '#00695c' : '#4ef2c2';
              ctx.fillText('ASK', profileCenter + totalCellWidth / 2, totalRowY + 5.5, totalCellWidth - 2);
              ctx.font = `400 ${sideNumFont}px Arial`;
              ctx.fillText(formatVolume(barBuyTotal), profileCenter + totalCellWidth / 2, totalRowY + 15, totalCellWidth - 2);
            } else {
              ctx.font = `400 ${sideNumFont}px Arial`;
              ctx.fillStyle = isLightTheme ? '#b71c1c' : '#ff8a93';
              ctx.fillText(formatVolume(barSellTotal), profileLeft + totalCellWidth / 2, totalRowY + sideTotalsHeight / 2, totalCellWidth - 2);
              ctx.fillStyle = isLightTheme ? '#00695c' : '#4ef2c2';
              ctx.fillText(formatVolume(barBuyTotal), profileCenter + totalCellWidth / 2, totalRowY + sideTotalsHeight / 2, totalCellWidth - 2);
            }
          }

          const boxY = totalRowY + sideTotalsHeight + 2;
          const boxHeight = 27;
          if (boxY + boxHeight <= chartAreaHeight) {
            ctx.fillStyle = isLightTheme ? 'rgba(255,255,255,0.94)' : 'rgba(19,23,34,0.92)';
            ctx.fillRect(profileLeft, boxY, cellWidth, boxHeight);
            ctx.strokeStyle = isLightTheme ? 'rgba(120,130,150,0.22)' : 'rgba(160,170,190,0.22)';
            ctx.lineWidth = 1;
            ctx.strokeRect(profileLeft + 0.5, boxY + 0.5, cellWidth - 1, boxHeight - 1);

            const deltaText = cellWidth >= 68
              ? `Delta: ${formatSignedVolume(barDelta)}`
              : cellWidth >= 46
                ? `Δ ${formatSignedVolume(barDelta)}`
                : formatSignedVolume(barDelta);
            const totalText = cellWidth >= 68
              ? `Total: ${formatVolume(measuredVolume)}`
              : cellWidth >= 46
                ? `Vol ${formatVolume(measuredVolume)}`
                : formatVolume(measuredVolume);
            const infoFont = Math.max(7.5, Math.min(11, spacing * 0.13));
            ctx.font = `400 ${infoFont}px Arial`;
            ctx.fillStyle = barDelta >= 0 ? (isLightTheme ? '#00796b' : '#00c896') : (isLightTheme ? '#d32f2f' : '#ff5252');
            ctx.fillText(deltaText, profileCenter, boxY + 8, cellWidth - 4);
            ctx.fillStyle = isLightTheme ? '#222630' : '#e6e8f0';
            ctx.fillText(totalText, profileCenter, boxY + 20, cellWidth - 4);
          }
        }
      }

      ctx.restore();

      // Render TradingView-style Summary Info Table docked at bottom of pane.
      if (showSummaryTable && summaryColumns.length > 0) {
        const labelColWidth = 64;
        const tableY = height - tableHeight;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, tableY, width, tableHeight);
        ctx.clip();

        ctx.fillStyle = isLightTheme ? 'rgba(248, 249, 253, 0.96)' : 'rgba(19, 23, 34, 0.94)';
        ctx.fillRect(0, tableY, width, tableHeight);

        const borderColor = isLightTheme ? '#e0e3eb' : '#2a2e39';
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, tableY + 0.5);
        ctx.lineTo(width, tableY + 0.5);
        for (let r = 1; r < summaryRowCount; r++) {
          const lineY = tableY + 2 + r * tableRowHeight + 0.5;
          ctx.moveTo(0, lineY);
          ctx.lineTo(width, lineY);
        }
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.rect(labelColWidth, tableY, Math.max(0, width - labelColWidth), tableHeight);
        ctx.clip();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const valFontSize = Math.max(8, Math.min(10, Math.floor(spacing * 0.18)));
        ctx.font = `500 ${valFontSize}px Arial`;
        const rowCenterY = (row: number) => tableY + 2 + tableRowHeight * (row + 0.5);
        const signedValueColor = (val: number) => (
          val >= 0
            ? (isLightTheme ? '#00695c' : '#00e676')
            : (isLightTheme ? '#c62828' : '#ff5252')
        );

        for (const col of summaryColumns) {
          if (col.x + halfWidth < labelColWidth || col.x - halfWidth > width) continue;

          ctx.fillStyle = colorWithAlpha(col.delta >= 0 ? settings.buyColor : settings.sellColor, 0.14);
          ctx.fillRect(col.x - halfWidth, tableY + 2 + tableRowHeight * 3, cellWidth, tableRowHeight);

          ctx.fillStyle = colorWithAlpha(col.cumDelta >= 0 ? settings.buyColor : settings.sellColor, 0.18);
          ctx.fillRect(col.x - halfWidth, tableY + 2 + tableRowHeight * 4, cellWidth, tableRowHeight);

          ctx.fillStyle = isLightTheme ? '#131722' : '#d1d4dc';
          ctx.fillText(formatVolume(col.totalVol), col.x, rowCenterY(0), cellWidth - 2);

          ctx.fillStyle = isLightTheme ? '#00695c' : '#26d9a8';
          ctx.fillText(formatVolume(col.buyVol), col.x, rowCenterY(1), cellWidth - 2);

          ctx.fillStyle = isLightTheme ? '#c62828' : '#ff7b86';
          ctx.fillText(formatVolume(col.sellVol), col.x, rowCenterY(2), cellWidth - 2);

          ctx.fillStyle = signedValueColor(col.delta);
          ctx.fillText(formatSignedVolume(col.delta), col.x, rowCenterY(3), cellWidth - 2);

          ctx.fillStyle = signedValueColor(col.cumDelta);
          ctx.fillText(formatSignedVolume(col.cumDelta), col.x, rowCenterY(4), cellWidth - 2);
        }
        ctx.restore();

        ctx.fillStyle = isLightTheme ? '#f0f3fa' : '#181c27';
        ctx.fillRect(0, tableY + 1, labelColWidth, tableHeight - 1);
        ctx.strokeStyle = borderColor;
        ctx.beginPath();
        ctx.moveTo(labelColWidth + 0.5, tableY);
        ctx.lineTo(labelColWidth + 0.5, height);
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '400 10px Arial';
        const labels = ['Vol', 'Buy', 'Sell', 'Delta', 'Cum Delta'];
        labels.forEach((label, idx) => {
          ctx.fillStyle = isLightTheme ? '#5d606b' : '#868993';
          ctx.fillText(label, 8, tableY + 2 + (idx + 0.5) * tableRowHeight);
        });

        ctx.restore();
      }

      return true;
    },
  } as any);
}

export function formatVolume(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0+$/, '')}m`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1).replace(/\.0+$/, '')}k`;
  const decimals = abs < 10 ? 2 : abs < 100 ? 1 : 0;
  const fixed = abs.toFixed(decimals);
  return `${sign}${decimals > 0 ? fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '') : fixed}`;
}

export function formatSignedVolume(value: number): string {
  if (value === 0) return '0';
  return `${value > 0 ? '+' : ''}${formatVolume(value)}`;
}
