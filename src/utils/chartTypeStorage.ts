import type { ChartType } from '../types/chart';

export const VALID_CHART_TYPES: readonly ChartType[] = [
  'candle_solid',
  'candle_stroke',
  'candle_up_stroke',
  'candle_down_stroke',
  'heikin_ashi',
  'ohlc',
  'line',
  'area',
  'footprint',
  'orderflow',
];

export const HOLLOW_CANDLE_TYPES: readonly ChartType[] = [
  'candle_stroke',
  'candle_up_stroke',
  'candle_down_stroke',
];

export interface ChartTypeChangedDetail {
  chartType: string;
  chartIdx?: number;
}

export function isValidChartType(value: string | null | undefined): value is ChartType {
  return Boolean(value && (VALID_CHART_TYPES as readonly string[]).includes(value));
}

export function getChartTypeStorageKey(chartIdx?: number): string {
  return chartIdx !== undefined ? `chart_type_${chartIdx}` : 'chart_type_default';
}

export function getHollowCandleStorageKey(chartIdx?: number): string {
  return chartIdx !== undefined ? `hollow_candle_type_${chartIdx}` : 'hollow_candle_type_default';
}

/** Read a pane's persisted chart type, falling back to legacy global storage only for pane 0 / default. */
export function getSavedChartType(chartIdx?: number, fallback: string = 'candle_solid'): string {
  try {
    const perPane = localStorage.getItem(getChartTypeStorageKey(chartIdx));
    if (isValidChartType(perPane)) return perPane;
    if (chartIdx === undefined || chartIdx === 0) {
      const legacy = localStorage.getItem('chart_type');
      if (isValidChartType(legacy)) return legacy;
    }
  } catch { /* Ignore storage access failures in restricted environments. */ }
  return isValidChartType(fallback) ? fallback : 'candle_solid';
}

/** Read a pane's persisted hollow-candle variant, falling back to legacy global storage only for pane 0 / default. */
export function getSavedHollowCandleType(chartIdx?: number): ChartType {
  try {
    const perPane = localStorage.getItem(getHollowCandleStorageKey(chartIdx));
    if (perPane && (HOLLOW_CANDLE_TYPES as readonly string[]).includes(perPane)) {
      return perPane as ChartType;
    }
    if (chartIdx === undefined || chartIdx === 0) {
      const legacy = localStorage.getItem('hollow_candle_type');
      if (legacy && (HOLLOW_CANDLE_TYPES as readonly string[]).includes(legacy)) {
        return legacy as ChartType;
      }
    }
  } catch { /* Ignore storage access failures in restricted environments. */ }
  return 'candle_stroke';
}

/** Persist a pane's chart type independently without overwriting other layout panes. */
export function saveChartType(chartIdx: number | undefined, chartType: string): void {
  try {
    localStorage.setItem(getChartTypeStorageKey(chartIdx), chartType);
    if ((HOLLOW_CANDLE_TYPES as readonly string[]).includes(chartType)) {
      localStorage.setItem(getHollowCandleStorageKey(chartIdx), chartType);
    }
    if (chartIdx === undefined || chartIdx === 0) {
      localStorage.setItem('chart_type', chartType);
      if ((HOLLOW_CANDLE_TYPES as readonly string[]).includes(chartType)) {
        localStorage.setItem('hollow_candle_type', chartType);
      }
    }
  } catch { /* Ignore storage access failures in restricted environments. */ }
}

/** Resolve the currently active chart pane index. */
export function resolveActiveChartIdx(explicitIdx?: number): number {
  if (typeof explicitIdx === 'number' && Number.isFinite(explicitIdx)) {
    return explicitIdx;
  }
  if (typeof window !== 'undefined' && typeof (window as any).__active_chart_idx__ === 'number') {
    return (window as any).__active_chart_idx__;
  }
  return 0;
}

/** Broadcast a chart-type update scoped to a target layout pane. */
export function dispatchChartTypeChanged(chartIdx: number | undefined, chartType: string): void {
  if (typeof window === 'undefined') return;
  const detail: ChartTypeChangedDetail = { chartType, chartIdx };
  window.dispatchEvent(new CustomEvent<ChartTypeChangedDetail>('chart-type-changed', { detail }));
}
