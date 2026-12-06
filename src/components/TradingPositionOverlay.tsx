import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import type { ChartPosition, ChartExecution, PositionSide } from '../types/chart';
import { computeLivePricePillSpan, getAxisTagOcclusionStyle } from '../utils/yAxisOcclusion';

export interface TradingPositionOverlayProps {
  coreChart: any;
  container: HTMLElement | null;
  positions?: ChartPosition[];
  executions?: ChartExecution[];
  onPositionClose?: (positionId: string, position?: ChartPosition) => void;
  onPositionReverse?: (position: ChartPosition) => void;
  onModifyTP?: (tpPrice: number | undefined, position: ChartPosition) => void;
  onModifySL?: (slPrice: number | undefined, position: ChartPosition) => void;
  theme?: 'dark' | 'light';
  chartBgColor?: string;
  chartBgColor2?: string;
  pricePrecision?: number;
}

interface DragState {
  type: 'create-tp' | 'create-sl' | 'move-tp' | 'move-sl';
  position: ChartPosition;
  currentY: number;
  currentPrice: number;
  startY: number;
  startPrice: number;
}

type TargetKind = 'tp' | 'sl';

const TARGET_BADGE_THEME: Record<
  TargetKind,
  {
    label: string;
    solid: string;
    hoverBg: string;
    glow: string;
    addTooltip: string;
    removeTitle: string;
  }
> = {
  tp: {
    label: 'TP',
    solid: '#089981',
    hoverBg: '#0aa98e',
    glow: 'rgba(8, 153, 129, 0.45)',
    addTooltip: 'Drag to add Take profit',
    removeTitle: 'Remove Take Profit',
  },
  sl: {
    label: 'SL',
    solid: '#f23645',
    hoverBg: '#ff4757',
    glow: 'rgba(242, 54, 69, 0.45)',
    addTooltip: 'Drag to add Stop loss',
    removeTitle: 'Remove Stop Loss',
  },
};

function parseColorRgb(colorStr?: string): { r: number; g: number; b: number; a: number } | null {
  if (!colorStr) return null;
  const raw = colorStr.trim().toLowerCase();
  if (!raw || raw === 'transparent') return null;

  const namedLights: Record<string, [number, number, number]> = {
    white: [255, 255, 255],
    lightgray: [211, 211, 211],
    lightgrey: [211, 211, 211],
    silver: [192, 192, 192],
    ivory: [255, 255, 240],
    snow: [255, 250, 250],
    aliceblue: [240, 248, 255],
    whitesmoke: [245, 245, 245],
    black: [0, 0, 0],
  };
  if (namedLights[raw]) {
    const [r, g, b] = namedLights[raw];
    return { r, g, b, a: 1 };
  }

  if (raw.startsWith('#')) {
    const hex = raw.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    if (hex.length >= 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: 1,
      };
    }
  }

  if (raw.startsWith('rgb')) {
    const match = raw.match(/[\d.]+/g);
    if (match && match.length >= 3) {
      const r = Number(match[0]);
      const g = Number(match[1]);
      const b = Number(match[2]);
      const a = match.length >= 4 ? Number(match[3]) : 1;
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return { r, g, b, a: Number.isFinite(a) ? a : 1 };
      }
    }
  }
  return null;
}

type RgbColor = { r: number; g: number; b: number; a: number };

function relativeLuminance(c: { r: number; g: number; b: number }): number {
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

function contrastRatio(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function pickReadableAccent(
  preferredHex: string,
  surfaceRgb: { r: number; g: number; b: number },
  isLight: boolean,
  minContrast = 4.5
): string {
  const pref = parseColorRgb(preferredHex);
  if (pref && contrastRatio(pref, surfaceRgb) >= minContrast) {
    return preferredHex;
  }
  return isLight ? '#0f172a' : '#ffffff';
}

function resolveChartSurfacePalette(
  chartBgColor?: string,
  chartBgColor2?: string,
  container?: HTMLElement | null,
  theme: 'dark' | 'light' = 'dark'
) {
  let rgb: RgbColor | null = parseColorRgb(chartBgColor);
  const rgb2: RgbColor | null = parseColorRgb(chartBgColor2);
  if (rgb && rgb2 && rgb.a > 0 && rgb2.a > 0) {
    rgb = {
      r: Math.round((rgb.r + rgb2.r) / 2),
      g: Math.round((rgb.g + rgb2.g) / 2),
      b: Math.round((rgb.b + rgb2.b) / 2),
      a: (rgb.a + rgb2.a) / 2,
    };
  }
  if ((!rgb || rgb.a === 0) && container && typeof window !== 'undefined') {
    const computedBg = window.getComputedStyle(container).backgroundColor;
    const parsedComputed = parseColorRgb(computedBg);
    if (parsedComputed && parsedComputed.a > 0.05) {
      rgb = parsedComputed;
    }
  }

  const perceivedBrightness = rgb ? (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) : null;
  const isLight = perceivedBrightness !== null ? perceivedBrightness > 155 : theme === 'light';

  if (isLight) {
    const surfaceRgb = rgb && perceivedBrightness !== null && perceivedBrightness < 248
      ? {
          r: Math.min(255, Math.round(rgb.r + (255 - rgb.r) * 0.72)),
          g: Math.min(255, Math.round(rgb.g + (255 - rgb.g) * 0.72)),
          b: Math.min(255, Math.round(rgb.b + (255 - rgb.b) * 0.72)),
        }
      : { r: 255, g: 255, b: 255 };
    const pillBg = `rgb(${surfaceRgb.r}, ${surfaceRgb.g}, ${surfaceRgb.b})`;

    return {
      isLight: true,
      pillBg,
      surfaceRgb,
      pillNeutralText: '#131722',
      pnlPositiveColor: pickReadableAccent('#047857', surfaceRgb, true),
      pnlNegativeColor: pickReadableAccent('#dc2626', surfaceRgb, true),
      reverseLongColor: pickReadableAccent('#047857', surfaceRgb, true),
      reverseShortColor: pickReadableAccent('#dc2626', surfaceRgb, true),
      pillCloseDivider: 'rgba(15, 23, 42, 0.16)',
      tooltipBg: '#ffffff',
      tooltipText: '#131722',
      readoutBg: 'rgba(255, 255, 255, 0.96)',
      readoutText: '#131722',
      zoneTpFill: 'rgba(8, 153, 129, 0.085)',
      zoneTpActiveFill: 'rgba(8, 153, 129, 0.15)',
      zoneSlFill: 'rgba(242, 54, 69, 0.085)',
      zoneSlActiveFill: 'rgba(242, 54, 69, 0.15)',
      railDotStroke: '#ffffff',
      cardShadow: '0 2px 10px rgba(15, 23, 42, 0.16)',
    };
  }

  const darkSurfaceRgb = rgb
    ? {
        r: Math.min(72, Math.round(rgb.r + 22)),
        g: Math.min(76, Math.round(rgb.g + 23)),
        b: Math.min(88, Math.round(rgb.b + 28)),
      }
    : { r: 38, g: 43, b: 56 };
  const darkSurfaceBg = `rgb(${darkSurfaceRgb.r}, ${darkSurfaceRgb.g}, ${darkSurfaceRgb.b})`;

  return {
    isLight: false,
    pillBg: darkSurfaceBg,
    surfaceRgb: darkSurfaceRgb,
    pillNeutralText: '#f0f3fa',
    pnlPositiveColor: pickReadableAccent('#2ee5b5', darkSurfaceRgb, false),
    pnlNegativeColor: pickReadableAccent('#ff6b78', darkSurfaceRgb, false),
    reverseLongColor: pickReadableAccent('#2ee5b5', darkSurfaceRgb, false),
    reverseShortColor: pickReadableAccent('#ff6b78', darkSurfaceRgb, false),
    pillCloseDivider: 'rgba(255, 255, 255, 0.16)',
    tooltipBg: '#2a2e39',
    tooltipText: '#f0f3fa',
    readoutBg: 'rgba(19, 23, 34, 0.94)',
    readoutText: '#f0f3fa',
    zoneTpFill: 'rgba(8, 153, 129, 0.06)',
    zoneTpActiveFill: 'rgba(8, 153, 129, 0.11)',
    zoneSlFill: 'rgba(242, 54, 69, 0.06)',
    zoneSlActiveFill: 'rgba(242, 54, 69, 0.11)',
    railDotStroke: '#131722',
    cardShadow: '0 2px 10px rgba(0, 0, 0, 0.45)',
  };
}

interface PlotBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface ExecutionMarkerTooltipProps {
  exec: ChartExecution;
  isBuy: boolean;
  isExit: boolean;
  color: string;
  actionTitle: string;
  openTimestamp: number | null;
  closeTimestamp: number | null;
  durationStr: string | null;
  anchorX: number;
  stackTopY: number;
  stackBottomY: number;
  plotWidth: number;
  plotHeight: number;
  formatPrice: (price: number) => string;
  formatTimestamp: (ts: number | null | undefined) => string;
}

/**
 * Execution info panel anchored to a hovered trade arrow and clamped inside
 * the visible candle plot box margins (flips vertically if an edge clips).
 */
const ExecutionMarkerTooltip: React.FC<ExecutionMarkerTooltipProps> = ({
  exec,
  isBuy,
  isExit,
  color,
  actionTitle,
  openTimestamp,
  closeTimestamp,
  durationStr,
  anchorX,
  stackTopY,
  stackBottomY,
  plotWidth,
  plotHeight,
  formatPrice,
  formatTimestamp,
}) => {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [measuredSize, setMeasuredSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    if (!el) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    if (width > 0 && height > 0) {
      setMeasuredSize((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height }
      );
    }
  }, [exec.id, exec.price, exec.amount, exec.pnl, isExit, durationStr]);

  const edgePad = 8;
  const arrowGap = 7;
  const tooltipW = measuredSize?.width ?? 236;
  const tooltipH = measuredSize?.height ?? (isExit ? 156 : 112);

  const minX = edgePad;
  const maxX = Math.max(minX, plotWidth - edgePad);
  const minY = edgePad;
  const maxY = Math.max(minY, plotHeight - edgePad);

  const left = Math.max(minX, Math.min(Math.max(minX, maxX - tooltipW), anchorX - tooltipW / 2));

  const belowTop = stackBottomY + arrowGap;
  const aboveTop = stackTopY - arrowGap - tooltipH;
  const fitsBelow = belowTop + tooltipH <= maxY;
  const fitsAbove = aboveTop >= minY;

  let placeBelow = isBuy;
  if (isBuy && !fitsBelow) {
    placeBelow = fitsAbove ? false : (maxY - stackBottomY) >= (stackTopY - minY);
  } else if (!isBuy && !fitsAbove) {
    placeBelow = fitsBelow ? true : (maxY - stackBottomY) > (stackTopY - minY);
  }

  const rawTop = placeBelow ? belowTop : aboveTop;
  const top = Math.max(minY, Math.min(Math.max(minY, maxY - tooltipH), rawTop));

  const caretX = Math.max(12, Math.min(Math.max(12, tooltipW - 12), anchorX - left));
  const showCaret = placeBelow ? top >= stackBottomY - 2 : top + tooltipH <= stackTopY + 2;

  return (
    <div
      ref={tooltipRef}
      className="tv-execution-tooltip"
      style={{
        position: 'absolute',
        left: `${left}px`,
        top: `${top}px`,
        maxWidth: `${Math.max(180, plotWidth - edgePad * 2)}px`,
        backgroundColor: 'rgba(20, 24, 35, 0.96)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '8px',
        padding: '10px 14px',
        minWidth: '225px',
        whiteSpace: 'nowrap',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.75), 0 2px 8px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        zIndex: 120,
        pointerEvents: 'none',
        animation: 'tvExecutionTooltipFade 0.15s cubic-bezier(0.16, 1, 0.3, 1)',
        fontFamily: "var(--font-sans, 'Rubik', -apple-system, BlinkMacSystemFont, sans-serif)",
      }}
    >
      {/* Top Row: Action Tag & Realized PnL */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '3px 8px',
            borderRadius: '4px',
            backgroundColor: isBuy ? 'rgba(41, 98, 255, 0.16)' : 'rgba(242, 54, 69, 0.16)',
            border: `1px solid ${isBuy ? 'rgba(41, 98, 255, 0.35)' : 'rgba(242, 54, 69, 0.35)'}`,
            color: isBuy ? '#3880ff' : '#f7525f',
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.4px',
            textTransform: 'uppercase',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: isBuy ? '#3880ff' : '#f7525f',
            }}
          />
          {actionTitle}
        </div>

        {isExit && exec.pnl !== undefined && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '3px 7px',
              borderRadius: '4px',
              backgroundColor: exec.pnl >= 0 ? 'rgba(8, 153, 129, 0.16)' : 'rgba(242, 54, 69, 0.16)',
              border: `1px solid ${exec.pnl >= 0 ? 'rgba(8, 153, 129, 0.35)' : 'rgba(242, 54, 69, 0.35)'}`,
              color: exec.pnl >= 0 ? '#089981' : '#f23645',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.2px',
            }}
          >
            {exec.pnl >= 0 ? '+' : ''}{exec.pnl.toFixed(2)} USD
          </div>
        )}
      </div>

      {/* Middle Row: Clean Metrics Bar (Amount & Exec Price) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '8px',
          backgroundColor: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.06)',
          borderRadius: '5px',
          padding: '6px 10px',
        }}
      >
        <div>
          <div style={{ fontSize: '9px', fontWeight: 700, color: '#787b86', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Amount
          </div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#f0f3fa', marginTop: '1px', fontVariantNumeric: 'tabular-nums' }}>
            {exec.amount}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '9px', fontWeight: 700, color: '#787b86', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Exec Price
          </div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#f0f3fa', marginTop: '1px', fontVariantNumeric: 'tabular-nums' }}>
            {formatPrice(exec.price)}
          </div>
        </div>
      </div>

      {/* Bottom Row: Simple & Elegant Open / Close Timeline */}
      {isExit ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '10.5px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: '#089981', fontSize: '9px' }}>●</span>
              <span style={{ color: '#868993', fontWeight: 500 }}>Opened:</span>
            </div>
            <span style={{ color: '#d1d4dc', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
              {formatTimestamp(openTimestamp)}
            </span>
          </div>

          <div style={{ marginLeft: '3px', width: '1px', height: '6px', background: 'rgba(255, 255, 255, 0.15)' }} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '10.5px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: color, fontSize: '9px' }}>●</span>
              <span style={{ color: '#868993', fontWeight: 500 }}>Closed:</span>
            </div>
            <span style={{ color: '#d1d4dc', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
              {formatTimestamp(closeTimestamp)}
            </span>
          </div>

          {durationStr && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', marginTop: '2px' }}>
              <span
                style={{
                  fontSize: '9.5px',
                  color: '#868993',
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  padding: '1px 6px',
                  borderRadius: '3px',
                  letterSpacing: '0.3px',
                }}
              >
                Duration: <strong style={{ color: '#f0f3fa', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{durationStr}</strong>
              </span>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '10.5px', paddingTop: '2px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: color, fontSize: '9px' }}>●</span>
            <span style={{ color: '#868993', fontWeight: 500 }}>Opened:</span>
          </div>
          <span style={{ color: '#d1d4dc', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
            {formatTimestamp(openTimestamp)}
          </span>
        </div>
      )}

      {/* Tooltip triangle caret aligned to arrow X inside clamped box */}
      {showCaret && (
        <div
          style={{
            position: 'absolute',
            left: `${caretX}px`,
            transform: 'translateX(-50%)',
            [placeBelow ? 'bottom' : 'top']: '100%',
            width: 0,
            height: 0,
            borderLeft: '5px solid transparent',
            borderRight: '5px solid transparent',
            [placeBelow ? 'borderBottom' : 'borderTop']: '5px solid rgba(20, 24, 35, 0.96)',
          }}
        />
      )}
    </div>
  );
};

export const TradingPositionOverlay: React.FC<TradingPositionOverlayProps> = ({
  coreChart,
  container,
  positions = [],
  executions = [],
  onPositionClose,
  onPositionReverse,
  onModifyTP,
  onModifySL,
  theme = 'dark',
  chartBgColor,
  chartBgColor2,
  pricePrecision = 2,
}) => {
  const [tick, setTick] = useState(0);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoveredBtn, setHoveredBtn] = useState<{
    posId: string;
    type: 'tp' | 'sl' | 'reverse' | 'close' | 'cancel-tp' | 'cancel-sl';
  } | null>(null);
  const [editingTarget, setEditingTarget] = useState<{
    posId: string;
    kind: TargetKind;
    value: string;
  } | null>(null);
  const [hoveredExecId, setHoveredExecId] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const syncPendingRef = useRef(false);
  const mainCanvasRef = useRef<any>(null);

  const onModifyTPRef = useRef(onModifyTP);
  const onModifySLRef = useRef(onModifySL);
  onModifyTPRef.current = onModifyTP;
  onModifySLRef.current = onModifySL;

  const surfacePalette = useMemo(
    () => resolveChartSurfacePalette(chartBgColor, chartBgColor2, container, theme),
    [chartBgColor, chartBgColor2, container, theme]
  );

  const commitTargetEdit = useCallback(
    (position: ChartPosition, kind: TargetKind, rawValue: string) => {
      const parsed = Number.parseFloat(rawValue.replaceAll(',', '').trim());
      if (Number.isFinite(parsed) && parsed > 0) {
        const normalized = Number(parsed.toFixed(pricePrecision));
        if (kind === 'tp') {
          if (position.onModifyTP) position.onModifyTP(normalized, position);
          else onModifyTPRef.current?.(normalized, position);
        } else {
          if (position.onModifySL) position.onModifySL(normalized, position);
          else onModifySLRef.current?.(normalized, position);
        }
      }
      setEditingTarget(null);
    },
    [pricePrecision]
  );

  const chartInstance = coreChart || (typeof window !== 'undefined' ? (window as any).__active_chart_instance__ : null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const flushPositionState = useCallback(() => {
    syncPendingRef.current = false;
    if (!isMountedRef.current) return;
    try {
      flushSync(() => {
        setTick(t => (t + 1) % 1000000);
      });
    } catch {
      setTick(t => (t + 1) % 1000000);
    }
  }, []);

  // Lock overlay updates to canvas repaint frames when a canvas draw rAF is queued,
  // checking inside the microtask AFTER synchronous setRange + layout() finish their turn.
  const requestUpdate = useCallback(() => {
    if (syncPendingRef.current) return;
    syncPendingRef.current = true;
    queueMicrotask(() => {
      const canvas = mainCanvasRef.current;
      if (canvas && (canvas._requestAnimationId ?? -1) > 0) {
        syncPendingRef.current = false;
        return;
      }
      flushPositionState();
    });
  }, [flushPositionState]);

  // Poll until active chart instance is available if not initially present
  useEffect(() => {
    if (chartInstance) return;
    const interval = setInterval(() => {
      if ((window as any).__active_chart_instance__) {
        clearInterval(interval);
        requestUpdate();
      }
    }, 100);
    return () => clearInterval(interval);
  }, [chartInstance, requestUpdate]);

  // Lock overlay state flush directly into candle pane canvas VSYNC paint rAF + Y-axis/layout updates
  useEffect(() => {
    if (!chartInstance) return;
    const unsubZoom = chartInstance.subscribeAction?.('onZoom', requestUpdate);
    const unsubScroll = chartInstance.subscribeAction?.('onScroll', requestUpdate);
    const unsubRange = chartInstance.subscribeAction?.('onVisibleRangeChange', requestUpdate);
    const unsubCross = chartInstance.subscribeAction?.('onCrosshairChange', requestUpdate);

    // Register synchronous layout hook so vertical pan/scale notifies in the same frame
    const layoutListeners: Set<() => void> =
      chartInstance.__positionOverlayLayoutSyncers ||
      (chartInstance.__positionOverlayLayoutSyncers = new Set());
    layoutListeners.add(requestUpdate);
    chartInstance.__notifyPositionOverlay = () => {
      layoutListeners.forEach((fn) => fn());
    };
    if (!chartInstance.__positionOverlayLayoutWrapped && typeof chartInstance.layout === 'function') {
      const origLayout = chartInstance.layout.bind(chartInstance);
      chartInstance.__positionOverlayLayoutWrapped = true;
      chartInstance.layout = function (...args: any[]) {
        const res = origLayout(...args);
        layoutListeners.forEach((fn) => fn());
        return res;
      };
    }

    // Hook MainWidget._mainCanvas._listener so position overlay commits inside the exact same
    // requestAnimationFrame callback right after the candlesticks are painted to <canvas>.
    let yAxisRef: any = null;
    let boundMainCanvas: any = null;
    try {
      const pane = chartInstance.getDrawPaneById?.('candle_pane');
      const mainWidget = pane?.getMainWidget?.() || pane?._mainWidget;
      const mainCanvas = mainWidget?._mainCanvas;
      if (mainCanvas && typeof mainCanvas._listener === 'function') {
        boundMainCanvas = mainCanvas;
        mainCanvasRef.current = mainCanvas;
        const paintListeners: Set<() => void> =
          mainCanvas.__positionOverlayPaintSyncers ||
          (mainCanvas.__positionOverlayPaintSyncers = new Set());
        paintListeners.add(flushPositionState);
        if (!mainCanvas.__positionOverlayPaintWrapped) {
          const origListener = mainCanvas._listener;
          mainCanvas.__positionOverlayPaintWrapped = true;
          mainCanvas._listener = function (...args: any[]) {
            const res = origListener.apply(this, args);
            paintListeners.forEach((fn) => fn());
            return res;
          };
        }
      }

      const yAxis = pane?.getYAxisComponentById?.() || pane?.getAxisComponent?.();
      if (yAxis && typeof yAxis.setRange === 'function') {
        yAxisRef = yAxis;
        const rangeListeners: Set<() => void> =
          yAxis.__positionOverlayRangeSyncers ||
          (yAxis.__positionOverlayRangeSyncers = new Set());
        rangeListeners.add(requestUpdate);
        if (!yAxis.__positionOverlayRangeWrapped) {
          const origSetRange = yAxis.setRange.bind(yAxis);
          yAxis.__positionOverlayRangeWrapped = true;
          yAxis.setRange = function (...args: any[]) {
            const res = origSetRange(...args);
            rangeListeners.forEach((fn) => fn());
            return res;
          };
        }
      }
    } catch {}

    return () => {
      try {
        if (typeof unsubZoom === 'function') unsubZoom();
        if (typeof unsubScroll === 'function') unsubScroll();
        if (typeof unsubRange === 'function') unsubRange();
        if (typeof unsubCross === 'function') unsubCross();
        layoutListeners.delete(requestUpdate);
        yAxisRef?.__positionOverlayRangeSyncers?.delete?.(requestUpdate);
        boundMainCanvas?.__positionOverlayPaintSyncers?.delete?.(flushPositionState);
        if (mainCanvasRef.current === boundMainCanvas) {
          mainCanvasRef.current = null;
        }
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      } catch (e) {}
    };
  }, [chartInstance, requestUpdate, flushPositionState]);

  // Continuously track live price updates from active chart feed
  useEffect(() => {
    const timer = setInterval(() => {
      requestUpdate();
    }, 200);
    return () => clearInterval(timer);
  }, [requestUpdate]);

  // ResizeObserver on chart container
  useEffect(() => {
    if (!container) return;
    const ro = new ResizeObserver(() => {
      requestUpdate();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [container, requestUpdate]);

  // Price conversion helpers
  const priceToY = useCallback((price: number): number | null => {
    const chart = chartInstance;
    if (!chart || typeof chart.convertToPixel !== 'function' || !Number.isFinite(price)) return null;
    try {
      const res = chart.convertToPixel([{ value: price }], { paneId: 'candle_pane' });
      if (res && res[0] && Number.isFinite(res[0].y)) {
        return res[0].y;
      }
    } catch (e) {}
    return null;
  }, [chartInstance]);

  const yToPrice = useCallback((y: number): number | null => {
    const chart = chartInstance;
    if (!chart || typeof chart.convertFromPixel !== 'function' || !Number.isFinite(y)) return null;
    try {
      const res = chart.convertFromPixel([{ y }], { paneId: 'candle_pane' });
      if (res && res[0] && Number.isFinite(res[0].value)) {
        return res[0].value;
      }
    } catch (e) {}
    return null;
  }, [chartInstance]);

  const timestampToX = useCallback((timestamp: number): number | null => {
    const chart = chartInstance;
    if (!chart || typeof chart.convertToPixel !== 'function' || !timestamp) return null;
    try {
      const res = chart.convertToPixel([{ timestamp }], { paneId: 'candle_pane' });
      if (res && res[0] && Number.isFinite(res[0].x)) {
        return res[0].x;
      }
      // Robust fallback for live/recent candles if direct timestamp lookup misses exact millisecond
      if (typeof chart.getDataList === 'function') {
        const data = chart.getDataList();
        if (data && data.length > 0) {
          const lastCandle = data[data.length - 1];
          if (timestamp >= lastCandle.timestamp) {
            const lastRes = chart.convertToPixel([{ dataIndex: data.length - 1 }], { paneId: 'candle_pane' });
            if (lastRes && lastRes[0] && Number.isFinite(lastRes[0].x)) {
              return lastRes[0].x;
            }
          }
        }
      }
    } catch (e) {}
    return null;
  }, [chartInstance]);

  // Format helpers
  const formatPrice = useCallback((price: number) => {
    if (!Number.isFinite(price)) return '--';
    return price.toFixed(pricePrecision);
  }, [pricePrecision]);

  const formatPnL = useCallback((pnl: number, currency = 'USD') => {
    if (!Number.isFinite(pnl)) return `0.00 ${currency}`;
    const sign = pnl > 0 ? '+' : pnl < 0 ? '− ' : '';
    const absVal = Math.abs(pnl).toFixed(2);
    return `${sign}${absVal} ${currency}`;
  }, []);

  const formatTimestamp = useCallback((ts: number | null | undefined) => {
    if (!ts || !Number.isFinite(ts)) return '--';
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, '0');
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    const seconds = pad(d.getSeconds());
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }, []);

  // Calculate projected PnL for TP / SL
  const calculateProjectedPnL = useCallback((
    side: PositionSide,
    entryPrice: number,
    targetPrice: number,
    amount: number | string
  ) => {
    const qty = typeof amount === 'string' ? parseFloat(amount) || 1 : Math.abs(amount);
    const diff = side === 'long' ? (targetPrice - entryPrice) : (entryPrice - targetPrice);
    return diff * qty;
  }, []);

  const hasMovedRef = useRef(false);
  const dragStateRef = useRef<DragState | null>(null);

  // Helper to disable chart scrolling during position drag (especially in free movement mode)
  const disableChartScroll = useCallback((chart: any) => {
    (window as any).__is_position_dragging__ = true;
    const activeChart = chart || (window as any).__active_chart_instance__;
    if (!activeChart) return;
    try {
      if (typeof activeChart.setScrollEnabled === 'function') {
        activeChart.setScrollEnabled(false);
      }
      const store = activeChart._chartStore || (typeof activeChart.getChartStore === 'function' ? activeChart.getChartStore() : null);
      if (store && typeof store.setScrollEnabled === 'function') {
        store.setScrollEnabled(false);
      }
      const chartEvent = activeChart._chartEvent;
      if (chartEvent) {
        chartEvent._mouseDownWidget = null;
        chartEvent._startScrollCoordinate = null;
        if (chartEvent._flingScrollAnimation) {
          chartEvent._flingScrollAnimation.cancel?.();
          chartEvent._flingScrollAnimation = null;
        }
        if (chartEvent._prevYAxisRanges && typeof chartEvent._prevYAxisRanges.clear === 'function') {
          chartEvent._prevYAxisRanges.clear();
        }
        if (chartEvent._event) {
          chartEvent._event._mousePressed = false;
          chartEvent._event._mouseMoveStartCoordinate = null;
          if (chartEvent._event._unsubscribeRootMouseEvents) {
            chartEvent._event._unsubscribeRootMouseEvents();
            chartEvent._event._unsubscribeRootMouseEvents = null;
          }
        }
      }
    } catch (e) {}
  }, []);

  const enableChartScroll = useCallback((chart: any) => {
    (window as any).__is_position_dragging__ = false;
    const activeChart = chart || (window as any).__active_chart_instance__;
    if (!activeChart) return;
    try {
      if (typeof activeChart.setScrollEnabled === 'function') {
        activeChart.setScrollEnabled(true);
      }
      const store = activeChart._chartStore || (typeof activeChart.getChartStore === 'function' ? activeChart.getChartStore() : null);
      if (store && typeof store.setScrollEnabled === 'function') {
        store.setScrollEnabled(true);
      }
      const chartEvent = activeChart._chartEvent;
      if (chartEvent) {
        chartEvent._startScrollCoordinate = null;
      }
    } catch (e) {}
  }, []);

  const stopEvent = useCallback((e: any) => {
    if (!e) return;
    e.preventDefault?.();
    e.stopPropagation?.();
    if (e.nativeEvent) {
      e.nativeEvent.preventDefault?.();
      e.nativeEvent.stopPropagation?.();
      e.nativeEvent.stopImmediatePropagation?.();
    }
  }, []);

  // Global mouse handlers for dragging TP / SL (continuous so zero moves are dropped)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent | PointerEvent) => {
      const currentDrag = dragStateRef.current;
      if (!currentDrag) return;

      e.preventDefault();
      e.stopPropagation();
      if (typeof (e as any).stopImmediatePropagation === 'function') {
        (e as any).stopImmediatePropagation();
      }

      // Ensure chart scrolling coordinate stays reset so chart cannot pan
      const activeChart = chartInstance || (window as any).__active_chart_instance__;
      if (activeChart?._chartEvent) {
        activeChart._chartEvent._startScrollCoordinate = null;
        if (activeChart._chartEvent._flingScrollAnimation) {
          activeChart._chartEvent._flingScrollAnimation.cancel?.();
          activeChart._chartEvent._flingScrollAnimation = null;
        }
      }

      if (!overlayRef.current) return;
      const rect = overlayRef.current.getBoundingClientRect();
      const currentY = Math.max(10, Math.min(rect.height - 10, e.clientY - rect.top));

      if (Math.abs(currentY - currentDrag.startY) > 3) {
        hasMovedRef.current = true;
      }

      const rawPrice = yToPrice(currentY);
      if (rawPrice !== null && Number.isFinite(rawPrice)) {
        const currentPrice = Number(rawPrice.toFixed(pricePrecision));
        const nextState: DragState = {
          ...currentDrag,
          currentY,
          currentPrice
        };
        dragStateRef.current = nextState;
        setDragState(nextState);
      }
    };

    const handleMouseUp = (e: MouseEvent | PointerEvent) => {
      const currentDrag = dragStateRef.current;
      if (!currentDrag) return;

      e.preventDefault();
      e.stopPropagation();
      if (typeof (e as any).stopImmediatePropagation === 'function') {
        (e as any).stopImmediatePropagation();
      }

      enableChartScroll(chartInstance);

      if (!overlayRef.current) {
        dragStateRef.current = null;
        setDragState(null);
        return;
      }

      const position = currentDrag.position;
      const side = position.side;
      const rect = overlayRef.current.getBoundingClientRect();
      const finalY = Math.max(10, Math.min(rect.height - 10, e.clientY - rect.top));
      const rawFinalPrice = yToPrice(finalY);
      const finalPrice = rawFinalPrice !== null && Number.isFinite(rawFinalPrice)
        ? Number(rawFinalPrice.toFixed(pricePrecision))
        : currentDrag.currentPrice;

      const moved = hasMovedRef.current || Math.abs(finalY - currentDrag.startY) > 4;

      if (currentDrag.type === 'create-tp' || currentDrag.type === 'move-tp') {
        let tpPrice: number;
        if (moved) {
          // User dragged to a specific price - ALWAYS commit this exact price!
          tpPrice = finalPrice;
        } else if (currentDrag.type === 'create-tp') {
          // User single-clicked [ TP ] button without dragging -> default offset
          tpPrice = side === 'long'
            ? Number((position.entryPrice * 1.015).toFixed(pricePrecision))
            : Number((position.entryPrice * 0.985).toFixed(pricePrecision));
        } else {
          // Clicked existing TP badge without moving -> keep existing price
          tpPrice = position.takeProfit ?? finalPrice;
        }

        if (tpPrice > 0) {
          if (position.onModifyTP) {
            position.onModifyTP(tpPrice, position);
          } else if (onModifyTPRef.current) {
            onModifyTPRef.current(tpPrice, position);
          }
        }
      } else if (currentDrag.type === 'create-sl' || currentDrag.type === 'move-sl') {
        let slPrice: number;
        if (moved) {
          // User dragged to a specific price - ALWAYS commit this exact price!
          slPrice = finalPrice;
        } else if (currentDrag.type === 'create-sl') {
          // User single-clicked [ SL ] button without dragging -> default offset
          slPrice = side === 'long'
            ? Number((position.entryPrice * 0.988).toFixed(pricePrecision))
            : Number((position.entryPrice * 1.012).toFixed(pricePrecision));
        } else {
          // Clicked existing SL badge without moving -> keep existing price
          slPrice = position.stopLoss ?? finalPrice;
        }

        if (slPrice > 0) {
          if (position.onModifySL) {
            position.onModifySL(slPrice, position);
          } else if (onModifySLRef.current) {
            onModifySLRef.current(slPrice, position);
          }
        }
      }

      dragStateRef.current = null;
      setDragState(null);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: false, capture: true });
    window.addEventListener('mouseup', handleMouseUp, { capture: true });
    window.addEventListener('pointermove', handleMouseMove as any, { passive: false, capture: true });
    window.addEventListener('pointerup', handleMouseUp as any, { capture: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove, { capture: true });
      window.removeEventListener('mouseup', handleMouseUp, { capture: true });
      window.removeEventListener('pointermove', handleMouseMove as any, { capture: true });
      window.removeEventListener('pointerup', handleMouseUp as any, { capture: true });
      enableChartScroll(chartInstance);
    };
  }, [yToPrice, pricePrecision, chartInstance, enableChartScroll]);

  // Start dragging a new TP
  const startDragCreateTP = (e: React.MouseEvent | React.PointerEvent, position: ChartPosition, entryY: number) => {
    stopEvent(e);
    if (dragStateRef.current) return;
    disableChartScroll(chartInstance);
    const rect = overlayRef.current?.getBoundingClientRect();
    const mouseY = rect ? Math.max(10, Math.min(rect.height - 10, e.clientY - rect.top)) : entryY;
    const currentPrice = yToPrice(mouseY) ?? position.entryPrice;

    hasMovedRef.current = false;
    const state: DragState = {
      type: 'create-tp',
      position,
      startY: mouseY,
      startPrice: position.entryPrice,
      currentY: mouseY,
      currentPrice
    };
    dragStateRef.current = state;
    setDragState(state);
  };

  // Start dragging a new SL
  const startDragCreateSL = (e: React.MouseEvent | React.PointerEvent, position: ChartPosition, entryY: number) => {
    stopEvent(e);
    if (dragStateRef.current) return;
    disableChartScroll(chartInstance);
    const rect = overlayRef.current?.getBoundingClientRect();
    const mouseY = rect ? Math.max(10, Math.min(rect.height - 10, e.clientY - rect.top)) : entryY;
    const currentPrice = yToPrice(mouseY) ?? position.entryPrice;

    hasMovedRef.current = false;
    const state: DragState = {
      type: 'create-sl',
      position,
      startY: mouseY,
      startPrice: position.entryPrice,
      currentY: mouseY,
      currentPrice
    };
    dragStateRef.current = state;
    setDragState(state);
  };

  // Start moving existing TP
  const startMoveTP = (e: React.MouseEvent | React.PointerEvent, position: ChartPosition, currentY: number) => {
    stopEvent(e);
    if (dragStateRef.current) return;
    if (!position.takeProfit) return;
    disableChartScroll(chartInstance);
    const rect = overlayRef.current?.getBoundingClientRect();
    const mouseY = rect ? Math.max(10, Math.min(rect.height - 10, e.clientY - rect.top)) : currentY;

    hasMovedRef.current = false;
    const state: DragState = {
      type: 'move-tp',
      position,
      startY: mouseY,
      startPrice: position.takeProfit,
      currentY: mouseY,
      currentPrice: position.takeProfit
    };
    dragStateRef.current = state;
    setDragState(state);
  };

  // Start moving existing SL
  const startMoveSL = (e: React.MouseEvent | React.PointerEvent, position: ChartPosition, currentY: number) => {
    stopEvent(e);
    if (dragStateRef.current) return;
    if (!position.stopLoss) return;
    disableChartScroll(chartInstance);
    const rect = overlayRef.current?.getBoundingClientRect();
    const mouseY = rect ? Math.max(10, Math.min(rect.height - 10, e.clientY - rect.top)) : currentY;

    hasMovedRef.current = false;
    const state: DragState = {
      type: 'move-sl',
      position,
      startY: mouseY,
      startPrice: position.stopLoss,
      currentY: mouseY,
      currentPrice: position.stopLoss
    };
    dragStateRef.current = state;
    setDragState(state);
  };

  // Cancel TP
  const handleCancelTP = (e: React.MouseEvent, position: ChartPosition) => {
    e.stopPropagation();
    if (position.onModifyTP) {
      position.onModifyTP(undefined, position);
    } else if (onModifyTP) {
      onModifyTP(undefined, position);
    }
  };

  // Cancel SL
  const handleCancelSL = (e: React.MouseEvent, position: ChartPosition) => {
    e.stopPropagation();
    if (position.onModifySL) {
      position.onModifySL(undefined, position);
    } else if (onModifySL) {
      onModifySL(undefined, position);
    }
  };

  // Reverse Position
  const handleReverse = (e: React.MouseEvent, position: ChartPosition) => {
    e.stopPropagation();
    if (position.onReverse) {
      position.onReverse(position);
    } else if (onPositionReverse) {
      onPositionReverse(position);
    }
  };

  // Close Position
  const handleClose = (e: React.MouseEvent, position: ChartPosition) => {
    e.stopPropagation();
    if (position.onClose) {
      position.onClose(position);
    } else if (onPositionClose) {
      onPositionClose(position.id, position);
    }
  };

  // Overlay and candle-pane plot box dimensions
  const overlayDimensions = useMemo(() => {
    if (!container) {
      return {
        width: 800,
        height: 500,
        rightMargin: 65,
        plotBounds: { left: 0, top: 0, right: 735, bottom: 472 } as PlotBounds,
      };
    }
    const rect = container.getBoundingClientRect();
    const width = Math.max(100, rect.width);
    const height = Math.max(100, rect.height);
    let plotBounds: PlotBounds = {
      left: 0,
      top: 0,
      right: Math.max(100, width - 65),
      bottom: Math.max(100, height - 28),
    };

    try {
      const mainDom = chartInstance?.getDom?.('candle_pane', 'main') as HTMLElement | null | undefined;
      if (mainDom) {
        const mainRect = mainDom.getBoundingClientRect();
        if (mainRect.width > 20 && mainRect.height > 20) {
          plotBounds = {
            left: Math.max(0, mainRect.left - rect.left),
            top: Math.max(0, mainRect.top - rect.top),
            right: Math.min(width, mainRect.right - rect.left),
            bottom: Math.min(height, mainRect.bottom - rect.top),
          };
        }
      } else {
        const yAxisDom = chartInstance?.getDom?.('candle_pane', 'yAxis') as HTMLElement | null | undefined;
        const yWidth = yAxisDom?.getBoundingClientRect?.().width;
        const inferredRightMargin = Number.isFinite(yWidth) && (yWidth as number) > 0 ? (yWidth as number) : 65;
        plotBounds.right = Math.max(plotBounds.left + 80, width - inferredRightMargin);
      }
    } catch {
      // Retain fallback bounds if DOM lookup fails
    }

    const rightMargin = Math.max(0, width - plotBounds.right);
    return {
      width,
      height,
      rightMargin,
      plotBounds,
    };
  }, [container, chartInstance, tick]);

  const { width, rightMargin, plotBounds } = overlayDimensions;
  const plotWidth = Math.max(0, plotBounds.right - plotBounds.left);
  const plotHeight = Math.max(0, plotBounds.bottom - plotBounds.top);
  const railX = width - rightMargin - 20;

  const hasContent = chartInstance && positions.length > 0;

  // Determine live market close price once for both P&L tracking and Live Price Y-axis pill precedence
  const liveMarketCandle = useMemo(() => {
    if (!chartInstance || typeof chartInstance.getDataList !== 'function') return null;
    try {
      const dataList = chartInstance.getDataList();
      return dataList && dataList.length > 0 ? dataList[dataList.length - 1] : null;
    } catch {
      return null;
    }
  }, [chartInstance, tick]);

  const liveCurrentPrice: number | null = useMemo(() => {
    if (!liveMarketCandle) return null;
    const candidate = liveMarketCandle.close ?? liveMarketCandle.open;
    return Number.isFinite(candidate) ? candidate : null;
  }, [liveMarketCandle]);

  // Compute exact vertical bounds of the canvas Live Price Label so overlapping
  // non-hovered position price tags yield behind it (Live Price always comes first).
  const livePricePillSpan = useMemo(
    () => computeLivePricePillSpan(chartInstance, liveCurrentPrice, liveMarketCandle, priceToY),
    [chartInstance, liveCurrentPrice, liveMarketCandle, priceToY, tick]
  );

  return (
    <div
      ref={overlayRef}
      className="tv-position-overlay-container"
      data-chart-theme={surfacePalette.isLight ? 'light' : 'dark'}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: dragState ? 'auto' : 'none',
        userSelect: 'none',
        overflow: 'hidden',
        zIndex: dragState ? 99999 : 25,
        cursor: dragState ? 'ns-resize' : 'default'
      }}
    >
      {/* SVG Canvas for Lines, Rails, and Connectors */}
      <svg
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none'
        }}
      >
        {hasContent && positions.map(position => {
          const isShort = position.side === 'short';
          const epColor = position.color || (isShort ? '#f23645' : '#089981');
          const slColor = TARGET_BADGE_THEME.sl.solid;
          const tpColor = TARGET_BADGE_THEME.tp.solid;

          const entryY = priceToY(position.entryPrice);
          const tpY = position.takeProfit ? priceToY(position.takeProfit) : null;
          const slY = position.stopLoss ? priceToY(position.stopLoss) : null;

          // Dragging state overrides
          const isDraggingThis = dragState?.position.id === position.id;
          const activeDragTPY = isDraggingThis && (dragState.type === 'create-tp' || dragState.type === 'move-tp') ? dragState.currentY : null;
          const activeDragSLY = isDraggingThis && (dragState.type === 'create-sl' || dragState.type === 'move-sl') ? dragState.currentY : null;

          const effectiveTPY = activeDragTPY ?? tpY;
          const effectiveSLY = activeDragSLY ?? slY;

          // Vertical bracket connector rail
          const validYs: { y: number; color: string }[] = [];
          if (entryY !== null) validYs.push({ y: entryY, color: epColor });
          if (effectiveTPY !== null) validYs.push({ y: effectiveTPY, color: tpColor });
          if (effectiveSLY !== null) validYs.push({ y: effectiveSLY, color: slColor });

          validYs.sort((a, b) => a.y - b.y);
          const minY = validYs[0]?.y;
          const maxY = validYs[validYs.length - 1]?.y;
          const showRail = validYs.length >= 2;
          const lineEndX = width - rightMargin;

          return (
            <g key={`svg-${position.id}`}>
              {/* Shaded Risk / Reward Zones */}
              {[
                {
                  kind: 'tp',
                  y: effectiveTPY,
                  active: isDraggingThis && (dragState?.type === 'create-tp' || dragState?.type === 'move-tp'),
                  fill: surfacePalette.zoneTpFill,
                  activeFill: surfacePalette.zoneTpActiveFill,
                },
                {
                  kind: 'sl',
                  y: effectiveSLY,
                  active: isDraggingThis && (dragState?.type === 'create-sl' || dragState?.type === 'move-sl'),
                  fill: surfacePalette.zoneSlFill,
                  activeFill: surfacePalette.zoneSlActiveFill,
                },
              ].map((zone) => {
                if (entryY === null || zone.y === null || lineEndX <= 0) return null;
                const zoneTop = Math.min(entryY, zone.y);
                const zoneHeight = Math.abs(zone.y - entryY);
                if (zoneHeight < 1) return null;
                return (
                  <rect
                    key={zone.kind}
                    className={`tv-zone-${zone.kind}`}
                    x={0}
                    y={zoneTop}
                    width={lineEndX}
                    height={zoneHeight}
                    fill={zone.active ? zone.activeFill : zone.fill}
                  />
                );
              })}

              {/* Entry Price (EP) Line */}
              {entryY !== null && (
                <line
                  x1={0}
                  y1={entryY}
                  x2={lineEndX}
                  y2={entryY}
                  stroke={epColor}
                  strokeWidth={0.5}
                />
              )}

              {/* Stop Loss (SL) Line */}
              {effectiveSLY !== null && (
                <line
                  x1={0}
                  y1={effectiveSLY}
                  x2={lineEndX}
                  y2={effectiveSLY}
                  stroke={slColor}
                  strokeWidth={0.5}
                  strokeDasharray={isDraggingThis && dragState?.type === 'create-sl' ? '4,4' : undefined}
                />
              )}

              {/* Take Profit (TP) Line */}
              {effectiveTPY !== null && (
                <line
                  x1={0}
                  y1={effectiveTPY}
                  x2={lineEndX}
                  y2={effectiveTPY}
                  stroke={tpColor}
                  strokeWidth={0.5}
                  strokeDasharray={isDraggingThis && dragState?.type === 'create-tp' ? '4,4' : undefined}
                />
              )}

              {/* Right Bracket Connector Rail (shown ONLY when dragging line) */}
              {showRail && isDraggingThis && (
                <g>
                  {/* Vertical line connecting levels */}
                  <line
                    x1={railX}
                    y1={minY}
                    x2={railX}
                    y2={maxY}
                    stroke={epColor}
                    strokeWidth={0.5}
                    opacity={0.85}
                  />
                  {/* Anchor dots at each line level */}
                  {validYs.map((node, i) => (
                    <circle
                      key={`dot-${i}`}
                      cx={railX}
                      cy={node.y}
                      r={3.5}
                      fill={node.color}
                      stroke={surfacePalette.railDotStroke}
                      strokeWidth={0.5}
                    />
                  ))}
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Interactive HTML Badges & Controls Layer */}
      {hasContent && positions.map(position => {
        const isShort = position.side === 'short';
        const epColor = position.color || (isShort ? '#f23645' : '#089981');
        const slColor = TARGET_BADGE_THEME.sl.solid;
        const tpColor = TARGET_BADGE_THEME.tp.solid;
        const currency = position.currency || 'USD';

        const entryY = priceToY(position.entryPrice);
        const tpY = position.takeProfit ? priceToY(position.takeProfit) : null;
        const slY = position.stopLoss ? priceToY(position.stopLoss) : null;

        const isDraggingThis = dragState?.position.id === position.id;
        const activeDragTPY = isDraggingThis && (dragState.type === 'create-tp' || dragState.type === 'move-tp') ? dragState.currentY : null;
        const activeDragSLY = isDraggingThis && (dragState.type === 'create-sl' || dragState.type === 'move-sl') ? dragState.currentY : null;

        const effectiveTPY = activeDragTPY ?? tpY;
        const effectiveSLY = activeDragSLY ?? slY;
        const effectiveTPPrice = (activeDragTPY !== null ? dragState?.currentPrice : position.takeProfit) ?? 0;
        const effectiveSLPrice = (activeDragSLY !== null ? dragState?.currentPrice : position.stopLoss) ?? 0;

        // Display amounts
        const rawAmount = typeof position.amount === 'number' ? position.amount : parseFloat(position.amount) || 1;
        const displayQty = isShort ? `-${Math.abs(rawAmount)}` : `${Math.abs(rawAmount)}`;
        const posAmountNum = Math.abs(rawAmount);

        // Live tracking PnL value calculation
        const pnl = (liveCurrentPrice !== null && Number.isFinite(position.entryPrice))
          ? (position.side === 'long'
              ? (liveCurrentPrice - position.entryPrice) * posAmountNum
              : (position.entryPrice - liveCurrentPrice) * posAmountNum)
          : (position.pnl !== undefined ? position.pnl : 0);

        const pnlPercent = (liveCurrentPrice !== null && Number.isFinite(position.entryPrice) && position.entryPrice > 0)
          ? ((liveCurrentPrice - position.entryPrice) / position.entryPrice) * 100 * (position.side === 'long' ? 1 : -1)
          : 0;

        // Position pill horizontal placement (~65% across chart width)
        const badgeX = Math.max(120, Math.min(width - rightMargin - 320, width * 0.62));
        const lineEndX = width - rightMargin;

        const renderTargetSetterPill = (kind: TargetKind, anchorY: number) => {
          const palette = TARGET_BADGE_THEME[kind];
          const isHovered = hoveredBtn?.posId === position.id && hoveredBtn?.type === kind;
          const isCreating = isDraggingThis && dragState?.type === (kind === 'tp' ? 'create-tp' : 'create-sl');
          const isActive = isHovered || isCreating;
          const onStartCreate = kind === 'tp' ? startDragCreateTP : startDragCreateSL;

          return (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className={`tv-badge-btn tv-btn-dotted tv-btn-dotted-${kind}`}
                onPointerDown={(e) => onStartCreate(e, position, anchorY)}
                onMouseDown={(e) => onStartCreate(e, position, anchorY)}
                onMouseEnter={() => setHoveredBtn({ posId: position.id, type: kind })}
                onMouseLeave={() => setHoveredBtn(null)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  padding: '0 9px',
                  height: '24px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  background: isActive ? palette.hoverBg : palette.solid,
                  color: '#ffffff',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'grab',
                  letterSpacing: '0.4px',
                  outline: 'none',
                  boxShadow: isActive
                    ? `0 0 10px ${palette.glow}, 0 2px 6px rgba(0,0,0,0.35)`
                    : '0 1px 4px rgba(0,0,0,0.28)',
                  transform: isHovered && !isCreating ? 'translateY(-0.5px)' : 'none',
                  transition: 'background-color 0.15s ease, box-shadow 0.15s ease, transform 0.12s ease'
                }}
              >
                {palette.label}
              </button>

              {isHovered && !dragState && (
                <div
                  className="tv-position-tooltip"
                  style={{
                    position: 'absolute',
                    bottom: '30px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    backgroundColor: surfacePalette.tooltipBg,
                    color: surfacePalette.tooltipText,
                    fontSize: '11px',
                    fontWeight: 500,
                    padding: '4px 8px',
                    borderRadius: '4px',
                    whiteSpace: 'nowrap',
                    boxShadow: surfacePalette.cardShadow,
                    zIndex: 100,
                    pointerEvents: 'none'
                  }}
                >
                  {palette.addTooltip}
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      width: 0,
                      height: 0,
                      borderLeft: '5px solid transparent',
                      borderRight: '5px solid transparent',
                      borderTop: `5px solid ${surfacePalette.tooltipBg}`
                    }}
                  />
                </div>
              )}
            </div>
          );
        };

        const renderTargetBadge = (kind: TargetKind, effectiveY: number, effectivePrice: number) => {
          const palette = TARGET_BADGE_THEME[kind];
          const isMoving =
            isDraggingThis &&
            (kind === 'tp'
              ? dragState?.type === 'move-tp' || dragState?.type === 'create-tp'
              : dragState?.type === 'move-sl' || dragState?.type === 'create-sl');
          const cancelType = kind === 'tp' ? 'cancel-tp' : 'cancel-sl';
          const isCancelHovered = hoveredBtn?.posId === position.id && hoveredBtn?.type === cancelType;
          const isEditing = editingTarget?.posId === position.id && editingTarget?.kind === kind;
          const onStartMove = kind === 'tp' ? startMoveTP : startMoveSL;
          const onCancel = kind === 'tp' ? handleCancelTP : handleCancelSL;

          const projectedPnL = calculateProjectedPnL(position.side, position.entryPrice, effectivePrice, position.amount);
          const pctMove = position.entryPrice > 0 ? Math.abs((effectivePrice - position.entryPrice) / position.entryPrice) * 100 : 0;
          const pctLabel = `${projectedPnL >= 0 ? '+' : '−'}${pctMove.toFixed(2)}%`;
          const slDist = effectiveSLPrice > 0 ? Math.abs(position.entryPrice - effectiveSLPrice) : 0;
          const rrRatio = kind === 'tp' && effectiveTPPrice > 0 && slDist > 0
            ? Math.abs(effectiveTPPrice - position.entryPrice) / slDist
            : null;
          const metaLabel = rrRatio !== null && Number.isFinite(rrRatio)
            ? `${pctLabel} · ${rrRatio.toFixed(2)}R`
            : pctLabel;

          return (
            <React.Fragment key={`${kind}-badge-${position.id}`}>
              <div
                className={`tv-position-badge tv-${kind}-badge`}
                onPointerDown={(e) => {
                  if (isEditing) return;
                  onStartMove(e, position, effectiveY);
                }}
                onMouseDown={(e) => {
                  if (isEditing) return;
                  onStartMove(e, position, effectiveY);
                }}
                style={{
                  position: 'absolute',
                  left: `${badgeX + 30}px`,
                  top: `${effectiveY}px`,
                  transform: 'translateY(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  height: '24px',
                  borderRadius: '6px',
                  overflow: 'hidden',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  background: isMoving ? palette.hoverBg : palette.solid,
                  boxShadow: isMoving
                    ? `0 0 12px ${palette.glow}, 0 3px 10px rgba(0,0,0,0.45)`
                    : '0 2px 6px rgba(0,0,0,0.32)',
                  cursor: isEditing ? 'default' : 'ns-resize',
                  pointerEvents: 'auto',
                  zIndex: 32,
                  transition: 'background-color 0.15s ease, box-shadow 0.15s ease'
                }}
              >
                <div
                  style={{
                    padding: '0 8px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: '#ffffff',
                    borderRight: '1px solid rgba(255, 255, 255, 0.25)',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    letterSpacing: '0.4px'
                  }}
                >
                  {palette.label}
                </div>

                {isEditing ? (
                  <input
                    type="text"
                    autoFocus
                    className="tv-target-price-input"
                    value={editingTarget.value}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (/^[0-9.,]*$/.test(next)) {
                        setEditingTarget({ posId: position.id, kind, value: next });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitTargetEdit(position, kind, editingTarget.value);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingTarget(null);
                      }
                    }}
                    onBlur={() => commitTargetEdit(position, kind, editingTarget.value)}
                    style={{
                      width: '88px',
                      height: '18px',
                      margin: '0 4px',
                      padding: '0 5px',
                      borderRadius: '4px',
                      border: '1px solid rgba(255, 255, 255, 0.55)',
                      background: 'rgba(19, 23, 34, 0.35)',
                      color: '#ffffff',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      outline: 'none'
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="tv-target-value-btn"
                    title="Drag to move · Click to edit exact price"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hasMovedRef.current) return;
                      setEditingTarget({
                        posId: position.id,
                        kind,
                        value: formatPrice(effectivePrice)
                      });
                    }}
                    style={{
                      padding: '0 9px',
                      height: '100%',
                      border: 'none',
                      background: 'transparent',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <span>{formatPnL(projectedPnL, currency)}</span>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 500,
                        color: 'rgba(255, 255, 255, 0.84)',
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
                      {metaLabel}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  title={palette.removeTitle}
                  onClick={(e) => onCancel(e, position)}
                  onMouseEnter={() => setHoveredBtn({ posId: position.id, type: cancelType })}
                  onMouseLeave={() => setHoveredBtn(null)}
                  className="tv-pill-close-btn"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '24px',
                    height: '100%',
                    border: 'none',
                    borderLeft: '1px solid rgba(255, 255, 255, 0.25)',
                    background: isCancelHovered ? 'rgba(0, 0, 0, 0.18)' : 'transparent',
                    color: '#ffffff',
                    cursor: 'pointer',
                    padding: 0,
                    outline: 'none',
                    transition: 'background-color 0.15s ease'
                  }}
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              {isMoving && (
                <div
                  className="tv-drag-readout"
                  style={{
                    position: 'absolute',
                    left: `${Math.max(12, badgeX - 156)}px`,
                    top: `${effectiveY}px`,
                    transform: 'translateY(-50%)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    height: '24px',
                    padding: '0 9px',
                    borderRadius: '6px',
                    border: `1px solid ${palette.solid}`,
                    background: surfacePalette.readoutBg,
                    color: surfacePalette.readoutText,
                    fontSize: '11px',
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                    boxShadow: surfacePalette.cardShadow,
                    pointerEvents: 'none',
                    zIndex: 36
                  }}
                >
                  <span style={{ color: palette.hoverBg, fontWeight: 700 }}>{formatPrice(effectivePrice)}</span>
                  <span style={{ opacity: 0.45 }}>|</span>
                  <span>{metaLabel}</span>
                </div>
              )}
            </React.Fragment>
          );
        };

        return (
          <React.Fragment key={`html-${position.id}`}>
            {/* ─── 1. ENTRY PRICE (EP) BADGE ─── */}
            {entryY !== null && (
              <div
                className="tv-position-badge tv-ep-badge"
                style={{
                  position: 'absolute',
                  left: `${badgeX}px`,
                  top: `${entryY}px`,
                  transform: 'translateY(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  pointerEvents: 'auto',
                  zIndex: 30
                }}
              >
                {/* Reverse Position Button [ ⇅ ] */}
                <button
                  type="button"
                  title="Reverse position"
                  onPointerDown={(e) => stopEvent(e)}
                  onClick={(e) => handleReverse(e, position)}
                  className="tv-badge-btn tv-btn-reverse"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '28px',
                    height: '24px',
                    borderRadius: '6px',
                    border: `1.5px solid ${isShort ? surfacePalette.reverseShortColor : surfacePalette.reverseLongColor}`,
                    background: surfacePalette.pillBg,
                    color: isShort ? surfacePalette.reverseShortColor : surfacePalette.reverseLongColor,
                    cursor: 'pointer',
                    padding: 0,
                    outline: 'none',
                    boxShadow: hoveredBtn?.posId === position.id && hoveredBtn?.type === 'reverse'
                      ? `inset 0 0 0 100px ${isShort ? 'rgba(242, 54, 69, 0.2)' : 'rgba(8, 153, 129, 0.2)'}, 0 0 8px ${isShort ? 'rgba(242, 54, 69, 0.38)' : 'rgba(8, 153, 129, 0.38)'}`
                      : surfacePalette.cardShadow,
                    transition: 'box-shadow 0.15s ease, transform 0.12s ease, background-color 0.15s ease'
                  }}
                  onMouseEnter={() => setHoveredBtn({ posId: position.id, type: 'reverse' })}
                  onMouseLeave={() => setHoveredBtn(null)}
                >
                  <svg width="14" height="14" viewBox="0 0 13 13" fill="none">
                    {/* Left arrow: Upward pointing solid triangle head + vertical stem */}
                    <path
                      d="M3.75 1.6L6.2 5H1.3L3.75 1.6Z"
                      fill="currentColor"
                      stroke="currentColor"
                      strokeWidth="0.6"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="3.75"
                      y1="4.5"
                      x2="3.75"
                      y2="11.2"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />

                    {/* Right arrow: Downward pointing solid triangle head + vertical stem */}
                    <path
                      d="M9.25 11.4L11.7 8H6.8L9.25 11.4Z"
                      fill="currentColor"
                      stroke="currentColor"
                      strokeWidth="0.6"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="9.25"
                      y1="1.8"
                      x2="9.25"
                      y2="8.5"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>

                {/* Solid [ TP ] & [ SL ] Setter Pills (Visible only if respective target is not set) */}
                {!position.takeProfit && renderTargetSetterPill('tp', entryY)}
                {!position.stopLoss && renderTargetSetterPill('sl', entryY)}

                {/* Pill: [ Quantity | PnL | Close ✕ ] */}
                <div
                  className="tv-position-pill"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    height: '24px',
                    borderRadius: '6px',
                    overflow: 'hidden',
                    border: `1.5px solid ${epColor}`,
                    background: surfacePalette.pillBg,
                    boxShadow: surfacePalette.cardShadow
                  }}
                >
                  {/* Left Segment: Amount / Quantity with solid color */}
                  <div
                    className="tv-pill-qty"
                    style={{
                      background: epColor,
                      color: '#ffffff',
                      fontSize: '12px',
                      fontWeight: 700,
                      padding: '0 8px',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      letterSpacing: '0.3px'
                    }}
                  >
                    {displayQty}
                  </div>

                  {/* Middle Segment: Unrealized PnL Tracking Value */}
                  <div
                    className="tv-pill-pnl"
                    title={`Unrealized P&L: ${formatPnL(pnl, currency)} (${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(2)}%)`}
                    style={{
                      padding: '0 10px',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: pnl < 0 ? surfacePalette.pnlNegativeColor : pnl > 0 ? surfacePalette.pnlPositiveColor : surfacePalette.pillNeutralText,
                      display: 'flex',
                      alignItems: 'center',
                      whiteSpace: 'nowrap',
                      fontVariantNumeric: 'tabular-nums',
                      letterSpacing: '0.15px'
                    }}
                  >
                    {formatPnL(pnl, currency)}
                  </div>

                  {/* Close Position Button [ ✕ ] */}
                  <button
                    type="button"
                    title="Close position"
                    onPointerDown={(e) => stopEvent(e)}
                    onClick={(e) => handleClose(e, position)}
                    className="tv-pill-close-btn"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '24px',
                      height: '100%',
                      border: 'none',
                      borderLeft: `1px solid ${surfacePalette.pillCloseDivider}`,
                      background: 'transparent',
                      color: isShort ? surfacePalette.reverseShortColor : surfacePalette.reverseLongColor,
                      cursor: 'pointer',
                      padding: 0,
                      outline: 'none',
                      transition: 'background 0.15s ease, color 0.15s ease'
                    }}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              </div>
            )}

            {/* ─── 2. STOP LOSS (SL) & 3. TAKE PROFIT (TP) BADGES ─── */}
            {effectiveSLY !== null && renderTargetBadge('sl', effectiveSLY, effectiveSLPrice)}
            {effectiveTPY !== null && renderTargetBadge('tp', effectiveTPY, effectiveTPPrice)}

            {/* ─── 4. Y-AXIS PRICE SCALE TAGS (All stay behind Live Price Label) ─── */}
            {([
              { kind: 'sl' as const, y: effectiveSLY, price: effectiveSLPrice, color: slColor },
              { kind: 'ep' as const, y: entryY, price: position.entryPrice, color: epColor },
              { kind: 'tp' as const, y: effectiveTPY, price: effectiveTPPrice, color: tpColor },
            ]).map((tag) => {
              if (tag.y === null) return null;
              const layerStyle = getAxisTagOcclusionStyle(tag.y, livePricePillSpan);
              const isLeftAxis = plotBounds.left > rightMargin && plotBounds.left >= 30;
              return (
                <div
                  key={`axis-tag-${tag.kind}-${position.id}`}
                  className={`tv-axis-tag tv-axis-tag-${tag.kind}`}
                  style={{
                    position: 'absolute',
                    ...(isLeftAxis
                      ? { left: 0, borderRadius: '0 2px 2px 0' }
                      : { right: 0, borderRadius: '2px 0 0 2px' }),
                    top: `${tag.y}px`,
                    height: '19px',
                    display: 'flex',
                    alignItems: 'center',
                    transform: 'translateY(-50%)',
                    background: tag.color,
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: 700,
                    lineHeight: 1,
                    padding: '0 5px',
                    pointerEvents: 'none',
                    zIndex: layerStyle.zIndex,
                    opacity: layerStyle.opacity,
                    clipPath: layerStyle.clipPath,
                    boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
                    transition: 'opacity 0.1s ease',
                  }}
                >
                  {formatPrice(tag.price)}
                </div>
              );
            })}
          </React.Fragment>
        );
      })}

      {/* ─── 4. CANDLE EXECUTION MARKERS (Clipped to visible candle plot box) ─── */}
      <div
        className="tv-execution-plot-clip"
        style={{
          position: 'absolute',
          left: `${plotBounds.left}px`,
          top: `${plotBounds.top}px`,
          width: `${plotWidth}px`,
          height: `${plotHeight}px`,
          overflow: 'hidden',
          pointerEvents: 'none',
          zIndex: 25,
        }}
      >
        {(() => {
          if (!executions || executions.length === 0) return null;

          const dataList = (chartInstance && typeof chartInstance.getDataList === 'function')
            ? chartInstance.getDataList()
            : [];

          // Infer bar interval from recent candle timestamps so future executions never clamp to the last candle (e.g. in Replay mode)
          let barStepMs = 0;
          if (dataList && dataList.length >= 2) {
            const gaps: number[] = [];
            for (let i = Math.max(1, dataList.length - 4); i < dataList.length; i++) {
              const diff = dataList[i].timestamp - dataList[i - 1].timestamp;
              if (Number.isFinite(diff) && diff > 0) gaps.push(diff);
            }
            if (gaps.length > 0) {
              barStepMs = Math.min(...gaps);
            }
          }

          // Helper to find candle for an execution timestamp within loaded/replayed bars
          const findCandleForExec = (timestamp: number) => {
            if (!dataList || dataList.length === 0) return null;
            const firstTs = dataList[0].timestamp;
            const lastTs = dataList[dataList.length - 1].timestamp;
            const lastEnd = barStepMs > 0 ? lastTs + barStepMs : lastTs + 1;
            if (timestamp < firstTs || timestamp >= lastEnd) {
              return null;
            }
            for (let i = dataList.length - 1; i >= 0; i--) {
              const curT = dataList[i].timestamp;
              const nextT = i < dataList.length - 1 ? dataList[i + 1].timestamp : lastEnd;
              if (timestamp >= curT && timestamp < nextT) {
                return { candle: dataList[i], index: i };
              }
            }
            return null;
          };

          // Pre-compute pixel coordinates and candle references for each execution in range
          const execsWithPos = executions.map(exec => {
            const candleInfo = findCandleForExec(exec.timestamp);
            if (!candleInfo) return null;
            let x = timestampToX(exec.timestamp);
            if (chartInstance && typeof chartInstance.convertToPixel === 'function') {
              try {
                const res = chartInstance.convertToPixel([{ dataIndex: candleInfo.index }], { paneId: 'candle_pane' });
                if (res && res[0] && Number.isFinite(res[0].x)) {
                  x = res[0].x;
                }
              } catch (e) {}
            }
            const y = priceToY(exec.price);
            if (x === null || y === null) return null;
            return {
              exec,
              x,
              y,
              candleInfo,
              candle: candleInfo.candle
            };
          }).filter((item): item is NonNullable<typeof item> => item !== null);

          // Group by (candleKey + side) to compute vertical stack offsets when multiple trades of same side are on same candle
          const stackCounters = new Map<string, number>();
          const execStackOffsets = new Map<string, number>();

          execsWithPos.forEach(({ exec, x, candleInfo }) => {
            const candleKey = candleInfo ? `c_${candleInfo.index}` : `x_${Math.round((x as number) / 8)}`;
            const groupKey = `${candleKey}_${exec.side}`;
            const currentCount = stackCounters.get(groupKey) ?? 0;
            execStackOffsets.set(exec.id, currentCount);
            stackCounters.set(groupKey, currentCount + 1);
          });

          const STACK_STEP = 5; // 5px offset: next arrow head sits slightly offset on existing arrow like stacked chevrons
          let hoveredTooltipProps: ExecutionMarkerTooltipProps | null = null;

          const markerNodes = execsWithPos.map(({ exec, x, y, candle, candleInfo }) => {
            const candleKey = candleInfo ? `c_${candleInfo.index}` : `x_${Math.round((x as number) / 8)}`;
            const groupKey = `${candleKey}_${exec.side}`;
            const isBuy = exec.side === 'buy';
            const isExit = exec.type === 'exit';
            const color = isBuy ? '#2962ff' : '#f23645';
            const isHovered = hoveredExecId === exec.id;
            const stackIndex = execStackOffsets.get(exec.id) ?? 0;
            const totalInStack = stackCounters.get(groupKey) ?? 1;

            // Trade Action Title:
            // Long position: Buy to Open (Entry) -> Sell to Close (Exit)
            // Short position (opposite trade): Sell to Open (Entry) -> Buy to Close (Exit)
            const actionTitle = isExit
              ? (isBuy ? 'Buy to Close' : 'Sell to Close')
              : (isBuy ? 'Buy to Open' : 'Sell to Open');

            // Link exit execution to entry execution to show both Open and Close timestamps
            let openTimestamp: number | null = null;
            if (isExit) {
              if (exec.linkedTradeId) {
                const linkedEntry = executions.find(e => e.type === 'entry' && e.linkedTradeId === exec.linkedTradeId);
                if (linkedEntry) {
                  openTimestamp = linkedEntry.timestamp;
                }
              }
              if (!openTimestamp) {
                const priorEntries = executions.filter(e => e.type === 'entry' && e.timestamp <= exec.timestamp);
                if (priorEntries.length > 0) {
                  openTimestamp = priorEntries[priorEntries.length - 1].timestamp;
                } else {
                  openTimestamp = exec.timestamp;
                }
              }
            } else {
              openTimestamp = exec.timestamp;
            }

            const closeTimestamp = isExit ? exec.timestamp : null;
            const durationSec = (isExit && openTimestamp && closeTimestamp)
              ? Math.max(0, Math.floor((closeTimestamp - openTimestamp) / 1000))
              : null;
            const durationStr = durationSec !== null
              ? (durationSec < 60 ? `${durationSec}s`
                : durationSec < 3600 ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
                : `${Math.floor(durationSec / 3600)}h ${Math.floor((durationSec % 3600) / 60)}m`)
              : null;

            let candleHighY: number | null = null;
            let candleLowY: number | null = null;
            if (candle) {
              if (candle.low !== undefined) candleLowY = priceToY(candle.low);
              if (candle.high !== undefined) candleHighY = priceToY(candle.high);
            }

            // Buy show on candle down (bottom pointing UP); Sell show on candle upside (top pointing DOWN)
            const baseArrowTop = isBuy
              ? (candleLowY !== null ? Math.max(y as number, candleLowY) : (y as number)) + 4
              : (candleHighY !== null ? Math.min(y as number, candleHighY) : (y as number)) - 4;

            const arrowTop = isBuy
              ? baseArrowTop + stackIndex * STACK_STEP
              : baseArrowTop - stackIndex * STACK_STEP;

            const localX = (x as number) - plotBounds.left;
            const localArrowTop = arrowTop - plotBounds.top;
            const stackTopY = isBuy
              ? baseArrowTop - plotBounds.top
              : baseArrowTop - (totalInStack - 1) * STACK_STEP - 16 - plotBounds.top;
            const stackBottomY = isBuy
              ? baseArrowTop + (totalInStack - 1) * STACK_STEP + 16 - plotBounds.top
              : baseArrowTop - plotBounds.top;

            if (
              isHovered &&
              localX >= -10 &&
              localX <= plotWidth + 10 &&
              stackBottomY >= -10 &&
              stackTopY <= plotHeight + 10
            ) {
              hoveredTooltipProps = {
                exec,
                isBuy,
                isExit,
                color,
                actionTitle,
                openTimestamp,
                closeTimestamp,
                durationStr,
                anchorX: localX,
                stackTopY,
                stackBottomY,
                plotWidth,
                plotHeight,
                formatPrice,
                formatTimestamp,
              };
            }

            return (
              <div
                key={`exec-${exec.id}`}
                className={`tv-execution-marker tv-exec-${exec.side} tv-exec-type-${isExit ? 'exit' : 'entry'}`}
                onMouseEnter={() => setHoveredExecId(exec.id)}
                onMouseLeave={() => setHoveredExecId(null)}
                style={{
                  position: 'absolute',
                  left: `${localX}px`,
                  top: `${localArrowTop}px`,
                  transform: isBuy ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  pointerEvents: 'auto',
                  zIndex: isHovered ? 100 : 25 + stackIndex
                }}
              >
                {/* Directional Arrow with Smooth Rounded Corners (Borderless, Compact Head) */}
                <div
                  className={`tv-exec-arrow tv-exec-arrow-${exec.side}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '14px',
                    height: '16px',
                    cursor: 'pointer',
                    transition: 'transform 0.15s cubic-bezier(0.16, 1, 0.3, 1), filter 0.15s ease',
                    transform: isHovered ? 'scale(1.25)' : 'scale(1)',
                    filter: isHovered
                      ? `drop-shadow(0 0 6px ${color}) drop-shadow(0 2px 6px rgba(0,0,0,0.9))`
                      : 'drop-shadow(0 1px 3px rgba(0,0,0,0.6))'
                  }}
                >
                  {isBuy ? (
                    // Upward pointing sleek arrow with compact head and smooth corners (no outline) - on candle down
                    <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
                      <path
                        d="M 6.3 2.2 C 6.6 1.6, 7.4 1.6, 7.7 2.2 L 11.2 6.6 C 11.7 7.2, 11.3 7.8, 10.5 7.8 L 8.6 7.8 Q 8.2 7.8, 8.2 8.3 L 8.2 14.2 C 8.2 14.8, 7.7 15.2, 7.0 15.2 C 6.3 15.2, 5.8 14.8, 5.8 14.2 L 5.8 8.3 Q 5.8 7.8, 5.4 7.8 L 3.5 7.8 C 2.7 7.8, 2.3 7.2, 2.8 6.6 Z"
                        fill={color}
                      />
                    </svg>
                  ) : (
                    // Downward pointing sleek arrow with compact head and smooth corners (no outline) - on candle upside
                    <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
                      <path
                        d="M 6.3 13.8 C 6.6 14.4, 7.4 14.4, 7.7 13.8 L 11.2 9.4 C 11.7 8.8, 11.3 8.2, 10.5 8.2 L 8.6 8.2 Q 8.2 8.2, 8.2 7.7 L 8.2 1.8 C 8.2 1.2, 7.7 0.8, 7.0 0.8 C 6.3 0.8, 5.8 1.2, 5.8 1.8 L 5.8 7.7 Q 5.8 8.2, 5.4 8.2 L 3.5 8.2 C 2.7 8.2, 2.3 8.8, 2.8 9.4 Z"
                        fill={color}
                      />
                    </svg>
                  )}
                </div>
              </div>
            );
          });

          return (
            <>
              {markerNodes}
              {hoveredTooltipProps && <ExecutionMarkerTooltip {...hoveredTooltipProps} />}
            </>
          );
        })()}
      </div>
    </div>
  );
};

export default TradingPositionOverlay;
