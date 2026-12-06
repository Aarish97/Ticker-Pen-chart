import { registerIndicator } from 'tickerpen';
import {
  drawHorizontalLinesWithLabels,
  resolveSymbolPricePrecision,
  type HorizontalLabeledLine,
} from './indicator-line-label';

export type PivotType = 'Traditional' | 'Fibonacci' | 'Woodie' | 'Classic' | 'DM' | 'Camarilla';
export type PivotAnchor = 'Auto' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'Yearly' | 'Biyearly' | 'Triyearly' | 'Quinquennially' | 'Decennially';

export interface PivotPointsSettings {
  type: PivotType;
  anchor: PivotAnchor;
  history: number;
  dailyBased: boolean;
  showLabels: boolean;
  showPrices: boolean;
  labelPosition: 'Left' | 'Right';
  lineWidth: number;
  colors: string[];
  visible: boolean[];
}

export const DEFAULT_PIVOT_SETTINGS: PivotPointsSettings = {
  type: 'Traditional', anchor: 'Auto', history: 15, dailyBased: true,
  showLabels: true, showPrices: true, labelPosition: 'Left', lineWidth: 1,
  colors: Array(11).fill('#fb8c00'), visible: Array(11).fill(true),
};

export const PIVOT_LEVELS = ['P', 'R1', 'S1', 'R2', 'S2', 'R3', 'S3', 'R4', 'S4', 'R5', 'S5'];

function resolveAnchor(anchor: PivotAnchor, bars: any[]): Exclude<PivotAnchor, 'Auto'> {
  if (anchor !== 'Auto') return anchor;
  const times = bars.slice(-50).map(bar => Number(bar.timestamp ?? bar.time)).filter(Number.isFinite).sort((a, b) => a - b);
  const deltas = times.slice(1).map((time, index) => time - times[index]).filter(delta => delta > 0).sort((a, b) => a - b);
  const median = deltas[Math.floor(deltas.length / 2)] || 60_000;
  if (median <= 15 * 60_000) return 'Daily';
  if (median < 24 * 60 * 60_000) return 'Weekly';
  if (median < 7 * 24 * 60 * 60_000) return 'Monthly';
  return 'Yearly';
}

function makeBucketStart(time: number, anchor: Exclude<PivotAnchor, 'Auto'>): number {
  const date = new Date(time);
  const year = date.getUTCFullYear(), month = date.getUTCMonth(), day = date.getUTCDate();
  if (anchor === 'Daily') return Date.UTC(year, month, day);
  if (anchor === 'Weekly') return Date.UTC(year, month, day - ((date.getUTCDay() + 6) % 7));
  if (anchor === 'Monthly') return Date.UTC(year, month, 1);
  if (anchor === 'Quarterly') return Date.UTC(year, Math.floor(month / 3) * 3, 1);
  const span = anchor === 'Biyearly' ? 2 : anchor === 'Triyearly' ? 3 : anchor === 'Quinquennially' ? 5 : anchor === 'Decennially' ? 10 : 1;
  return Date.UTC(Math.floor(year / span) * span, 0, 1);
}

function levelValues(settings: PivotPointsSettings, previous: any, current: any): number[] {
  const h = previous.high, l = previous.low, c = previous.close, o = previous.open, range = h - l;
  const p = (h + l + c) / 3;
  switch (settings.type) {
    case 'Fibonacci': return [p, p + range * .382, p - range * .382, p + range * .618, p - range * .618, p + range, p - range];
    case 'Woodie': {
      const wp = (h + l + 2 * current.open) / 4;
      const r1 = 2 * wp - l, s1 = 2 * wp - h, r2 = wp + range, s2 = wp - range;
      const r3 = h + 2 * (wp - l), s3 = l - 2 * (h - wp);
      return [wp, r1, s1, r2, s2, r3, s3, r3 + range, s3 - range];
    }
    case 'DM': {
      const x = c < o ? h + 2 * l + c : c > o ? 2 * h + l + c : h + l + 2 * c;
      return [x / 4, x / 2 - l, x / 2 - h];
    }
    case 'Camarilla': {
      const k = range * 1.1 / 12;
      const r1 = c + k, s1 = c - k, r2 = c + 2 * k, s2 = c - 2 * k, r3 = c + 3 * k, s3 = c - 3 * k, r4 = c + 4 * k, s4 = c - 4 * k;
      return [p, r1, s1, r2, s2, r3, s3, r4, s4, h / l * c, c - (h / l * c - c)];
    }
    default: {
      const r1 = 2 * p - l, s1 = 2 * p - h, r2 = p + range, s2 = p - range;
      const r3 = h + 2 * (p - l), s3 = l - 2 * (h - p);
      const r4 = r3 + range, s4 = s3 - range;
      if (settings.type === 'Traditional') return [p, r1, s1, r2, s2, r3, s3, r4, s4, r4 + range, s4 - range];
      if (settings.type === 'Classic') return [p, r1, s1, r2, s2, r3, s3, r4, s4];
      return [p, r1, s1, r2, s2, r3, s3];
    }
  }
}

function levelsAvailable(type: PivotType): number {
  return type === 'DM' ? 3 : type === 'Fibonacci' ? 7 : type === 'Classic' || type === 'Woodie' ? 9 : 11;
}

export function calculatePivotPoints(data: any[], settings: PivotPointsSettings = DEFAULT_PIVOT_SETTINGS): any[] {
  const bars = data || [];
  const anchor = resolveAnchor(settings.anchor, bars);
  const groups: Array<{ start: number; first: number; open: number; high: number; low: number; close: number }> = [];
  bars.forEach((bar, index) => {
    const rawTime = Number(bar.timestamp ?? bar.time);
    const time = rawTime < 1e12 ? rawTime * 1000 : rawTime;
    const start = makeBucketStart(time, anchor);
    const last = groups[groups.length - 1];
    if (!last || last.start !== start) groups.push({ start, first: index, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
    else { last.high = Math.max(last.high, bar.high); last.low = Math.min(last.low, bar.low); last.close = bar.close; }
  });
  const result = bars.map(() => Object.fromEntries(PIVOT_LEVELS.map((name, i) => [`pivot_${i}`, undefined])));
  const firstGroup = Math.max(1, groups.length - Math.max(1, settings.history));
  for (let groupIndex = firstGroup; groupIndex < groups.length; groupIndex++) {
    const previous = groups[groupIndex - 1], current = groups[groupIndex];
    const levels = levelValues(settings, previous, current);
    for (let index = current.first; index < bars.length; index++) {
      PIVOT_LEVELS.forEach((_, levelIndex) => {
        const isVisible = settings.visible[levelIndex] !== false && levelIndex < levelsAvailable(settings.type);
        result[index][`pivot_${levelIndex}`] = isVisible ? levels[levelIndex] : undefined;
      });
    }
  }
  result.forEach(row => PIVOT_LEVELS.forEach((_, i) => { row[`pivot_${i}_color`] = settings.colors[i] || '#fb8c00'; row[`pivot_${i}_width`] = Math.max(1, Number(settings.lineWidth) || 1); }));
  return result;
}

export function registerPivotPointsStandard(): void {
  const states = new Map<string, { settings: PivotPointsSettings; data: any[]; result: any[] }>();
  registerIndicator({
    name: 'PIVOTS_STANDARD', shortName: 'Pivot Points Standard',
    calcParams: [{ ...DEFAULT_PIVOT_SETTINGS }],
    // Keep the values in indicator data, but draw them as chart objects below.
    // Plot figures participate in price autoscaling; TradingView's pivot lines do not.
    figures: [],
    calc: (dataList: any[], indicator: any) => {
      const settings = { ...DEFAULT_PIVOT_SETTINGS, ...(indicator.calcParams?.[0] || {}) };
      const result = calculatePivotPoints(dataList, settings);
      states.set(String(indicator?.id || indicator?.name || 'PIVOTS_STANDARD'), { settings, data: dataList, result });
      return result;
    },
    draw: (params: any) => {
      const { ctx, chart, xAxis, yAxis, bounding, indicator } = params || {};
      const state = states.get(String(indicator?.id || indicator?.name || 'PIVOTS_STANDARD'));
      if (!state) return false;
      const { settings: latestSettings, data: latestData, result: latestResult } = state;
      if (!ctx || !chart || !xAxis || !yAxis || !latestData.length || !latestResult.length) return false;
      const lastIndex = latestData.length - 1;
      const useRight = latestSettings.labelPosition === 'Right';
      const width = Number(bounding?.width) || 0;
      const height = Number(bounding?.height) || 0;
      if (!width || !height) return false;
      const precision = resolveSymbolPricePrecision(chart, indicator);
      const resolvedAnchor = resolveAnchor(latestSettings.anchor, latestData);
      const groups: Array<{ start: number; first: number; open: number; high: number; low: number; close: number }> = [];
      latestData.forEach((bar, index) => {
        const raw = Number(bar.timestamp ?? bar.time), time = raw < 1e12 ? raw * 1000 : raw;
        const start = makeBucketStart(time, resolvedAnchor), previous = groups[groups.length - 1];
        if (!previous || previous.start !== start) groups.push({ start, first: index, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
        else { previous.high = Math.max(previous.high, bar.high); previous.low = Math.min(previous.low, bar.low); previous.close = bar.close; }
      });
      const firstGroup = Math.max(1, groups.length - Math.max(1, latestSettings.history));
      const lineWidth = Math.max(1, Number(latestSettings.lineWidth) || 1);
      const allLines: HorizontalLabeledLine[] = [];

      // Collect newest periods first so active levels win label placement over older historical stubs.
      for (let groupIndex = groups.length - 1; groupIndex >= firstGroup; groupIndex--) {
        const current = groups[groupIndex];
        const values = levelValues(latestSettings, groups[groupIndex - 1], current);
        const startX = xAxis.convertToPixel(current.first);
        const endIndex = groupIndex + 1 < groups.length ? groups[groupIndex + 1].first : lastIndex + 16;
        const endX = xAxis.convertToPixel(endIndex);
        if (![startX, endX].every(Number.isFinite)) continue;
        const visStart = Math.max(0, Math.min(startX, endX));
        const visEnd = Math.min(width, Math.max(startX, endX));
        const visWidth = visEnd - visStart;
        if (visEnd <= 0 || visStart >= width || visWidth < 2) continue;

        const showSegLabels = (latestSettings.showLabels || latestSettings.showPrices) && visWidth >= 48;
        PIVOT_LEVELS.forEach((name, index) => {
          const value = values[index];
          if (latestSettings.visible[index] === false || index >= levelsAvailable(latestSettings.type) || !Number.isFinite(value)) return;
          const y = yAxis.convertToPixel(value);
          if (!Number.isFinite(y) || y < 0 || y > height) return;
          const color = latestSettings.colors[index] || '#fb8c00';
          const price = latestSettings.showPrices ? ` ${Number(value).toFixed(precision)}` : '';
          const text = showSegLabels && y >= 6 && y <= height - 6
            ? `${latestSettings.showLabels ? name : ''}${price}`.trim()
            : '';
          allLines.push({
            y,
            x1: visStart,
            x2: visEnd,
            strokeStyle: color,
            lineWidth,
            labelText: text || undefined,
            labelColor: color,
            anchorX: useRight ? visEnd - 4 : visStart + 4,
            align: useRight ? 'right' : 'left',
            minX: visStart + 3,
            maxX: visEnd - 3,
          });
        });
      }

      if (allLines.length) {
        drawHorizontalLinesWithLabels(ctx, width, allLines, { font: '12px Arial, sans-serif' });
      }
      return false;
    },
  } as any);
}
