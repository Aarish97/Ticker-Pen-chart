import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, Pause, Pencil, Plus, Trash2, VolumeX } from 'lucide-react';
import PanelCloseButton from './PanelCloseButton';
import {
  type AlertCondition,
  type AlertTriggerNotification,
  type PriceAlert,
  deletePriceAlert,
  formatAlertPrice,
  getAlerts,
  getConditionLabel,
  isAlertSoundRinging,
  isPercentageCondition,
  isVolumeSpikeCondition,
  resolveDrawingAlertGeometry,
  stopAlertSound,
  subscribeAlertAudioState,
  subscribeAlertTriggers,
  subscribeAlerts,
  syncHorizontalDrawingOverlayPrice,
  toggleAlertPause,
  updatePriceAlert,
} from '../utils/alertManager';
import { computeLivePricePillSpan, getAxisTagOcclusionStyle } from '../utils/yAxisOcclusion';
import { usePortalContainer } from '../utils/fullscreenPortal';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';

export interface ChartAlertsOverlayProps {
  coreChart: any;
  container: HTMLElement | null;
  symbol: string;
  livePrice: number | null;
  pricePrecision?: number;
  disabledQuickPlus?: boolean;
  onCreateAlertAtPrice: (price: number) => void;
  onEditAlert: (alert: PriceAlert) => void;
  onOpenAlertsDrawer: () => void;
}

interface PaneGeometry {
  mainLeft: number;
  mainTop: number;
  mainWidth: number;
  mainHeight: number;
  yLeft: number;
  yWidth: number;
}

function getConditionArrow(condition: AlertCondition): string {
  switch (condition) {
    case 'crossing_up':
      return '↗';
    case 'crossing_down':
      return '↘';
    case 'entering':
      return '↦';
    case 'exiting':
      return '⇥';
    case 'outside_channel':
      return '⇕';
    case 'moving_up_pct':
      return '%↗';
    case 'moving_down_pct':
      return '%↘';
    case 'volume_spike':
      return 'Vol';
    case 'greater_than':
      return '>';
    case 'less_than':
      return '<';
    default:
      return '⇅';
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = String(hex || '#2962ff').replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(41, 98, 255, ${alpha})`;
}

export const ChartAlertsOverlay: React.FC<ChartAlertsOverlayProps> = ({
  coreChart,
  container,
  symbol,
  livePrice,
  pricePrecision = 2,
  disabledQuickPlus = false,
  onCreateAlertAtPrice,
  onEditAlert,
  onOpenAlertsDrawer,
}) => {
  const portalContainer = usePortalContainer();
  const [isLight, setIsLight] = useState<boolean>(() => isLightChrome());
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [toasts, setToasts] = useState<AlertTriggerNotification[]>([]);
  const [isRinging, setIsRinging] = useState<boolean>(() => isAlertSoundRinging());
  const [tick, setTick] = useState(0);
  const [hoveredAlertId, setHoveredAlertId] = useState<string | null>(null);
  const [highlightedAlertId, setHighlightedAlertId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    alertId: string;
    startY: number;
    currentPrice: number;
  } | null>(null);

  const syncPendingRef = useRef(false);
  const plusBtnRef = useRef<HTMLButtonElement | null>(null);
  const latestQuickRef = useRef<{ y: number } | null>(null);
  const dragRef = useRef<{ alertId: string; startY: number; currentPrice: number } | null>(null);
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    setIsLight(isLightChrome());
    return subscribeChromeTheme((effective) => setIsLight(effective === 'light'));
  }, []);

  useEffect(() => {
    return subscribeAlertAudioState(setIsRinging);
  }, []);

  useEffect(() => {
    const onHoverHighlight = (e: Event) => {
      const detail = (e as CustomEvent<{ alertId?: string | null }>).detail;
      setHighlightedAlertId(detail?.alertId || null);
    };
    window.addEventListener('alert-hover-highlight', onHoverHighlight);
    return () => window.removeEventListener('alert-hover-highlight', onHoverHighlight);
  }, []);

  useEffect(() => {
    return subscribeAlerts(setAlerts);
  }, []);

  useEffect(() => {
    return subscribeAlertTriggers((notif) => {
      if (!notif.notifyToast) return;
      setToasts((prev) => [notif, ...prev].slice(0, 4));
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== notif.id));
        toastTimersRef.current.delete(notif.id);
      }, 7500);
      toastTimersRef.current.set(notif.id, timer);
    });
  }, []);

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((t) => window.clearTimeout(t));
      toastTimersRef.current.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existing = toastTimersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      toastTimersRef.current.delete(id);
    }
    stopAlertSound();
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const chartInstance = coreChart || (typeof window !== 'undefined' ? (window as any).__active_chart_instance__ : null);

  const requestSync = useCallback(() => {
    if (syncPendingRef.current) return;
    syncPendingRef.current = true;
    requestAnimationFrame(() => {
      syncPendingRef.current = false;
      setTick((t) => t + 1);
    });
  }, []);

  // Poll briefly if chartInstance is not yet initialized at mount
  useEffect(() => {
    if (chartInstance) return;
    const interval = window.setInterval(() => {
      if ((window as any).__active_chart_instance__) {
        window.clearInterval(interval);
        requestSync();
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [chartInstance, requestSync]);

  // Subscribe to VSYNC paint/layout/range listener Sets established on the chart pane
  useEffect(() => {
    if (!chartInstance) return;
    const unsubZoom = chartInstance.subscribeAction?.('onZoom', requestSync);
    const unsubScroll = chartInstance.subscribeAction?.('onScroll', requestSync);
    const unsubRange = chartInstance.subscribeAction?.('onVisibleRangeChange', requestSync);

    const layoutListeners: Set<() => void> =
      chartInstance.__positionOverlayLayoutSyncers ||
      (chartInstance.__positionOverlayLayoutSyncers = new Set());
    layoutListeners.add(requestSync);

    let paintListeners: Set<() => void> | undefined;
    let rangeListeners: Set<() => void> | undefined;
    try {
      const pane = chartInstance.getDrawPaneById?.('candle_pane');
      const mainCanvas = (pane?.getMainWidget?.() || pane?._mainWidget)?._mainCanvas;
      if (mainCanvas) {
        const listeners: Set<() => void> =
          mainCanvas.__positionOverlayPaintSyncers ||
          (mainCanvas.__positionOverlayPaintSyncers = new Set());
        paintListeners = listeners;
        listeners.add(requestSync);
      }

      const yAxis = pane?.getYAxisComponentById?.() || pane?.getAxisComponent?.();
      if (yAxis) {
        const listeners: Set<() => void> =
          yAxis.__positionOverlayRangeSyncers ||
          (yAxis.__positionOverlayRangeSyncers = new Set());
        rangeListeners = listeners;
        listeners.add(requestSync);
      }
    } catch {
      // Optional pane hooks unavailable
    }

    const handleResize = () => requestSync();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      unsubZoom?.();
      unsubScroll?.();
      unsubRange?.();
      layoutListeners?.delete(requestSync);
      paintListeners?.delete(requestSync);
      rangeListeners?.delete(requestSync);
    };
  }, [chartInstance, requestSync]);

  const geometry = useMemo<PaneGeometry | null>(() => {
    if (!chartInstance || !container) return null;
    try {
      const cRect = container.getBoundingClientRect();
      const mainDom = chartInstance.getDom?.('candle_pane', 'main');
      const yAxisDom = chartInstance.getDom?.('candle_pane', 'yAxis');
      if (!mainDom) return null;
      const mRect = mainDom.getBoundingClientRect();
      const yRect = yAxisDom?.getBoundingClientRect?.();
      return {
        mainLeft: mRect.left - cRect.left,
        mainTop: mRect.top - cRect.top,
        mainWidth: mRect.width,
        mainHeight: mRect.height,
        yLeft: yRect ? yRect.left - cRect.left : mRect.right - cRect.left,
        yWidth: yRect ? yRect.width : 64,
      };
    } catch {
      return null;
    }
  }, [chartInstance, container, tick]);

  const priceToY = useCallback(
    (price: number): number | null => {
      if (!chartInstance || !geometry || !Number.isFinite(price)) return null;
      try {
        const res = chartInstance.convertToPixel?.([{ value: price }], { paneId: 'candle_pane' });
        const pt = Array.isArray(res) ? res[0] : res;
        if (pt && typeof pt.y === 'number' && Number.isFinite(pt.y)) {
          return geometry.mainTop + pt.y;
        }
      } catch {
        // Fallback below
      }
      return null;
    },
    [chartInstance, geometry, tick]
  );

  const yToPrice = useCallback(
    (overlayY: number): number | null => {
      if (!chartInstance || !geometry || !Number.isFinite(overlayY)) return null;
      try {
        const localY = overlayY - geometry.mainTop;
        const res = chartInstance.convertFromPixel?.([{ y: localY }], { paneId: 'candle_pane' });
        const pt = Array.isArray(res) ? res[0] : res;
        if (pt && typeof pt.value === 'number' && Number.isFinite(pt.value)) {
          return pt.value;
        }
      } catch {
        // Ignore conversion errors
      }
      return null;
    },
    [chartInstance, geometry]
  );

  const geometryRef = useRef<PaneGeometry | null>(null);
  geometryRef.current = geometry;
  const disabledQuickPlusRef = useRef<boolean>(disabledQuickPlus);
  disabledQuickPlusRef.current = disabledQuickPlus;
  const hoveredAlertIdRef = useRef<string | null>(hoveredAlertId);
  hoveredAlertIdRef.current = hoveredAlertId;

  const hideQuickPlus = useCallback(() => {
    latestQuickRef.current = null;
    const btn = plusBtnRef.current;
    if (btn) {
      btn.style.opacity = '0';
      btn.style.pointerEvents = 'none';
    }
  }, []);

  const showQuickPlusAt = useCallback((y: number, geom: PaneGeometry) => {
    latestQuickRef.current = { y };
    const btn = plusBtnRef.current;
    if (!btn) return;
    const x = Math.round(geom.mainLeft + geom.mainWidth - 24);
    btn.style.transform = `translate3d(${x}px, ${Math.round(y)}px, 0) translateY(-50%)`;
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
  }, []);

  // Sync quick-plus visibility synchronously when modal/drag/hover states disable it
  useEffect(() => {
    if (!geometry || disabledQuickPlus || dragState !== null || hoveredAlertId !== null) {
      hideQuickPlus();
    }
  }, [geometry, disabledQuickPlus, dragState, hoveredAlertId, hideQuickPlus]);

  // Track cursor vertical level across the chart wrapper at 0ms lag via direct GPU transform (zero React re-renders)
  useEffect(() => {
    if (!container || !chartInstance) return;
    const listenRoot: HTMLElement = container.parentElement || container;

    const handleMove = (e: MouseEvent) => {
      const geom = geometryRef.current;
      if (!geom || disabledQuickPlusRef.current || dragRef.current !== null || hoveredAlertIdRef.current !== null) {
        hideQuickPlus();
        return;
      }
      if (e.buttons !== 0) {
        hideQuickPlus();
        return;
      }

      const target = e.target as HTMLElement | null;
      // Keep the '+' button steady and clickable once the pointer enters it
      if (target?.closest('.tv-alert-plus-btn')) {
        return;
      }
      if (
        target?.closest(
          '.tv-alert-line-pill, .tv-position-pill, .tv-tp-badge, .tv-sl-badge, .custom-side-tool-panel, .ticker-pen-pro-period-bar, .custom-alerts-drawer, .custom-alert-modal-backdrop'
        )
      ) {
        hideQuickPlus();
        return;
      }

      const cRect = container.getBoundingClientRect();
      const relX = e.clientX - cRect.left;
      const relY = e.clientY - cRect.top;
      const insidePlot =
        relX >= geom.mainLeft &&
        relX <= geom.mainLeft + geom.mainWidth + 2 &&
        relY >= geom.mainTop + 8 &&
        relY <= geom.mainTop + geom.mainHeight - 8;

      if (!insidePlot) {
        hideQuickPlus();
        return;
      }

      // Match the exact canvas crosshair horizontal line Y when available
      let alignedY = relY;
      try {
        const crosshair = chartInstance._chartStore?.getCrosshair?.() || chartInstance.getCrosshair?.();
        if (crosshair && typeof crosshair.y === 'number' && Number.isFinite(crosshair.y)) {
          alignedY = Math.max(geom.mainTop + 8, Math.min(geom.mainTop + geom.mainHeight - 8, geom.mainTop + crosshair.y));
        }
      } catch {
        // Fallback to direct cursor Y
      }

      showQuickPlusAt(alignedY, geom);
    };

    const handleLeave = () => hideQuickPlus();

    listenRoot.addEventListener('mousemove', handleMove, { passive: true });
    listenRoot.addEventListener('mouseleave', handleLeave);
    return () => {
      listenRoot.removeEventListener('mousemove', handleMove);
      listenRoot.removeEventListener('mouseleave', handleLeave);
    };
  }, [container, chartInstance, hideQuickPlus, showQuickPlusAt]);

  const isDragging = dragState !== null;

  // Drag-to-move alert price line cleanly (bound once per drag lifecycle)
  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: MouseEvent) => {
      if (!container || !dragRef.current) return;
      const cRect = container.getBoundingClientRect();
      const relY = e.clientY - cRect.top;
      const nextPrice = yToPrice(relY);
      if (nextPrice !== null && nextPrice > 0) {
        const nextDrag = { ...dragRef.current, currentPrice: nextPrice };
        dragRef.current = nextDrag;
        setDragState(nextDrag);
      }
    };
    const handleUp = () => {
      const finished = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      if (finished) {
        const rounded = Number(finished.currentPrice.toFixed(Math.max(pricePrecision, 2)));
        const existing = getAlerts().find((a) => a.id === finished.alertId);
        const syncedDrawingRef = existing?.drawingRef
          ? syncHorizontalDrawingOverlayPrice(existing.drawingRef, rounded)
          : undefined;
        updatePriceAlert(finished.alertId, {
          price: rounded,
          ...(syncedDrawingRef ? { drawingRef: syncedDrawingRef } : {}),
        });
      }
    };
    window.addEventListener('mousemove', handleMove, true);
    window.addEventListener('mouseup', handleUp, true);
    return () => {
      window.removeEventListener('mousemove', handleMove, true);
      window.removeEventListener('mouseup', handleUp, true);
    };
  }, [isDragging, container, yToPrice, pricePrecision]);

  const normSymbol = symbol.toUpperCase();
  const visibleAlerts = useMemo(
    () =>
      alerts.filter(
        (a) =>
          a.status === 'active' &&
          a.showOnChart !== false &&
          a.symbol === normSymbol &&
          !a.indicatorRef &&
          !isPercentageCondition(a.condition) &&
          !isVolumeSpikeCondition(a.condition)
      ),
    [alerts, normSymbol]
  );

  const liveCandle = useMemo(() => {
    if (!chartInstance) return null;
    try {
      const list = chartInstance.getDataList?.();
      return list && list.length > 0 ? list[list.length - 1] : null;
    } catch {
      return null;
    }
  }, [chartInstance, tick]);

  const livePricePillSpan = useMemo(
    () => computeLivePricePillSpan(chartInstance, livePrice, liveCandle, priceToY),
    [chartInstance, livePrice, liveCandle, priceToY]
  );

  const fmtPrice = (val: number) =>
    Number.isFinite(val) ? val.toFixed(Math.max(pricePrecision, Math.abs(val) < 10 ? 4 : 2)) : '0.00';

  return (
    <>
      {geometry && (
        <div
          className="tv-alerts-overlay-container"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: dragState ? 'auto' : 'none',
            overflow: 'hidden',
            userSelect: 'none',
            zIndex: dragState ? 99998 : 26,
            cursor: dragState ? 'ns-resize' : 'default',
            fontFamily: 'var(--font-sans, Rubik, sans-serif)',
          }}
        >
          {/* Active Alert Price Lines & Interactive Pills */}
          {visibleAlerts.map((alert) => {
            const isDynamicDrawing =
              Boolean(alert.drawingRef) &&
              alert.drawingRef!.kind !== 'horizontal' &&
              alert.drawingRef!.kind !== 'point';
            const resolvedGeom = alert.drawingRef
              ? resolveDrawingAlertGeometry(alert.drawingRef, alert.price)
              : null;
            const basePrice = resolvedGeom ? resolvedGeom.price : alert.price;
            const effectivePrice = dragState?.alertId === alert.id ? dragState.currentPrice : basePrice;
            const y = priceToY(effectivePrice);
            const isHovered =
              hoveredAlertId === alert.id ||
              dragState?.alertId === alert.id ||
              highlightedAlertId === alert.id;

            const isZoneGeom =
              resolvedGeom?.mode === 'zone' &&
              resolvedGeom.lowPrice !== undefined &&
              resolvedGeom.highPrice !== undefined;
            const yHighRaw = isZoneGeom ? priceToY(resolvedGeom!.highPrice!) : null;
            const yLowRaw = isZoneGeom ? priceToY(resolvedGeom!.lowPrice!) : null;
            const zoneMinY = yHighRaw !== null && yLowRaw !== null ? Math.min(yHighRaw, yLowRaw) : null;
            const zoneMaxY = yHighRaw !== null && yLowRaw !== null ? Math.max(yHighRaw, yLowRaw) : null;
            const zoneClipTop =
              zoneMinY !== null ? Math.max(geometry.mainTop, Math.min(geometry.mainTop + geometry.mainHeight, zoneMinY)) : null;
            const zoneClipBot =
              zoneMaxY !== null ? Math.max(geometry.mainTop, Math.min(geometry.mainTop + geometry.mainHeight, zoneMaxY)) : null;

            const pillVisible = y !== null && y >= geometry.mainTop && y <= geometry.mainTop + geometry.mainHeight;
            const zoneVisible =
              zoneClipTop !== null && zoneClipBot !== null && zoneClipBot - zoneClipTop >= 1;
            if (!pillVisible && !zoneVisible) {
              return null;
            }
            const pillY = pillVisible ? y! : Math.max(geometry.mainTop + 12, Math.min(geometry.mainTop + geometry.mainHeight - 12, y ?? geometry.mainTop + 12));
            const occlusion = getAxisTagOcclusionStyle(pillY, livePricePillSpan);

            return (
              <React.Fragment key={alert.id}>
                {/* Shaded Channel / Zone Band when zone bounds are available */}
                {zoneVisible && zoneClipTop !== null && zoneClipBot !== null && (
                  <div
                    data-testid="chart-alert-zone-band"
                    style={{
                      position: 'absolute',
                      left: `${geometry.mainLeft}px`,
                      width: `${geometry.mainWidth}px`,
                      top: `${Math.round(zoneClipTop)}px`,
                      height: `${Math.max(2, Math.round(zoneClipBot - zoneClipTop))}px`,
                      backgroundColor: hexToRgba(alert.color, isHovered ? 0.17 : 0.08),
                      borderTop: `1px dashed ${alert.color}`,
                      borderBottom: `1px dashed ${alert.color}`,
                      opacity: isHovered ? 0.95 : 0.78,
                      pointerEvents: 'none',
                    }}
                  />
                )}

                {/* Horizontal / Midpoint Dashed Alert Line */}
                {pillVisible && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${geometry.mainLeft}px`,
                      width: `${geometry.mainWidth}px`,
                      top: `${Math.round(pillY)}px`,
                      height: 0,
                      borderTop: isZoneGeom ? `1px dotted ${alert.color}` : `1.5px dashed ${alert.color}`,
                      opacity: isHovered ? 0.98 : isZoneGeom ? 0.55 : 0.72,
                      boxShadow: highlightedAlertId === alert.id ? `0 0 8px ${alert.color}` : 'none',
                      pointerEvents: 'none',
                    }}
                  />
                )}

                {/* Interactive Alert Pill on Right Plot Margin */}
                <div
                  className="tv-alert-line-pill"
                  onMouseEnter={() => setHoveredAlertId(alert.id)}
                  onMouseLeave={() => setHoveredAlertId(null)}
                  onMouseDown={(e) => {
                    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
                    e.stopPropagation();
                    e.preventDefault();
                    if (isDynamicDrawing) {
                      onEditAlert(alert);
                      return;
                    }
                    const initial = {
                      alertId: alert.id,
                      startY: e.clientY,
                      currentPrice: effectivePrice,
                    };
                    dragRef.current = initial;
                    setDragState(initial);
                  }}
                  title={
                    isDynamicDrawing
                      ? `${alert.name} (Synced to ${alert.drawingRef!.label}) — Click to edit`
                      : `${alert.name} — Drag vertically to move price`
                  }
                  style={{
                    position: 'absolute',
                    left: `${geometry.mainLeft + geometry.mainWidth - 8}px`,
                    top: `${pillY}px`,
                    transform: 'translate(-100%, -50%)',
                    height: '22px',
                    padding: '0 7px',
                    borderRadius: '5px',
                    backgroundColor: isLight ? '#ffffff' : '#161720',
                    border: `${highlightedAlertId === alert.id ? 2 : 1}px solid ${alert.color}`,
                    boxShadow: isHovered
                      ? `0 2px 10px rgba(0, 0, 0, 0.35)`
                      : '0 1px 4px rgba(0, 0, 0, 0.25)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    pointerEvents: 'auto',
                    cursor: isDynamicDrawing ? 'pointer' : 'ns-resize',
                    zIndex: isHovered ? 40 : 30,
                  }}
                >
                  {isHovered && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', marginRight: '2px', paddingRight: '4px', borderRight: `1px solid ${isLight ? '#e2e8f0' : 'rgba(255,255,255,0.12)'}` }}>
                      <button
                        type="button"
                        title="Pause Alert"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAlertPause(alert.id);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#787b86',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <Pause size={11} />
                      </button>
                      <button
                        type="button"
                        title="Edit Alert"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditAlert(alert);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#787b86',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        title="Delete Alert"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePriceAlert(alert.id);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#f23645',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'flex',
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}

                  <Bell size={11} style={{ color: alert.color, flexShrink: 0 }} />
                  {alert.drawingRef && (
                    <span
                      style={{
                        fontSize: '9.5px',
                        fontWeight: 600,
                        color: alert.color,
                        maxWidth: '84px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {alert.drawingRef.label}
                    </span>
                  )}
                  <span style={{ fontSize: '10.5px', fontWeight: 700, color: alert.color }}>
                    {getConditionArrow(alert.condition)}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: isLight ? '#131722' : '#f0f3fa',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {fmtPrice(effectivePrice)}
                  </span>
                </div>

                {/* Y-Axis Price Tag (strictly behind Live Price Label) */}
                <div
                  className="tv-alert-yaxis-tag"
                  style={{
                    position: 'absolute',
                    left: `${geometry.yLeft + 2}px`,
                    top: `${pillY}px`,
                    transform: 'translateY(-50%)',
                    minWidth: `${Math.max(48, geometry.yWidth - 6)}px`,
                    height: '19px',
                    padding: '0 6px',
                    borderRadius: '3px',
                    backgroundColor: alert.color,
                    color: '#131722',
                    fontSize: '11px',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    opacity: occlusion.opacity,
                    zIndex: occlusion.zIndex,
                    clipPath: occlusion.clipPath,
                  }}
                >
                  {fmtPrice(effectivePrice)}
                </div>
              </React.Fragment>
            );
          })}

          {/* Crosshair '+' Quick Add Alert Trigger near Y-axis Edge (zero-lag GPU transform) */}
          <button
            ref={plusBtnRef}
            type="button"
            className="tv-alert-plus-btn"
            onMouseEnter={() => {
              const snap = latestQuickRef.current;
              const btn = plusBtnRef.current;
              if (!snap || !btn) return;
              const p = yToPrice(snap.y);
              if (p !== null && p > 0) {
                btn.title = `Add alert on ${normSymbol} at ${fmtPrice(p)}`;
              }
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
            onClick={(e) => {
              e.stopPropagation();
              const snap = latestQuickRef.current;
              hideQuickPlus();
              if (!snap) return;
              const price = yToPrice(snap.y);
              if (price !== null && price > 0) {
                onCreateAlertAtPrice(Number(price.toFixed(Math.max(pricePrecision, 2))));
              }
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              transform: 'translate3d(-9999px, -9999px, 0)',
              opacity: 0,
              pointerEvents: 'none',
              willChange: 'transform',
              width: '22px',
              height: '22px',
              borderRadius: '4px',
              border: `1px solid ${isLight ? '#cbd5e1' : '#363a45'}`,
              backgroundColor: isLight ? '#ffffff' : '#1e222d',
              color: isLight ? '#131722' : '#d1d4dc',
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              zIndex: 45,
              padding: 0,
            }}
          >
            <Plus size={13} strokeWidth={2.5} style={{ pointerEvents: 'none' }} />
          </button>
        </div>
      )}

      {/* Triggered Alert Notification Toast Cards (inside chart/fullscreen portal) */}
      {toasts.length > 0 &&
        portalContainer &&
        createPortal(
          <div
            className="custom-alert-toast-stack"
            style={{
              position: 'fixed',
              bottom: '44px',
              left: '60px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              zIndex: 100080,
              maxWidth: '340px',
              fontFamily: 'var(--font-sans, Rubik, sans-serif)',
            }}
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className="custom-alert-toast-card"
                style={{
                  backgroundColor: isLight ? '#ffffff' : '#161720',
                  border: `1px solid ${toast.color || '#f59e0b'}`,
                  borderLeftWidth: '4px',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  boxShadow: isLight ? '0 10px 28px rgba(15, 23, 42, 0.16)' : '0 12px 32px rgba(0, 0, 0, 0.72)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  color: isLight ? '#131722' : '#d1d4dc',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Bell size={14} style={{ color: toast.color || '#f59e0b' }} />
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: isLight ? '#0f172a' : '#f0f3fa' }}>
                      Alert Triggered: {toast.symbol}
                    </span>
                  </div>
                  <PanelCloseButton
                    onClick={() => dismissToast(toast.id)}
                    ariaLabel="Dismiss Alert Notification"
                    title="Close"
                    isLight={isLight}
                    size={24}
                  />
                </div>
                <div style={{ fontSize: '12px' }}>
                  {getConditionLabel(toast.condition)}{' '}
                  <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatAlertPrice(toast.targetPrice)}
                  </strong>{' '}
                  (at {formatAlertPrice(toast.triggeredPrice)})
                </div>
                <div style={{ fontSize: '11.5px', color: '#868993' }}>{toast.message}</div>
                <div style={{ display: 'flex', justifyContent: isRinging ? 'space-between' : 'flex-end', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                  {isRinging && (
                    <button
                      type="button"
                      data-testid="alert-toast-silence-btn"
                      onClick={() => stopAlertSound()}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: 'rgba(242, 54, 69, 0.14)',
                        border: '1px solid rgba(242, 54, 69, 0.4)',
                        borderRadius: '4px',
                        color: '#f23645',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        padding: '2px 7px',
                      }}
                    >
                      <VolumeX size={12} />
                      <span>Silence</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      dismissToast(toast.id);
                      onOpenAlertsDrawer();
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#2962ff',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Manage Alerts
                  </button>
                </div>
              </div>
            ))}
          </div>,
          portalContainer
        )}
    </>
  );
};
