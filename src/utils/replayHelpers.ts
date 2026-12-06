export type ReplayStatus = 'idle' | 'selecting' | 'active';

export interface ReplayBar {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  [key: string]: any;
}

export interface ReplaySpeedOption {
  value: number;
  label: string;
  intervalMs: number;
}

export const REPLAY_SPEED_OPTIONS: ReplaySpeedOption[] = [
  { value: 0.5, label: '0.5x', intervalMs: 2000 },
  { value: 1, label: '1x', intervalMs: 1000 },
  { value: 2, label: '2x', intervalMs: 500 },
  { value: 3, label: '3x', intervalMs: 333 },
  { value: 5, label: '5x', intervalMs: 200 },
  { value: 10, label: '10x', intervalMs: 100 },
];

/** Map a playback speed multiplier to its step interval in milliseconds. */
export function getReplayIntervalMs(speed: number): number {
  const matched = REPLAY_SPEED_OPTIONS.find((opt) => opt.value === speed);
  if (matched) return matched.intervalMs;
  if (Number.isFinite(speed) && speed > 0) {
    return Math.max(80, Math.round(1000 / speed));
  }
  return 1000;
}

const TIMESPAN_MS: Record<string, number> = {
  second: 1_000,
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000,
  week: 604_800_000,
  month: 2_592_000_000,
  year: 31_536_000_000,
};

/** Resolve a chart period object to its candle interval duration in milliseconds. */
export function getPeriodDurationMs(
  period: { multiplier?: number; timespan?: string } | null | undefined
): number {
  if (!period) return 0;
  const unitMs = TIMESPAN_MS[String(period.timespan || '').toLowerCase()] || 0;
  const multiplier = Number(period.multiplier);
  if (unitMs <= 0 || !Number.isFinite(multiplier) || multiplier <= 0) return 0;
  return multiplier * unitMs;
}

/** Merge bar arrays deduplicating by timestamp and returning chronological ascending order. */
export function mergeAndSortReplayBars<T extends ReplayBar>(
  lists: Array<T[] | undefined | null>
): T[] {
  const byTs = new Map<number, T>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const bar of list) {
      if (!bar || !Number.isFinite(Number(bar.timestamp))) continue;
      byTs.set(Number(bar.timestamp), { ...bar, timestamp: Number(bar.timestamp) });
    }
  }
  return [...byTs.values()].sort((a, b) => a.timestamp - b.timestamp);
}

/** Locate the rightmost candle index whose timestamp is at or before `targetTimestamp`. */
export function findBarIndexAtOrBeforeTimestamp<T extends ReplayBar>(
  bars: T[],
  targetTimestamp: number
): number {
  if (!Array.isArray(bars) || bars.length === 0) return -1;
  if (!Number.isFinite(targetTimestamp)) return bars.length - 1;

  let lo = 0;
  let hi = bars.length - 1;
  let ans = 0;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const ts = Number(bars[mid].timestamp);
    if (ts <= targetTimestamp) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/** Format a candle timestamp concisely using the active chart timezone if available. */
export function formatReplayTimestamp(
  timestamp: number | null | undefined,
  periodText?: string
): string {
  if (!Number.isFinite(Number(timestamp))) return '--';
  const date = new Date(Number(timestamp));
  const tz = typeof window !== 'undefined' ? (window as any).__custom_timezone__ : undefined;
  const trimmedPeriod = periodText?.trim() || '';
  const isDailyOrHigher = /^(?:\d*[DWMY])$/.test(trimmedPeriod);

  const options: Intl.DateTimeFormatOptions = {
    year: '2-digit',
    month: 'short',
    day: '2-digit',
    ...(isDailyOrHigher
      ? {}
      : {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
    ...(tz && tz !== 'Exchange' ? { timeZone: tz } : {}),
  };

  try {
    return new Intl.DateTimeFormat('en-GB', options).format(date);
  } catch {
    try {
      const { timeZone: _ignored, ...fallbackOpts } = options;
      return new Intl.DateTimeFormat('en-GB', fallbackOpts).format(date);
    } catch {
      return date.toISOString().slice(0, isDailyOrHigher ? 10 : 16).replace('T', ' ');
    }
  }
}

export interface ReplayPaneMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Compute chart main plot bounds relative to `container` (spanning candle + indicator panes down to X-axis). */
export function getReplayPaneMetrics(
  container: HTMLElement | null,
  coreChart: any
): ReplayPaneMetrics | null {
  if (!container || !coreChart) return null;

  const containerRect = container.getBoundingClientRect();
  const mainDom = (coreChart.getDom?.('candle_pane', 'main') ||
    coreChart.getDom?.('candle_pane') ||
    container.querySelector('.ticker-pen-pro-widget canvas')) as HTMLElement | null;

  if (!mainDom) return null;

  const mainRect = mainDom.getBoundingClientRect();
  if (mainRect.width <= 0 || mainRect.height <= 0) {
    return null;
  }

  const xAxisDom = (coreChart.getDom?.('xAxis', 'main') || coreChart.getDom?.('xAxis')) as HTMLElement | null;
  const xAxisRect = xAxisDom?.getBoundingClientRect();
  const bottomEdge =
    xAxisRect && xAxisRect.top > mainRect.top ? xAxisRect.top : mainRect.bottom;

  return {
    left: mainRect.left - containerRect.left,
    top: mainRect.top - containerRect.top,
    width: mainRect.width,
    height: Math.max(mainRect.height, bottomEdge - mainRect.top),
  };
}

/** Convert horizontal pixel offset inside the main plot area to nearest candle index & snapped X pixel. */
export function resolveReplayBarAtPixelX(
  coreChart: any,
  localX: number,
  localY: number,
  dataCount: number
): { dataIndex: number; snappedX: number } | null {
  if (!coreChart || dataCount <= 0) return null;

  let rawIdx: number | undefined;
  if (typeof coreChart.convertFromPixel === 'function') {
    const converted = coreChart.convertFromPixel([{ x: localX, y: localY }], { paneId: 'candle_pane' });
    const pt = Array.isArray(converted) ? converted[0] : converted;
    if (typeof pt?.dataIndex === 'number' && Number.isFinite(pt.dataIndex)) {
      rawIdx = pt.dataIndex;
    }
  }

  if (rawIdx === undefined) {
    const xAxis = coreChart._chartStore?.getXAxisPane?.()?.getAxisComponent?.();
    if (xAxis && typeof xAxis.convertFromPixel === 'function') {
      const idx = xAxis.convertFromPixel(localX);
      if (Number.isFinite(idx)) rawIdx = idx;
    }
  }

  if (rawIdx === undefined || !Number.isFinite(rawIdx)) return null;

  const clampedIdx = Math.max(0, Math.min(dataCount - 1, Math.round(rawIdx)));
  let snappedX = localX;
  if (typeof coreChart.convertToPixel === 'function') {
    const pxRes = coreChart.convertToPixel([{ dataIndex: clampedIdx }], { paneId: 'candle_pane' });
    const coord = Array.isArray(pxRes) ? pxRes[0] : pxRes;
    if (typeof coord?.x === 'number' && Number.isFinite(coord.x)) {
      snappedX = coord.x;
    }
  }

  return { dataIndex: clampedIdx, snappedX };
}
