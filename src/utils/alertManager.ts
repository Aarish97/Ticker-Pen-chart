/**
 * Price, Drawing & Indicator Alert Manager:
 * - LocalStorage persistence & pub/sub state
 * - 12 built-in Web Audio sounds + custom audio upload (MP3/WAV/OGG) with 1–120s ring duration & silence controls
 * - Dynamic drawing geometry tracking, indicator figure crossovers, % move, volume spike, and bar-close evaluation
 * - Webhook POST dispatch, mute/snooze window, bulk controls, and CSV/JSON trigger log export
 */

export type AlertCondition =
  | 'crossing'
  | 'crossing_up'
  | 'crossing_down'
  | 'entering'
  | 'exiting'
  | 'outside_channel'
  | 'greater_than'
  | 'less_than'
  | 'moving_up_pct'
  | 'moving_down_pct'
  | 'volume_spike';

export type AlertFrequency = 'once' | 'once_per_bar' | 'once_per_bar_close' | 'every_time';
export type AlertStatus = 'active' | 'paused' | 'triggered';

export type AlertSoundType =
  | 'chime'
  | 'bell'
  | 'ping'
  | 'alert_tone'
  | 'alarm_clock'
  | 'handbell'
  | 'chirp'
  | 'marimba'
  | 'laser'
  | 'siren'
  | 'zen_gong'
  | 'fanfare'
  | 'custom';

export interface AlertDrawingPoint {
  timestamp?: number;
  dataIndex?: number;
  value?: number;
}

export type AlertDrawingKind =
  | 'horizontal'
  | 'line'
  | 'ray'
  | 'extended-line'
  | 'channel'
  | 'zone'
  | 'vwap'
  | 'point';

export interface AlertDrawingRef {
  overlayId: string;
  overlayName: string;
  label: string;
  kind: AlertDrawingKind;
  points: AlertDrawingPoint[];
  extendData?: Record<string, any>;
}

export interface AlertIndicatorRef {
  indicatorId?: string;
  indicatorName: string;
  paneId: string;
  label: string;
  figureKey: string;
  figureTitle: string;
  compareTo: 'value' | 'price' | 'figure';
  secondaryFigureKey?: string;
  secondaryFigureTitle?: string;
}

export interface ChartIndicatorOption {
  id?: string;
  name: string;
  paneId: string;
  label: string;
  calcParams?: any[];
  figures: Array<{ key: string; title: string; type: string }>;
}

export interface CustomAlertSoundData {
  name: string;
  dataUrl: string;
  updatedAt: number;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  name: string;
  message: string;
  condition: AlertCondition;
  price: number;
  paramValue?: number;
  lookbackBars?: number;
  interval?: string;
  frequency: AlertFrequency;
  status: AlertStatus;
  expirationTs: number | null;
  notifyToast: boolean;
  notifySound: boolean;
  soundType: AlertSoundType;
  soundDurationSec?: number;
  notifyBrowser: boolean;
  notifyWebhook?: boolean;
  webhookUrl?: string;
  showOnChart: boolean;
  color: string;
  createdAt: number;
  triggeredAt?: number;
  lastTriggeredBarTs?: number;
  triggerCount: number;
  drawingRef?: AlertDrawingRef;
  deleteWithDrawing?: boolean;
  indicatorRef?: AlertIndicatorRef;
}

export interface AlertTriggerLog {
  id: string;
  alertId: string;
  symbol: string;
  name: string;
  message: string;
  condition: AlertCondition;
  targetPrice: number;
  triggeredPrice: number;
  triggeredAt: number;
  color: string;
  drawingLabel?: string;
  indicatorLabel?: string;
  webhookStatus?: 'sent' | 'failed';
  muted?: boolean;
}

export interface AlertTriggerNotification extends AlertTriggerLog {
  soundType: AlertSoundType;
  soundDurationSec: number;
  notifySound: boolean;
  notifyToast: boolean;
}

export interface CreateAlertInput {
  symbol: string;
  price: number;
  paramValue?: number;
  lookbackBars?: number;
  interval?: string;
  condition?: AlertCondition;
  frequency?: AlertFrequency;
  expirationTs?: number | null;
  name?: string;
  message?: string;
  notifyToast?: boolean;
  notifySound?: boolean;
  soundType?: AlertSoundType;
  soundDurationSec?: number;
  notifyBrowser?: boolean;
  notifyWebhook?: boolean;
  webhookUrl?: string;
  showOnChart?: boolean;
  color?: string;
  drawingRef?: AlertDrawingRef;
  deleteWithDrawing?: boolean;
  indicatorRef?: AlertIndicatorRef;
}

export interface AlertCandleContext {
  timestamp?: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
}

export interface EvaluateAlertsContext {
  candle?: AlertCandleContext;
  interval?: string;
  source?: 'live' | 'replay';
}

export const ALERT_CONDITION_OPTIONS: Array<{
  value: AlertCondition;
  label: string;
  shortLabel: string;
}> = [
  { value: 'crossing', label: 'Crossing', shortLabel: 'Cross' },
  { value: 'crossing_up', label: 'Crossing Up', shortLabel: 'Cross Up' },
  { value: 'crossing_down', label: 'Crossing Down', shortLabel: 'Cross Down' },
  { value: 'entering', label: 'Entering', shortLabel: 'Enter' },
  { value: 'exiting', label: 'Exiting', shortLabel: 'Exit' },
  { value: 'outside_channel', label: 'Outside Channel', shortLabel: 'Outside' },
  { value: 'greater_than', label: 'Greater Than', shortLabel: '>' },
  { value: 'less_than', label: 'Less Than', shortLabel: '<' },
  { value: 'moving_up_pct', label: 'Moving Up %', shortLabel: '+%' },
  { value: 'moving_down_pct', label: 'Moving Down %', shortLabel: '-%' },
  { value: 'volume_spike', label: 'Volume Spike', shortLabel: 'Vol×' },
];

export const ALERT_FREQUENCY_OPTIONS: Array<{
  value: AlertFrequency;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  { value: 'once', label: 'Only Once', shortLabel: 'Once', description: 'Triggers once then stops' },
  { value: 'once_per_bar', label: 'Once Per Bar', shortLabel: '1/Bar', description: 'At most once per candle' },
  { value: 'once_per_bar_close', label: 'Once Per Bar Close', shortLabel: 'Bar Close', description: 'Evaluates on candle close' },
  { value: 'every_time', label: 'Every Time', shortLabel: 'Every', description: 'Fires every match' },
];

export const ALERT_SOUND_OPTIONS: Array<{ value: Exclude<AlertSoundType, 'custom'>; label: string }> = [
  { value: 'chime', label: 'Crystal Chime' },
  { value: 'alert_tone', label: 'Crisp Alert' },
  { value: 'bell', label: 'Classic Bell' },
  { value: 'handbell', label: 'Desk Handbell' },
  { value: 'alarm_clock', label: 'Alarm Clock' },
  { value: 'ping', label: 'Sonar Ping' },
  { value: 'chirp', label: 'Rising Chirp' },
  { value: 'marimba', label: 'Warm Marimba' },
  { value: 'laser', label: 'Cyber Pulse' },
  { value: 'siren', label: 'Urgent Siren' },
  { value: 'zen_gong', label: 'Temple Gong' },
  { value: 'fanfare', label: 'Breakout Fanfare' },
];

export const ALERT_SOUND_DURATION_PRESETS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Once' },
  { value: 5, label: '5s' },
  { value: 10, label: '10s' },
  { value: 30, label: '30s' },
  { value: 60, label: '60s' },
];

export const ALERT_COLORS = ['#f59e0b', '#2962ff', '#089981', '#f23645', '#a855f7', '#06b6d4'];

const STORAGE_KEY_ALERTS = '__trading_chart_alerts_v1__';
const STORAGE_KEY_LOGS = '__trading_chart_alert_logs_v1__';
const STORAGE_KEY_CUSTOM_SOUND = '__trading_chart_custom_alert_sound_v1__';
const STORAGE_KEY_MUTE_UNTIL = '__trading_chart_alert_mute_until_v1__';
const MAX_LOGS = 300;
const RETRIGGER_COOLDOWN_MS = 5000;
const MAX_CUSTOM_SOUND_BYTES = 1_500_000;

let alertsCache: PriceAlert[] | null = null;
let logsCache: AlertTriggerLog[] | null = null;
let customSoundCache: CustomAlertSoundData | null | undefined = undefined;
let muteUntilCache: number | null | undefined = undefined;

const alertListeners = new Set<(alerts: PriceAlert[]) => void>();
const logListeners = new Set<(logs: AlertTriggerLog[]) => void>();
const triggerListeners = new Set<(event: AlertTriggerNotification) => void>();
const audioStateListeners = new Set<(ringing: boolean) => void>();
const customSoundListeners = new Set<(sound: CustomAlertSoundData | null) => void>();
const muteListeners = new Set<(muteUntil: number | null) => void>();

// Tracks cooldown & last bar state across ticks
const thresholdArmedMap = new Map<string, number>();
const lastSeenBarBySymbol = new Map<string, { timestamp: number; close: number; candle: AlertCandleContext }>();
const prevClosedPriceBySymbol = new Map<string, number>();

function readStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        return JSON.parse(raw) as T;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function writeStorage<T>(key: string, value: T): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage write errors
  }
}

function normalizeSymbol(sym: string): string {
  return String(sym || '').trim().toUpperCase();
}

export function getConditionLabel(condition: AlertCondition): string {
  return ALERT_CONDITION_OPTIONS.find((opt) => opt.value === condition)?.label ?? 'Crossing';
}

export function getFrequencyShortLabel(freq: AlertFrequency): string {
  return ALERT_FREQUENCY_OPTIONS.find((opt) => opt.value === freq)?.shortLabel ?? 'Once';
}

export function getConditionOptionsForDrawingKind(
  kind?: AlertDrawingKind,
  opts?: { isIndicator?: boolean }
) {
  if (opts?.isIndicator) {
    return ALERT_CONDITION_OPTIONS.filter(
      (opt) =>
        opt.value !== 'entering' &&
        opt.value !== 'exiting' &&
        opt.value !== 'outside_channel' &&
        opt.value !== 'volume_spike'
    );
  }
  if (kind === 'zone' || kind === 'channel') {
    return ALERT_CONDITION_OPTIONS;
  }
  return ALERT_CONDITION_OPTIONS.filter(
    (opt) => opt.value !== 'entering' && opt.value !== 'exiting' && opt.value !== 'outside_channel'
  );
}

export function isPercentageCondition(condition: AlertCondition): boolean {
  return condition === 'moving_up_pct' || condition === 'moving_down_pct';
}

export function isVolumeSpikeCondition(condition: AlertCondition): boolean {
  return condition === 'volume_spike';
}

export function isZoneCondition(condition: AlertCondition): boolean {
  return condition === 'entering' || condition === 'exiting' || condition === 'outside_channel';
}

export function classifyDrawingAlertKind(overlayName: string): AlertDrawingKind {
  const lower = String(overlayName || '').toLowerCase();
  if (
    lower === 'horizontal-line' ||
    lower === 'horizontalline' ||
    lower === 'horizontalstraightline' ||
    lower === 'horizontal-ray' ||
    lower === 'horizontalray' ||
    lower === 'horizontalrayline' ||
    lower === 'cross-line' ||
    lower === 'crossline' ||
    lower === 'fixed-range-volume-profile' ||
    lower === 'fixedrangevolumeprofile' ||
    lower === 'anchored-volume-profile' ||
    lower === 'anchoredvolumeprofile'
  ) {
    return 'horizontal';
  }
  if (lower === 'anchored-vwap' || lower === 'anchoredvwap') {
    return 'vwap';
  }
  if (lower === 'ray' || lower === 'rayline') {
    return 'ray';
  }
  if (lower === 'extended-line' || lower === 'extendedline') {
    return 'extended-line';
  }
  if (
    lower === 'trend-line' ||
    lower === 'trendline' ||
    lower === 'straightline' ||
    lower === 'arrow' ||
    lower === 'info-line' ||
    lower === 'infoline' ||
    lower === 'trend-angle' ||
    lower === 'trendangle'
  ) {
    return 'line';
  }
  if (
    lower === 'parallel-channel' ||
    lower === 'parallelchannel' ||
    lower === 'parallelstraightline' ||
    lower === 'pricechannelline' ||
    lower === 'disjoint-channel' ||
    lower === 'disjointchannel' ||
    lower === 'flat-top-bottom' ||
    lower === 'flattopbottom' ||
    lower === 'regression-trend' ||
    lower === 'regressiontrend'
  ) {
    return 'channel';
  }
  if (
    lower === 'rectangle' ||
    lower === 'rect' ||
    lower === 'rotated-rectangle' ||
    lower === 'rotatedrectangle' ||
    lower === 'circle' ||
    lower === 'ellipse' ||
    lower === 'triangle' ||
    lower === 'arc' ||
    lower === 'polyline' ||
    lower === 'path' ||
    lower === 'curve' ||
    lower === 'double-curve' ||
    lower === 'doublecurve' ||
    lower === 'price-range' ||
    lower === 'pricerange' ||
    lower === 'date-price-range' ||
    lower === 'datepricerange' ||
    lower === 'forecast' ||
    lower === 'sector' ||
    lower === 'projection' ||
    lower === 'gann-box' ||
    lower === 'gannbox' ||
    lower === 'box' ||
    lower === 'gann-fan' ||
    lower === 'gannfan' ||
    lower === 'fan' ||
    lower === 'gann-square' ||
    lower === 'gannsquare' ||
    lower === 'square' ||
    lower === 'long-position' ||
    lower === 'longposition' ||
    lower === 'short-position' ||
    lower === 'shortposition' ||
    lower.includes('fib') ||
    lower.includes('pitchfork') ||
    lower.includes('pitchfan') ||
    lower.includes('pattern') ||
    lower.includes('elliott') ||
    lower.includes('head-and-shoulders') ||
    lower.includes('headandshoulders')
  ) {
    return 'zone';
  }
  return 'point';
}

export function formatDrawingAlertTitle(overlayName: string): string {
  const lower = String(overlayName || '').toLowerCase();
  const known: Record<string, string> = {
    'trend-line': 'Trend Line',
    trendline: 'Trend Line',
    straightline: 'Trend Line',
    ray: 'Ray',
    rayline: 'Ray',
    'extended-line': 'Extended Line',
    extendedline: 'Extended Line',
    'horizontal-line': 'Horizontal Line',
    horizontalline: 'Horizontal Line',
    horizontalstraightline: 'Horizontal Line',
    'horizontal-ray': 'Horizontal Ray',
    horizontalray: 'Horizontal Ray',
    horizontalrayline: 'Horizontal Ray',
    'vertical-line': 'Vertical Line',
    verticalline: 'Vertical Line',
    verticalstraightline: 'Vertical Line',
    'cross-line': 'Cross Line',
    crossline: 'Cross Line',
    'info-line': 'Info Line',
    infoline: 'Info Line',
    'trend-angle': 'Trend Angle',
    trendangle: 'Trend Angle',
    'parallel-channel': 'Parallel Channel',
    parallelchannel: 'Parallel Channel',
    pricechannelline: 'Parallel Channel',
    'disjoint-channel': 'Disjoint Channel',
    disjointchannel: 'Disjoint Channel',
    'flat-top-bottom': 'Flat Top/Bottom',
    flattopbottom: 'Flat Top/Bottom',
    'regression-trend': 'Regression Trend',
    regressiontrend: 'Regression Trend',
    'anchored-vwap': 'Anchored VWAP',
    anchoredvwap: 'Anchored VWAP',
    'fixed-range-volume-profile': 'FRVP',
    fixedrangevolumeprofile: 'FRVP',
    'anchored-volume-profile': 'Anchored Volume Profile',
    anchoredvolumeprofile: 'Anchored Volume Profile',
    'bars-pattern': 'Bars Pattern',
    barspattern: 'Bars Pattern',
    'ghost-feed': 'Ghost Feed',
    ghostfeed: 'Ghost Feed',
    'long-position': 'Long Position',
    longposition: 'Long Position',
    'short-position': 'Short Position',
    shortposition: 'Short Position',
    sector: 'Sector',
    projection: 'Sector',
  };
  if (known[lower]) return known[lower];
  return String(overlayName || 'Drawing')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function getActiveChartContext(): { chart: any; dataList: any[]; symbol: string } {
  try {
    const chart = typeof window !== 'undefined' ? (window as any).__active_chart_instance__ : null;
    const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() || [] : [];
    const symbol = normalizeSymbol(chart?.getSymbol?.()?.ticker || '');
    return { chart, dataList, symbol };
  } catch {
    return { chart: null, dataList: [], symbol: '' };
  }
}

export function listChartIndicatorsForAlert(): ChartIndicatorOption[] {
  const { chart } = getActiveChartContext();
  if (!chart || typeof chart.getIndicators !== 'function') return [];
  try {
    const raw = chart.getIndicators() || [];
    const seen = new Set<string>();
    const options: ChartIndicatorOption[] = [];
    for (const ind of raw) {
      if (!ind || ind.name === 'FOOTPRINT_OVERLAY' || ind.name === 'ORDERFLOW_OVERLAY') continue;
      const figs = Array.isArray(ind.figures)
        ? ind.figures
            .filter((f: any) => f && typeof f.key === 'string' && !f.key.startsWith('__footprintScale') && !f.key.startsWith('__orderflowScale'))
            .map((f: any) => ({
              key: f.key,
              title: String(f.title || f.key).replace(/[:：\s]+$/, '') || f.key,
              type: String(f.type || 'line'),
            }))
        : [];
      if (figs.length === 0) continue;
      const key = ind.id || `${ind.paneId}::${ind.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const paramsText = Array.isArray(ind.calcParams) && ind.calcParams.length > 0
        ? `(${ind.calcParams.filter((v: any) => typeof v !== 'object').join(',')})`
        : '';
      options.push({
        id: ind.id,
        name: ind.name,
        paneId: ind.paneId || 'candle_pane',
        label: `${ind.shortName || ind.name}${paramsText === '()' ? '' : paramsText}`,
        calcParams: Array.isArray(ind.calcParams) ? [...ind.calcParams] : undefined,
        figures: figs,
      });
    }
    return options;
  } catch {
    return [];
  }
}

export function isDrawingMissingOnChart(alert: PriceAlert): boolean {
  if (!alert.drawingRef) return false;
  const { chart, symbol } = getActiveChartContext();
  if (!chart || typeof chart.getOverlays !== 'function') return false;
  if (symbol && alert.symbol !== symbol) return false;
  try {
    const ovs = chart.getOverlays() || [];
    return !ovs.some((o: any) => o?.id === alert.drawingRef!.overlayId);
  } catch {
    return false;
  }
}

function resolvePointBarIndex(pt: AlertDrawingPoint, dataList: any[], fallbackIdx: number): number {
  if (typeof pt?.dataIndex === 'number' && Number.isFinite(pt.dataIndex)) {
    return pt.dataIndex;
  }
  if (typeof pt?.timestamp === 'number' && Array.isArray(dataList) && dataList.length > 0) {
    const foundIdx = dataList.findIndex((d) => Number(d?.timestamp) === Number(pt.timestamp));
    if (foundIdx !== -1) return foundIdx;
  }
  return fallbackIdx;
}

function computeVwapLastPrice(
  startBar: number,
  dataList: any[],
  source: string = 'hlc3',
  fallbackPrice: number
): number {
  if (!Array.isArray(dataList) || dataList.length === 0) return fallbackPrice;
  const clampedStart = Math.max(0, Math.min(dataList.length - 1, Math.round(startBar)));
  let cumPV = 0;
  let cumV = 0;
  for (let i = clampedStart; i < dataList.length; i++) {
    const bar = dataList[i];
    if (!bar) continue;
    const o = Number(bar.open ?? bar.close ?? 0);
    const h = Number(bar.high ?? bar.close ?? 0);
    const l = Number(bar.low ?? bar.close ?? 0);
    const c = Number(bar.close ?? 0);
    const v = Math.max(0, Number(bar.volume ?? bar.vol ?? 1));
    let px = (h + l + c) / 3;
    if (source === 'open') px = o;
    else if (source === 'high') px = h;
    else if (source === 'low') px = l;
    else if (source === 'close') px = c;
    else if (source === 'hl2') px = (h + l) / 2;
    else if (source === 'ohlc4') px = (o + h + l + c) / 4;
    else if (source === 'hlcc4') px = (h + l + c + c) / 4;
    if (Number.isFinite(px) && Number.isFinite(v)) {
      cumPV += px * v;
      cumV += v;
    }
  }
  return cumV > 0 && Number.isFinite(cumPV / cumV) ? cumPV / cumV : fallbackPrice;
}

export interface ResolvedDrawingGeometry {
  mode: 'scalar' | 'zone';
  price: number;
  lowPrice?: number;
  highPrice?: number;
  inRange: boolean;
  summary: string;
}

export function resolveDrawingAlertGeometry(
  drawingRef: AlertDrawingRef,
  fallbackPrice?: number | null,
  targetBarIndex?: number
): ResolvedDrawingGeometry {
  const { chart, dataList } = getActiveChartContext();
  let liveOverlay: any = null;
  if (chart && typeof chart.getOverlays === 'function') {
    try {
      const ovs = chart.getOverlays() || [];
      liveOverlay = ovs.find((o: any) => o?.id === drawingRef.overlayId) || null;
    } catch {
      liveOverlay = null;
    }
  }

  const pts: AlertDrawingPoint[] =
    liveOverlay?.points && liveOverlay.points.length > 0 ? liveOverlay.points : drawingRef.points || [];
  const ext = liveOverlay?.extendData ? { ...(drawingRef.extendData || {}), ...liveOverlay.extendData } : drawingRef.extendData || {};
  const validValues = pts.map((p) => Number(p?.value)).filter((v) => Number.isFinite(v));
  const defaultScalar = validValues[0] ?? (typeof fallbackPrice === 'number' && Number.isFinite(fallbackPrice) ? fallbackPrice : 0);
  const currentBarIdx = targetBarIndex !== undefined ? targetBarIndex : dataList.length > 0 ? dataList.length - 1 : 0;

  if (drawingRef.kind === 'vwap' && pts.length >= 1) {
    const startIdx = resolvePointBarIndex(pts[0], dataList, currentBarIdx);
    const vwapPx = computeVwapLastPrice(startIdx, dataList, ext.source || 'hlc3', defaultScalar);
    return {
      mode: 'scalar',
      price: vwapPx,
      inRange: true,
      summary: `VWAP @ ${formatAlertPrice(vwapPx)}`,
    };
  }

  if (drawingRef.kind === 'horizontal') {
    const target = Number.isFinite(Number(pts[0]?.value)) ? Number(pts[0].value) : defaultScalar;
    return {
      mode: 'scalar',
      price: target,
      inRange: true,
      summary: `Level @ ${formatAlertPrice(target)}`,
    };
  }

  if ((drawingRef.kind === 'line' || drawingRef.kind === 'ray' || drawingRef.kind === 'extended-line') && pts.length >= 2) {
    const idx0 = resolvePointBarIndex(pts[0], dataList, currentBarIdx - 10);
    const idx1 = resolvePointBarIndex(pts[1], dataList, currentBarIdx);
    const val0 = Number(pts[0]?.value ?? defaultScalar);
    const val1 = Number(pts[1]?.value ?? val0);
    const dx = idx1 - idx0;

    let projected = val1;
    if (Math.abs(dx) > 1e-6) {
      const slope = (val1 - val0) / dx;
      projected = val0 + slope * (currentBarIdx - idx0);
    }

    let inRange = true;
    if (drawingRef.kind === 'ray') {
      inRange = dx >= 0 ? currentBarIdx >= idx0 - 0.5 : currentBarIdx <= idx0 + 0.5;
    } else if (drawingRef.kind === 'line') {
      const minX = Math.min(idx0, idx1) - 0.5;
      const maxX = Math.max(idx0, idx1) + 0.5;
      const leftOk = ext.extendLeft ? true : currentBarIdx >= minX;
      const rightOk = ext.extendRight ? true : currentBarIdx <= maxX;
      inRange = leftOk && rightOk;
      if (!inRange && !ext.extendRight && !ext.extendLeft) {
        projected = currentBarIdx > maxX ? (idx1 >= idx0 ? val1 : val0) : (idx0 <= idx1 ? val0 : val1);
        inRange = true;
      }
    }

    return {
      mode: 'scalar',
      price: projected,
      inRange,
      summary: `Dynamic Line @ ${formatAlertPrice(projected)}`,
    };
  }

  if (drawingRef.kind === 'channel' && pts.length >= 2) {
    const idx0 = resolvePointBarIndex(pts[0], dataList, currentBarIdx - 10);
    const idx1 = resolvePointBarIndex(pts[1], dataList, currentBarIdx);
    const val0 = Number(pts[0]?.value ?? defaultScalar);
    const val1 = Number(pts[1]?.value ?? val0);
    const dx = idx1 - idx0;
    const baseAtCur = Math.abs(dx) > 1e-6 ? val0 + ((val1 - val0) / dx) * (currentBarIdx - idx0) : val1;

    let bandA = baseAtCur;
    let bandB = baseAtCur;
    if (pts.length >= 3 && Number.isFinite(Number(pts[2]?.value))) {
      const p2Val = Number(pts[2].value);
      const p2Idx = resolvePointBarIndex(pts[2], dataList, idx0);
      const baseAtP2 = Math.abs(dx) > 1e-6 ? val0 + ((val1 - val0) / dx) * (p2Idx - idx0) : val1;
      bandB = baseAtCur + (p2Val - baseAtP2);
    } else if (validValues.length >= 2) {
      bandA = Math.min(...validValues);
      bandB = Math.max(...validValues);
    }
    const lowPrice = Math.min(bandA, bandB);
    const highPrice = Math.max(bandA, bandB);
    const mid = (lowPrice + highPrice) / 2;
    return {
      mode: 'zone',
      price: mid,
      lowPrice,
      highPrice,
      inRange: true,
      summary: `Channel ${formatAlertPrice(lowPrice)} – ${formatAlertPrice(highPrice)}`,
    };
  }

  if (drawingRef.kind === 'zone' && validValues.length >= 2) {
    const lowPrice = Math.min(...validValues);
    const highPrice = Math.max(...validValues);
    const mid = (lowPrice + highPrice) / 2;
    return {
      mode: 'zone',
      price: mid,
      lowPrice,
      highPrice,
      inRange: true,
      summary: `Zone ${formatAlertPrice(lowPrice)} – ${formatAlertPrice(highPrice)}`,
    };
  }

  return {
    mode: 'scalar',
    price: defaultScalar,
    inRange: true,
    summary: `Level @ ${formatAlertPrice(defaultScalar)}`,
  };
}

export function resolveIndicatorAlertSnapshot(
  indicatorRef: AlertIndicatorRef,
  scalarPrice: number,
  barIdxOverride?: number
): { prevVal: number | null; currVal: number | null; prevTarget: number; currTarget: number } | null {
  const { chart, dataList } = getActiveChartContext();
  if (!chart || typeof chart.getIndicators !== 'function' || dataList.length < 2) return null;
  try {
    const list = chart.getIndicators({ paneId: indicatorRef.paneId }) || [];
    const native = Array.isArray(list)
      ? list.find((x: any) => x?.id === indicatorRef.indicatorId) ||
        list.find((x: any) => x?.name === indicatorRef.indicatorName) ||
        list[0]
      : list;
    const result = native?.result;
    if (!Array.isArray(result) || result.length < 2) return null;

    const curIdx = barIdxOverride !== undefined ? Math.max(1, Math.min(result.length - 1, barIdxOverride)) : result.length - 1;
    const prevIdx = curIdx - 1;
    const curRow = result[curIdx];
    const prevRow = result[prevIdx];
    const currVal = Number(curRow?.[indicatorRef.figureKey]);
    const prevVal = Number(prevRow?.[indicatorRef.figureKey]);
    if (!Number.isFinite(currVal)) return null;

    let currTarget = scalarPrice;
    let prevTarget = scalarPrice;
    if (indicatorRef.compareTo === 'price') {
      currTarget = Number(dataList[curIdx]?.close ?? scalarPrice);
      prevTarget = Number(dataList[prevIdx]?.close ?? currTarget);
    } else if (indicatorRef.compareTo === 'figure' && indicatorRef.secondaryFigureKey) {
      const c2 = Number(curRow?.[indicatorRef.secondaryFigureKey]);
      const p2 = Number(prevRow?.[indicatorRef.secondaryFigureKey]);
      if (!Number.isFinite(c2)) return null;
      currTarget = c2;
      prevTarget = Number.isFinite(p2) ? p2 : c2;
    }

    return {
      prevVal: Number.isFinite(prevVal) ? prevVal : null,
      currVal,
      prevTarget,
      currTarget,
    };
  } catch {
    return null;
  }
}

export function formatAlertPrice(price: number): string {
  if (!Number.isFinite(price)) return '0.00';
  const abs = Math.abs(price);
  if (abs >= 1000) return price.toFixed(2);
  if (abs >= 1) return price.toFixed(4).replace(/0+$/, '').replace(/\.$/, '.00');
  return price.toFixed(6).replace(/0+$/, '');
}

export function formatAlertTemplate(
  template: string,
  ctx: {
    ticker: string;
    price: number;
    time: number;
    candle?: AlertCandleContext;
    interval?: string;
    drawingLabel?: string;
    indicatorLabel?: string;
  }
): string {
  const formattedTime = new Date(ctx.time).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const c = ctx.candle;
  const targetName = ctx.drawingLabel || ctx.indicatorLabel || '';
  return template
    .replace(/\{\{ticker\}\}/gi, ctx.ticker)
    .replace(/\{\{price\}\}/gi, formatAlertPrice(ctx.price))
    .replace(/\{\{close\}\}/gi, formatAlertPrice(Number(c?.close ?? ctx.price)))
    .replace(/\{\{open\}\}/gi, formatAlertPrice(Number(c?.open ?? ctx.price)))
    .replace(/\{\{high\}\}/gi, formatAlertPrice(Number(c?.high ?? ctx.price)))
    .replace(/\{\{low\}\}/gi, formatAlertPrice(Number(c?.low ?? ctx.price)))
    .replace(/\{\{volume\}\}/gi, Number.isFinite(Number(c?.volume)) ? String(Math.round(Number(c?.volume))) : '0')
    .replace(/\{\{interval\}\}/gi, ctx.interval || '15m')
    .replace(/\{\{drawing\}\}/gi, targetName)
    .replace(/\{\{time\}\}/gi, formattedTime);
}

export function getAlerts(): PriceAlert[] {
  if (alertsCache === null) {
    const parsed = readStorage<PriceAlert[]>(STORAGE_KEY_ALERTS, []);
    alertsCache = Array.isArray(parsed) ? parsed : [];
  }
  return alertsCache;
}

export function getAlertLogs(): AlertTriggerLog[] {
  if (logsCache === null) {
    const parsed = readStorage<AlertTriggerLog[]>(STORAGE_KEY_LOGS, []);
    logsCache = Array.isArray(parsed) ? parsed : [];
  }
  return logsCache;
}

function commitAlerts(next: PriceAlert[]): PriceAlert[] {
  alertsCache = next;
  writeStorage(STORAGE_KEY_ALERTS, next);
  alertListeners.forEach((cb) => cb(next));
  return next;
}

function commitLogs(next: AlertTriggerLog[]): AlertTriggerLog[] {
  const bounded = next.slice(0, MAX_LOGS);
  logsCache = bounded;
  writeStorage(STORAGE_KEY_LOGS, bounded);
  logListeners.forEach((cb) => cb(bounded));
  return bounded;
}

export function subscribeAlerts(cb: (alerts: PriceAlert[]) => void): () => void {
  alertListeners.add(cb);
  cb(getAlerts());
  return () => alertListeners.delete(cb);
}

export function subscribeAlertLogs(cb: (logs: AlertTriggerLog[]) => void): () => void {
  logListeners.add(cb);
  cb(getAlertLogs());
  return () => logListeners.delete(cb);
}

export function subscribeAlertTriggers(cb: (event: AlertTriggerNotification) => void): () => void {
  triggerListeners.add(cb);
  return () => triggerListeners.delete(cb);
}

export function subscribeAlertAudioState(cb: (ringing: boolean) => void): () => void {
  audioStateListeners.add(cb);
  cb(isAlertRinging);
  return () => audioStateListeners.delete(cb);
}

export function isAlertSoundRinging(): boolean {
  return isAlertRinging;
}

// ─── Custom Sound Management ─────────────────────────────────────────

export function getCustomAlertSound(): CustomAlertSoundData | null {
  if (customSoundCache === undefined) {
    const stored = readStorage<CustomAlertSoundData | null>(STORAGE_KEY_CUSTOM_SOUND, null);
    customSoundCache = stored && typeof stored.dataUrl === 'string' ? stored : null;
  }
  return customSoundCache;
}

export function subscribeCustomAlertSound(cb: (sound: CustomAlertSoundData | null) => void): () => void {
  customSoundListeners.add(cb);
  cb(getCustomAlertSound());
  return () => customSoundListeners.delete(cb);
}

export async function saveCustomAlertSound(file: File): Promise<CustomAlertSoundData> {
  if (file.size > MAX_CUSTOM_SOUND_BYTES) {
    throw new Error('Custom sound file must be 1.5 MB or smaller.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read audio file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.readAsDataURL(file);
  });
  const data: CustomAlertSoundData = {
    name: file.name || 'Custom Sound',
    dataUrl,
    updatedAt: Date.now(),
  };
  customSoundCache = data;
  writeStorage(STORAGE_KEY_CUSTOM_SOUND, data);
  customSoundListeners.forEach((cb) => cb(data));
  return data;
}

export function clearCustomAlertSound(): void {
  customSoundCache = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY_CUSTOM_SOUND);
    }
  } catch {
    // Ignore storage removal errors
  }
  customSoundListeners.forEach((cb) => cb(null));
}

// ─── Mute / Snooze Window Management ─────────────────────────────────

export function getAlertMuteUntil(): number | null {
  if (muteUntilCache === undefined) {
    const raw = readStorage<number | null>(STORAGE_KEY_MUTE_UNTIL, null);
    muteUntilCache = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  }
  if (muteUntilCache !== null && muteUntilCache !== Number.MAX_SAFE_INTEGER && Date.now() >= muteUntilCache) {
    muteUntilCache = null;
    writeStorage(STORAGE_KEY_MUTE_UNTIL, null);
  }
  return muteUntilCache;
}

export function isAlertsMuted(): boolean {
  const until = getAlertMuteUntil();
  return until !== null && (until === Number.MAX_SAFE_INTEGER || Date.now() < until);
}

export function setAlertMuteForMinutes(minutes: number | null): number | null {
  let next: number | null = null;
  if (minutes !== null) {
    next = minutes === Infinity || minutes < 0 ? Number.MAX_SAFE_INTEGER : Date.now() + minutes * 60_000;
  }
  muteUntilCache = next;
  writeStorage(STORAGE_KEY_MUTE_UNTIL, next);
  if (next !== null) {
    stopAlertSound();
  }
  muteListeners.forEach((cb) => cb(next));
  return next;
}

export function subscribeAlertMuteState(cb: (muteUntil: number | null) => void): () => void {
  muteListeners.add(cb);
  cb(getAlertMuteUntil());
  return () => muteListeners.delete(cb);
}

// ─── CRUD, Bulk & Drawing Cleanup ────────────────────────────────────

export function createPriceAlert(input: CreateAlertInput): PriceAlert {
  const sym = normalizeSymbol(input.symbol);
  const condition = input.condition ?? 'crossing';
  const condLabel = getConditionLabel(condition);
  const priceText = isPercentageCondition(condition)
    ? `${input.paramValue ?? 1}%`
    : isVolumeSpikeCondition(condition)
    ? `${input.paramValue ?? 2}x Vol`
    : formatAlertPrice(input.price);
  const drawingTitle = input.drawingRef?.label;
  const indicatorTitle = input.indicatorRef?.label;
  const targetLabel = drawingTitle || indicatorTitle;
  const defaultName = targetLabel ? `${sym} · ${targetLabel}` : `${sym} ${condLabel} ${priceText}`;
  const defaultMessage = targetLabel
    ? `${sym} ${condLabel.toLowerCase()} ${targetLabel} (${priceText})`
    : `${sym} ${condLabel.toLowerCase()} ${priceText}`;
  const durationSec = Math.max(1, Math.min(120, Math.round(input.soundDurationSec ?? 1)));

  const alert: PriceAlert = {
    id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    symbol: sym,
    name: (input.name ?? '').trim() || defaultName,
    message: (input.message ?? '').trim() || defaultMessage,
    condition,
    price: input.price,
    paramValue: input.paramValue,
    lookbackBars: input.lookbackBars,
    interval: input.interval,
    frequency: input.frequency ?? 'once',
    status: 'active',
    expirationTs: input.expirationTs ?? null,
    notifyToast: input.notifyToast ?? true,
    notifySound: input.notifySound ?? true,
    soundType: input.soundType ?? 'chime',
    soundDurationSec: durationSec,
    notifyBrowser: input.notifyBrowser ?? false,
    notifyWebhook: input.notifyWebhook ?? false,
    webhookUrl: input.webhookUrl?.trim() || undefined,
    showOnChart: input.showOnChart ?? true,
    color: input.color ?? '#f59e0b',
    createdAt: Date.now(),
    triggerCount: 0,
    drawingRef: input.drawingRef,
    deleteWithDrawing: input.deleteWithDrawing ?? false,
    indicatorRef: input.indicatorRef,
  };

  commitAlerts([alert, ...getAlerts()]);
  return alert;
}

export function updatePriceAlert(
  id: string,
  patch: Partial<Omit<PriceAlert, 'id' | 'createdAt'>>
): PriceAlert | null {
  const current = getAlerts();
  let updatedItem: PriceAlert | null = null;
  const next = current.map((item) => {
    if (item.id !== id) return item;
    updatedItem = {
      ...item,
      ...patch,
      symbol: patch.symbol !== undefined ? normalizeSymbol(patch.symbol) : item.symbol,
      soundDurationSec:
        patch.soundDurationSec !== undefined
          ? Math.max(1, Math.min(120, Math.round(patch.soundDurationSec)))
          : item.soundDurationSec,
    };
    return updatedItem;
  });
  if (updatedItem) {
    thresholdArmedMap.delete(id);
    commitAlerts(next);
  }
  return updatedItem;
}

export function syncHorizontalDrawingOverlayPrice(
  drawingRef: AlertDrawingRef | undefined,
  nextPrice: number
): AlertDrawingRef | undefined {
  if (!drawingRef || !Number.isFinite(nextPrice)) return drawingRef;
  if (drawingRef.kind !== 'horizontal' && drawingRef.kind !== 'point') return drawingRef;

  const updatedPoints = (drawingRef.points || []).map((pt, idx) =>
    idx === 0 || drawingRef.kind === 'horizontal' ? { ...pt, value: nextPrice } : { ...pt }
  );

  try {
    const { chart } = getActiveChartContext();
    const ov = chart?.getOverlays?.()?.find((o: any) => o?.id === drawingRef.overlayId);
    if (ov && Array.isArray(ov.points) && ov.points.length > 0) {
      const firstVal = Number(ov.points[0]?.value);
      if (!Number.isFinite(firstVal) || Math.abs(firstVal - nextPrice) > 1e-8) {
        const nextOvPoints = ov.points.map((pt: any, idx: number) =>
          idx === 0 || drawingRef.kind === 'horizontal' ? { ...pt, value: nextPrice } : { ...pt }
        );
        chart.overrideOverlay?.({ id: ov.id, points: nextOvPoints });
      }
    }
  } catch {
    // Ignore overlay sync failures if overlay was removed
  }

  return {
    ...drawingRef,
    points: updatedPoints,
  };
}

export function handleDrawingOverlayRemoved(overlayId: string): number {
  if (!overlayId) return 0;
  const current = getAlerts();
  const next = current.filter((a) => !(a.deleteWithDrawing && a.drawingRef?.overlayId === overlayId));
  const removedCount = current.length - next.length;
  if (removedCount > 0) {
    commitAlerts(next);
  }
  return removedCount;
}

export function deletePriceAlert(id: string): void {
  thresholdArmedMap.delete(id);
  commitAlerts(getAlerts().filter((a) => a.id !== id));
}

export function clonePriceAlert(id: string): PriceAlert | null {
  const found = getAlerts().find((a) => a.id === id);
  if (!found) return null;
  const copy: PriceAlert = {
    ...found,
    id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${found.name} (Copy)`,
    status: 'active',
    triggeredAt: undefined,
    lastTriggeredBarTs: undefined,
    triggerCount: 0,
    createdAt: Date.now(),
  };
  commitAlerts([copy, ...getAlerts()]);
  return copy;
}

export function rearmPriceAlert(id: string): PriceAlert | null {
  thresholdArmedMap.delete(id);
  return updatePriceAlert(id, {
    status: 'active',
    lastTriggeredBarTs: undefined,
  });
}

export function toggleAlertPause(id: string): PriceAlert | null {
  const found = getAlerts().find((a) => a.id === id);
  if (!found) return null;
  const nextStatus: AlertStatus = found.status === 'active' ? 'paused' : 'active';
  return updatePriceAlert(id, { status: nextStatus });
}

export function pauseAllAlerts(): void {
  commitAlerts(
    getAlerts().map((a) => (a.status === 'active' ? { ...a, status: 'paused' as AlertStatus } : a))
  );
}

export function resumeAllAlerts(): void {
  commitAlerts(
    getAlerts().map((a) => (a.status === 'paused' ? { ...a, status: 'active' as AlertStatus } : a))
  );
}

export function deleteAllAlerts(): void {
  thresholdArmedMap.clear();
  commitAlerts([]);
}

export function clearTriggeredAlerts(): void {
  commitAlerts(getAlerts().filter((a) => a.status !== 'triggered'));
}

export function clearAlertLogs(): void {
  commitLogs([]);
}

export function exportAlertLogsCsv(logs: AlertTriggerLog[] = getAlertLogs()): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Triggered At', 'Symbol', 'Name', 'Condition', 'Target Price', 'Triggered Price', 'Source', 'Message', 'Webhook Status'].join(',');
  const rows = logs.map((l) =>
    [
      new Date(l.triggeredAt).toISOString(),
      l.symbol,
      l.name,
      getConditionLabel(l.condition),
      l.targetPrice,
      l.triggeredPrice,
      l.drawingLabel || l.indicatorLabel || 'Price',
      l.message,
      l.webhookStatus || '',
    ]
      .map(esc)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

export function exportAlertLogsJson(logs: AlertTriggerLog[] = getAlertLogs()): string {
  return JSON.stringify(logs, null, 2);
}

export function downloadAlertExport(content: string, filename: string, mimeType: string): void {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    // Ignore download errors in constrained contexts
  }
}

// ─── Sound Library & Audio Playback (No Volume Adjuster) ─────────────

interface SoundToneSpec {
  freq: number;
  freqEnd?: number;
  delay: number;
  duration: number;
  gain: number;
  type: OscillatorType;
}

interface SoundMotifSpec {
  repeatMs: number;
  tones: SoundToneSpec[];
}

const SOUND_LIBRARY: Record<Exclude<AlertSoundType, 'custom'>, SoundMotifSpec> = {
  chime: {
    repeatMs: 950,
    tones: [
      { freq: 659.25, delay: 0, duration: 0.18, gain: 0.12, type: 'sine' },
      { freq: 880, delay: 0.1, duration: 0.22, gain: 0.13, type: 'sine' },
      { freq: 1174.66, delay: 0.2, duration: 0.34, gain: 0.11, type: 'sine' },
    ],
  },
  alert_tone: {
    repeatMs: 900,
    tones: [
      { freq: 987.77, delay: 0, duration: 0.1, gain: 0.12, type: 'triangle' },
      { freq: 1318.51, delay: 0.11, duration: 0.24, gain: 0.14, type: 'triangle' },
    ],
  },
  bell: {
    repeatMs: 1100,
    tones: [
      { freq: 1046.5, delay: 0, duration: 0.48, gain: 0.14, type: 'triangle' },
      { freq: 1567.98, delay: 0.03, duration: 0.4, gain: 0.08, type: 'sine' },
    ],
  },
  handbell: {
    repeatMs: 850,
    tones: [
      { freq: 1174.66, delay: 0, duration: 0.12, gain: 0.13, type: 'triangle' },
      { freq: 1396.91, delay: 0.14, duration: 0.12, gain: 0.13, type: 'triangle' },
      { freq: 1760, delay: 0.28, duration: 0.28, gain: 0.14, type: 'sine' },
    ],
  },
  alarm_clock: {
    repeatMs: 800,
    tones: [
      { freq: 1200, delay: 0, duration: 0.09, gain: 0.14, type: 'square' },
      { freq: 1200, delay: 0.12, duration: 0.09, gain: 0.14, type: 'square' },
      { freq: 1200, delay: 0.24, duration: 0.09, gain: 0.14, type: 'square' },
      { freq: 1200, delay: 0.36, duration: 0.09, gain: 0.14, type: 'square' },
    ],
  },
  ping: {
    repeatMs: 1000,
    tones: [
      { freq: 1318.5, delay: 0, duration: 0.14, gain: 0.13, type: 'sine' },
      { freq: 1975.5, delay: 0.12, duration: 0.28, gain: 0.1, type: 'sine' },
    ],
  },
  chirp: {
    repeatMs: 900,
    tones: [
      { freq: 520, freqEnd: 1480, delay: 0, duration: 0.22, gain: 0.12, type: 'sine' },
      { freq: 780, freqEnd: 1760, delay: 0.24, duration: 0.22, gain: 0.11, type: 'sine' },
    ],
  },
  marimba: {
    repeatMs: 950,
    tones: [
      { freq: 523.25, delay: 0, duration: 0.16, gain: 0.15, type: 'sine' },
      { freq: 659.25, delay: 0.1, duration: 0.16, gain: 0.15, type: 'sine' },
      { freq: 783.99, delay: 0.2, duration: 0.24, gain: 0.15, type: 'sine' },
    ],
  },
  laser: {
    repeatMs: 750,
    tones: [
      { freq: 1480, freqEnd: 420, delay: 0, duration: 0.2, gain: 0.11, type: 'sawtooth' },
      { freq: 1180, freqEnd: 340, delay: 0.16, duration: 0.2, gain: 0.09, type: 'sawtooth' },
    ],
  },
  siren: {
    repeatMs: 750,
    tones: [
      { freq: 987.77, delay: 0, duration: 0.16, gain: 0.12, type: 'sawtooth' },
      { freq: 739.99, delay: 0.17, duration: 0.16, gain: 0.12, type: 'sawtooth' },
      { freq: 987.77, delay: 0.34, duration: 0.18, gain: 0.12, type: 'sawtooth' },
    ],
  },
  zen_gong: {
    repeatMs: 1400,
    tones: [
      { freq: 293.66, delay: 0, duration: 0.9, gain: 0.16, type: 'sine' },
      { freq: 440, delay: 0.02, duration: 0.85, gain: 0.09, type: 'triangle' },
      { freq: 587.33, delay: 0.05, duration: 0.75, gain: 0.06, type: 'sine' },
    ],
  },
  fanfare: {
    repeatMs: 1100,
    tones: [
      { freq: 587.33, delay: 0, duration: 0.13, gain: 0.13, type: 'triangle' },
      { freq: 739.99, delay: 0.13, duration: 0.13, gain: 0.13, type: 'triangle' },
      { freq: 880, delay: 0.26, duration: 0.13, gain: 0.14, type: 'triangle' },
      { freq: 1174.66, delay: 0.39, duration: 0.38, gain: 0.15, type: 'sine' },
    ],
  },
};

let sharedAudioCtx: AudioContext | null = null;
let activeRingInterval: ReturnType<typeof setInterval> | null = null;
let activeRingTimeout: ReturnType<typeof setTimeout> | null = null;
let activeCustomAudio: HTMLAudioElement | null = null;
let isAlertRinging = false;
const activeOscillators = new Set<OscillatorNode>();

function setRingingState(next: boolean): void {
  if (isAlertRinging === next) return;
  isAlertRinging = next;
  audioStateListeners.forEach((cb) => cb(next));
}

function playSingleSoundMotif(soundType: AlertSoundType): void {
  if (soundType === 'custom') {
    const custom = getCustomAlertSound();
    if (custom?.dataUrl && typeof Audio !== 'undefined') {
      try {
        if (activeCustomAudio) {
          activeCustomAudio.pause();
          activeCustomAudio = null;
        }
        const audio = new Audio(custom.dataUrl);
        activeCustomAudio = audio;
        audio.play().catch(() => {});
        return;
      } catch {
        // Fallback to default chime below
      }
    }
  }

  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const specKey: Exclude<AlertSoundType, 'custom'> = soundType === 'custom' ? 'chime' : soundType;
    const spec = SOUND_LIBRARY[specKey] || SOUND_LIBRARY.chime;
    const now = ctx.currentTime;

    for (const t of spec.tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = t.type;
      osc.frequency.setValueAtTime(t.freq, now + t.delay);
      if (t.freqEnd && t.freqEnd > 0) {
        osc.frequency.exponentialRampToValueAtTime(t.freqEnd, now + t.delay + t.duration);
      }

      gain.gain.setValueAtTime(0.0001, now + t.delay);
      gain.gain.exponentialRampToValueAtTime(t.gain, now + t.delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.delay + t.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      activeOscillators.add(osc);
      osc.onended = () => {
        activeOscillators.delete(osc);
      };
      osc.start(now + t.delay);
      osc.stop(now + t.delay + t.duration + 0.03);
    }
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function stopAlertSound(): void {
  if (activeRingInterval !== null) {
    clearInterval(activeRingInterval);
    activeRingInterval = null;
  }
  if (activeRingTimeout !== null) {
    clearTimeout(activeRingTimeout);
    activeRingTimeout = null;
  }
  if (activeCustomAudio) {
    try {
      activeCustomAudio.pause();
      activeCustomAudio.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeCustomAudio = null;
  }
  activeOscillators.forEach((osc) => {
    try {
      osc.stop();
    } catch {
      // Already stopped
    }
  });
  activeOscillators.clear();
  setRingingState(false);
}

export function playAlertSound(soundType: AlertSoundType = 'chime', durationSec: number = 1): void {
  stopAlertSound();
  const clampedSec = Math.max(1, Math.min(120, Math.round(Number.isFinite(durationSec) ? durationSec : 1)));
  const repeatMs = soundType === 'custom' ? 2200 : (SOUND_LIBRARY[soundType] || SOUND_LIBRARY.chime).repeatMs;

  playSingleSoundMotif(soundType);

  if (clampedSec <= 1) {
    setRingingState(true);
    activeRingTimeout = setTimeout(() => {
      activeRingTimeout = null;
      setRingingState(false);
    }, Math.min(repeatMs, 900));
    return;
  }

  const totalMs = clampedSec * 1000;
  const startedAt = Date.now();
  setRingingState(true);

  activeRingInterval = setInterval(() => {
    const elapsed = Date.now() - startedAt;
    if (elapsed >= totalMs - 150) {
      stopAlertSound();
      return;
    }
    playSingleSoundMotif(soundType);
  }, repeatMs);

  activeRingTimeout = setTimeout(() => {
    stopAlertSound();
  }, totalMs);
}

// ─── Webhook Delivery ────────────────────────────────────────────────

export async function dispatchAlertWebhook(
  webhookUrl: string,
  payload: Record<string, any>
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const cleanUrl = String(webhookUrl || '').trim();
  if (!cleanUrl || (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://'))) {
    return { ok: false, error: 'Webhook URL must begin with http:// or https://' };
  }
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function testAlertWebhook(webhookUrl: string, symbol: string = 'BTCUSDT') {
  return dispatchAlertWebhook(webhookUrl, {
    event: 'alert_webhook_test',
    symbol: normalizeSymbol(symbol),
    message: `Test webhook ping from ${normalizeSymbol(symbol)} alert setup`,
    timestamp: new Date().toISOString(),
  });
}

// ─── Condition Evaluation Engine ─────────────────────────────────────

function didScalarConditionMatch(
  condition: AlertCondition,
  prevDiff: number | null,
  nextDiff: number,
  refMag: number
): boolean {
  const EPS = Math.max(refMag * 1e-8, 1e-10);
  if (condition === 'greater_than') return nextDiff > EPS;
  if (condition === 'less_than') return nextDiff < -EPS;
  if (prevDiff === null || !Number.isFinite(prevDiff)) {
    return Math.abs(nextDiff) <= EPS;
  }
  if (condition === 'crossing_up') return prevDiff < -EPS && nextDiff >= -EPS;
  if (condition === 'crossing_down') return prevDiff > EPS && nextDiff <= EPS;
  // 'crossing'
  const crossedUp = prevDiff < -EPS && nextDiff >= -EPS;
  const crossedDown = prevDiff > EPS && nextDiff <= EPS;
  const exactTouch = prevDiff !== nextDiff && Math.abs(nextDiff) <= EPS;
  return crossedUp || crossedDown || exactTouch;
}

function didConditionMatch(
  condition: AlertCondition,
  geom: { mode: 'scalar' | 'zone'; price: number; lowPrice?: number; highPrice?: number },
  prevPrice: number | null,
  nextPrice: number
): boolean {
  const refMag = Math.max(Math.abs(geom.price), Math.abs(geom.highPrice ?? 0), 1);
  const EPS = Math.max(refMag * 1e-8, 1e-10);

  if (geom.mode === 'zone' && geom.lowPrice !== undefined && geom.highPrice !== undefined) {
    const lo = geom.lowPrice;
    const hi = geom.highPrice;
    if (condition === 'greater_than') return nextPrice > hi;
    if (condition === 'less_than') return nextPrice < lo;
    const isInsideNext = nextPrice >= lo - EPS && nextPrice <= hi + EPS;
    if (condition === 'outside_channel') {
      return !isInsideNext;
    }
    if (prevPrice === null || !Number.isFinite(prevPrice)) {
      return isInsideNext;
    }
    const wasInside = prevPrice >= lo - EPS && prevPrice <= hi + EPS;
    if (condition === 'entering') return !wasInside && isInsideNext;
    if (condition === 'exiting') return wasInside && !isInsideNext;
    if (condition === 'crossing_up') return prevPrice < hi - EPS && nextPrice >= hi - EPS;
    if (condition === 'crossing_down') return prevPrice > lo + EPS && nextPrice <= lo + EPS;

    const crossedHigh = (prevPrice < hi - EPS && nextPrice >= hi - EPS) || (prevPrice > hi + EPS && nextPrice <= hi + EPS);
    const crossedLow = (prevPrice < lo - EPS && nextPrice >= lo - EPS) || (prevPrice > lo + EPS && nextPrice <= lo + EPS);
    return crossedHigh || crossedLow;
  }

  return didScalarConditionMatch(
    condition,
    prevPrice !== null && Number.isFinite(prevPrice) ? prevPrice - geom.price : null,
    nextPrice - geom.price,
    refMag
  );
}

function isContinuousCondition(condition: AlertCondition): boolean {
  return (
    condition === 'greater_than' ||
    condition === 'less_than' ||
    condition === 'outside_channel' ||
    condition === 'moving_up_pct' ||
    condition === 'moving_down_pct' ||
    condition === 'volume_spike'
  );
}

/**
 * Evaluates active alerts across live market ticks, bar closes, drawings, and indicators.
 */
export function evaluatePriceAlerts(
  symbol: string,
  prevPrice: number | null,
  nextPrice: number,
  nowTs: number = Date.now(),
  context?: EvaluateAlertsContext
): AlertTriggerNotification[] {
  if (!Number.isFinite(nextPrice)) return [];
  const normSym = normalizeSymbol(symbol);
  if (!normSym) return [];

  const allAlerts = getAlerts();
  if (allAlerts.length === 0) return [];

  const { dataList } = getActiveChartContext();
  const candle = context?.candle ?? (dataList.length > 0 ? dataList[dataList.length - 1] : undefined);
  const currentBarTs = Number(candle?.timestamp ?? 0);
  const prevSeen = lastSeenBarBySymbol.get(normSym);

  let barClosedThisCall = false;
  let closedBarData: AlertCandleContext | undefined;
  let closedPrevPrice: number | null = prevPrice;

  if (currentBarTs > 0 && prevSeen && currentBarTs !== prevSeen.timestamp) {
    if (context?.source === 'replay') {
      barClosedThisCall = true;
      closedBarData = candle;
      closedPrevPrice = prevPrice ?? prevSeen.close;
    } else {
      barClosedThisCall = true;
      closedBarData = prevSeen.candle;
      closedPrevPrice = prevClosedPriceBySymbol.get(normSym) ?? prevSeen.candle.open ?? prevSeen.close;
      prevClosedPriceBySymbol.set(normSym, prevSeen.close);
    }
  } else if (context?.source === 'replay' && currentBarTs > 0 && !prevSeen) {
    prevClosedPriceBySymbol.set(normSym, nextPrice);
  }

  if (currentBarTs > 0) {
    lastSeenBarBySymbol.set(normSym, {
      timestamp: currentBarTs,
      close: nextPrice,
      candle: candle || { close: nextPrice, timestamp: currentBarTs },
    });
  }

  let changed = false;
  const newLogs: AlertTriggerLog[] = [];
  const notifications: AlertTriggerNotification[] = [];
  const muted = isAlertsMuted();

  const updatedAlerts = allAlerts.map((alert) => {
    if (alert.status !== 'active' || alert.symbol !== normSym) {
      return alert;
    }

    if (alert.expirationTs !== null && nowTs > alert.expirationTs) {
      changed = true;
      thresholdArmedMap.delete(alert.id);
      return { ...alert, status: 'paused' as AlertStatus };
    }

    const freq = alert.frequency ?? 'once';
    if (freq === 'once_per_bar' && currentBarTs > 0 && alert.lastTriggeredBarTs === currentBarTs) {
      return alert;
    }

    const useBarClose = freq === 'once_per_bar_close';
    if (useBarClose && !barClosedThisCall) {
      return alert;
    }

    const evalBarIdx =
      useBarClose && context?.source !== 'replay' && dataList.length >= 2
        ? dataList.length - 2
        : dataList.length > 0
        ? dataList.length - 1
        : 0;
    const evalBarTs = Number((useBarClose && closedBarData?.timestamp) || currentBarTs || nowTs);
    if (useBarClose && evalBarTs > 0 && alert.lastTriggeredBarTs === evalBarTs) {
      return alert;
    }

    const evalNextPrice =
      useBarClose && closedBarData && Number.isFinite(Number(closedBarData.close))
        ? Number(closedBarData.close)
        : nextPrice;
    const evalPrevPrice = useBarClose ? closedPrevPrice : prevPrice;

    let syncedPrice = alert.price;
    let priceShifted = false;
    let matched = false;

    if (isVolumeSpikeCondition(alert.condition)) {
      const targetMult = Math.max(1.1, Number(alert.paramValue ?? alert.price ?? 2));
      const curVol = Number((useBarClose && closedBarData?.volume) || candle?.volume || 0);
      const avgSlice = dataList.slice(Math.max(0, evalBarIdx - 20), evalBarIdx);
      const vols = avgSlice.map((b: any) => Number(b?.volume ?? b?.vol ?? 0)).filter((v: number) => Number.isFinite(v) && v > 0);
      const avgVol = vols.length > 0 ? vols.reduce((acc: number, v: number) => acc + v, 0) / vols.length : 0;
      syncedPrice = targetMult;
      matched = avgVol > 0 && curVol >= avgVol * targetMult;
    } else if (isPercentageCondition(alert.condition)) {
      const pctThreshold = Math.max(0.01, Number(alert.paramValue ?? alert.price ?? 1));
      const lookback = Math.max(1, Math.round(alert.lookbackBars ?? 1));
      const refBarIdx = Math.max(0, evalBarIdx - lookback);
      const refClose =
        dataList.length > 0 && Number.isFinite(Number(dataList[refBarIdx]?.close))
          ? Number(dataList[refBarIdx].close)
          : evalPrevPrice ?? evalNextPrice;
      syncedPrice = pctThreshold;
      if (refClose > 0) {
        const pctMove = ((evalNextPrice - refClose) / refClose) * 100;
        matched = alert.condition === 'moving_up_pct' ? pctMove >= pctThreshold : pctMove <= -pctThreshold;
      }
    } else if (alert.indicatorRef) {
      const snap = resolveIndicatorAlertSnapshot(alert.indicatorRef, alert.price, useBarClose ? evalBarIdx : undefined);
      if (snap) {
        syncedPrice = alert.indicatorRef.compareTo === 'value' ? alert.price : snap.currTarget;
        priceShifted = Math.abs(syncedPrice - alert.price) > Math.max(Math.abs(alert.price) * 1e-6, 1e-8);
        const prevDiff = snap.prevVal !== null ? snap.prevVal - snap.prevTarget : null;
        const nextDiff = snap.currVal - snap.currTarget;
        const mag = Math.max(Math.abs(snap.currVal), Math.abs(snap.currTarget), 1);
        matched = didScalarConditionMatch(alert.condition, prevDiff, nextDiff, mag);
      }
    } else {
      const geom = alert.drawingRef
        ? resolveDrawingAlertGeometry(alert.drawingRef, alert.price, useBarClose ? evalBarIdx : undefined)
        : { mode: 'scalar' as const, price: alert.price, inRange: true };

      syncedPrice = Number.isFinite(geom.price) ? geom.price : alert.price;
      priceShifted = Math.abs(syncedPrice - alert.price) > Math.max(Math.abs(alert.price) * 1e-6, 1e-8);

      if (!geom.inRange) {
        return priceShifted ? { ...alert, price: syncedPrice } : alert;
      }
      matched = didConditionMatch(alert.condition, geom, evalPrevPrice, evalNextPrice);
    }

    if (!matched) {
      if (isContinuousCondition(alert.condition)) {
        thresholdArmedMap.delete(alert.id);
      }
      if (priceShifted) {
        changed = true;
        return { ...alert, price: syncedPrice };
      }
      return alert;
    }

    if (isContinuousCondition(alert.condition) && freq === 'every_time') {
      const lastFired = thresholdArmedMap.get(alert.id) ?? 0;
      if (nowTs - lastFired < RETRIGGER_COOLDOWN_MS) {
        return priceShifted ? { ...alert, price: syncedPrice } : alert;
      }
      thresholdArmedMap.set(alert.id, nowTs);
    }

    changed = true;
    const expandedMsg = formatAlertTemplate(alert.message, {
      ticker: alert.symbol,
      price: evalNextPrice,
      time: nowTs,
      candle: useBarClose && closedBarData ? closedBarData : candle,
      interval: context?.interval || alert.interval,
      drawingLabel: alert.drawingRef?.label,
      indicatorLabel: alert.indicatorRef?.label,
    });
    const durationSec = Math.max(1, Math.min(120, Math.round(alert.soundDurationSec ?? 1)));

    const logEntry: AlertTriggerLog = {
      id: `alog-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
      alertId: alert.id,
      symbol: alert.symbol,
      name: alert.name,
      message: expandedMsg,
      condition: alert.condition,
      targetPrice: syncedPrice,
      triggeredPrice: evalNextPrice,
      triggeredAt: nowTs,
      color: alert.color,
      drawingLabel: alert.drawingRef?.label,
      indicatorLabel: alert.indicatorRef?.label,
      muted,
    };

    const notif: AlertTriggerNotification = {
      ...logEntry,
      soundType: alert.soundType,
      soundDurationSec: durationSec,
      notifySound: muted ? false : alert.notifySound,
      notifyToast: muted ? false : alert.notifyToast,
    };

    newLogs.push(logEntry);
    notifications.push(notif);

    const nextStatus: AlertStatus = freq === 'once' ? 'triggered' : 'active';
    return {
      ...alert,
      price: syncedPrice,
      status: nextStatus,
      triggeredAt: nowTs,
      lastTriggeredBarTs: evalBarTs > 0 ? evalBarTs : alert.lastTriggeredBarTs,
      triggerCount: (alert.triggerCount || 0) + 1,
    };
  });

  if (changed) {
    commitAlerts(updatedAlerts);
  }
  if (newLogs.length > 0) {
    commitLogs([...newLogs, ...getAlertLogs()]);
    for (const notif of notifications) {
      const sourceAlert = updatedAlerts.find((a) => a.id === notif.alertId);
      if (notif.notifySound && !muted) {
        playAlertSound(notif.soundType, notif.soundDurationSec);
      }
      if (
        !muted &&
        typeof window !== 'undefined' &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        sourceAlert?.notifyBrowser
      ) {
        try {
          new Notification(notif.name || `${notif.symbol} Alert`, {
            body: `${notif.message} (${formatAlertPrice(notif.triggeredPrice)})`,
          });
        } catch {
          // Ignore desktop notification errors
        }
      }
      if (sourceAlert?.notifyWebhook && sourceAlert.webhookUrl) {
        void dispatchAlertWebhook(sourceAlert.webhookUrl, {
          alertId: sourceAlert.id,
          name: sourceAlert.name,
          symbol: sourceAlert.symbol,
          condition: getConditionLabel(sourceAlert.condition),
          target: notif.targetPrice,
          price: notif.triggeredPrice,
          message: notif.message,
          interval: sourceAlert.interval || context?.interval || '15m',
          drawing: sourceAlert.drawingRef?.label,
          indicator: sourceAlert.indicatorRef?.label,
          triggeredAt: new Date(notif.triggeredAt).toISOString(),
        }).then((res) => {
          const curLogs = getAlertLogs();
          commitLogs(
            curLogs.map((l) =>
              l.id === notif.id ? { ...l, webhookStatus: res.ok ? 'sent' : 'failed' } : l
            )
          );
        });
      }
      triggerListeners.forEach((cb) => cb(notif));
    }
  }

  return notifications;
}
