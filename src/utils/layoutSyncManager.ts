import type { Period } from '@tickerpen/pro';

export type LayoutSyncKey =
  | 'settings'
  | 'indicators'
  | 'timeInterval'
  | 'symbol'
  | 'crosshair'
  | 'scrollTime'
  | 'dateRange'
  | 'instrumentBar'
  | 'buySellButtons';

export type LayoutSyncState = Record<LayoutSyncKey, boolean>;

export interface LayoutSyncOptionMeta {
  key: LayoutSyncKey;
  label: string;
  description: string;
}

export const LAYOUT_SYNC_OPTIONS: readonly LayoutSyncOptionMeta[] = [
  {
    key: 'settings',
    label: 'Settings',
    description: 'Synchronize chart theme, colors, grid, and scale settings across all charts.',
  },
  {
    key: 'indicators',
    label: 'Indicators',
    description: 'Synchronize adding, hiding, editing, and removing indicators across all charts.',
  },
  {
    key: 'timeInterval',
    label: 'Time Interval',
    description: 'Synchronize timeframe selection across every chart in the layout.',
  },
  {
    key: 'symbol',
    label: 'Symbol',
    description: 'Synchronize ticker symbol changes across every chart in the layout.',
  },
  {
    key: 'crosshair',
    label: 'Crosshair',
    description: 'Synchronize crosshair cursor time position across all charts.',
  },
  {
    key: 'scrollTime',
    label: 'Scroll Time',
    description: 'Keep all charts aligned in time while scrolling horizontally.',
  },
  {
    key: 'dateRange',
    label: 'Date range',
    description: 'Synchronize both the visible time span and zoom level across all charts.',
  },
  {
    key: 'instrumentBar',
    label: 'Instrument bar',
    description: 'Show a single instrument bar across the layout that moves to whichever chart is selected.',
  },
  {
    key: 'buySellButtons',
    label: 'Buy / Sell',
    description: 'Show Buy and Sell order buttons only on the active chart, moving as you select another pane.',
  },
];

const DEFAULT_SYNC_STATE: LayoutSyncState = {
  settings: true,
  indicators: true,
  timeInterval: true,
  symbol: false,
  crosshair: false,
  scrollTime: false,
  dateRange: false,
  instrumentBar: false,
  buySellButtons: false,
};

const STORAGE_KEY = '__chart_layout_sync_v1__';
const SYNC_STATE_EVENT = 'layout-sync-state-changed';

export function getLayoutSyncState(): LayoutSyncState {
  if (typeof window === 'undefined') return { ...DEFAULT_SYNC_STATE };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SYNC_STATE, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    }
  } catch { /* ignore storage errors */ }
  return { ...DEFAULT_SYNC_STATE };
}

export function setLayoutSyncFlag(key: LayoutSyncKey, enabled: boolean): LayoutSyncState {
  const next = { ...getLayoutSyncState(), [key]: enabled };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch { /* ignore storage errors */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ state: LayoutSyncState; changedKey: LayoutSyncKey; enabled: boolean }>(SYNC_STATE_EVENT, {
        detail: { state: next, changedKey: key, enabled },
      }),
    );
  }
  return next;
}

export function subscribeLayoutSync(
  callback: (state: LayoutSyncState, changedKey?: LayoutSyncKey, enabled?: boolean) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ state: LayoutSyncState; changedKey?: LayoutSyncKey; enabled?: boolean }>).detail;
    callback(detail?.state || getLayoutSyncState(), detail?.changedKey, detail?.enabled);
  };
  window.addEventListener(SYNC_STATE_EVENT, handler);
  return () => window.removeEventListener(SYNC_STATE_EVENT, handler);
}

export interface LayoutSyncPeriodDetail {
  sourceIdx: number | undefined;
  targetIdx?: number;
  period: Period;
}

export interface LayoutSyncCrosshairDetail {
  sourceIdx: number | undefined;
  timestamp: number | null;
  value?: number;
  hidden: boolean;
}

export interface LayoutSyncViewportDetail {
  sourceIdx: number | undefined;
  targetIdx?: number;
  leftTs: number;
  rightEdgeTs: number;
  spanMs: number;
  mode: 'scrollTime' | 'dateRange';
}

export interface IndicatorSnapshotEntry {
  name: string;
  paneId: string;
  visible: boolean;
  calcParams?: any[];
  styles?: any;
  occurrence: number;
}

export interface LayoutSyncIndicatorDetail {
  sourceIdx: number | undefined;
  targetIdx?: number;
  kind: 'add' | 'remove' | 'visibility' | 'override' | 'snapshot';
  name?: string;
  isMain?: boolean;
  paneId?: string;
  occurrence?: number;
  visible?: boolean;
  calcParams?: any[];
  styles?: any;
  snapshot?: IndicatorSnapshotEntry[];
}
