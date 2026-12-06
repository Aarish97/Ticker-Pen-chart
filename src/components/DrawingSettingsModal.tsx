import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import ColorStylePicker from './ColorStylePicker';
import CustomDropdown from './CustomDropdown';
import { TransparencySliderBar } from './TransparencySliderBar';
import { ToolbarAlertButton } from './ToolbarAlertButton';
import { useWheelNumberStep } from '../utils/useWheelNumberStep';
import type { DrawingOverlayData } from './DrawingDragToolbar';
import type { VwapSource, VwapVisibilityOptions } from '../tools/forecasting/anchored-vwap';
import type { BarsPatternMode } from '../tools/forecasting/bars-pattern';
import { computeVolumeProfileForSlice } from '../tools/forecasting/fixed-range-volume-profile';

const VWAP_CALC_MODE_OPTIONS = [
  { value: 'stdDev', label: 'Standard Deviation' },
  { value: 'percentage', label: 'Percentage' },
];

const VWAP_SOURCE_OPTIONS: Array<{ value: VwapSource; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'close', label: 'Close' },
  { value: 'volume', label: 'Volume' },
  { value: 'hl2', label: '(H + L)/2' },
  { value: 'hlc3', label: '(H + L + C)/3' },
  { value: 'ohlc4', label: '(O + H + L + C)/4' },
  { value: 'hlcc4', label: '(H + L + C + C)/4' },
];

const VP_ROWS_LAYOUT_OPTIONS = [
  { value: 'number-of-rows', label: 'Number of Rows' },
  { value: 'ticks-per-row', label: 'Ticks Per Row' },
];

const VP_VOLUME_MODE_OPTIONS = [
  { value: 'up-down', label: 'Up/Down' },
  { value: 'total', label: 'Total' },
  { value: 'delta', label: 'Delta' },
];

const VP_PLACEMENT_OPTIONS = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

const BARS_MODE_OPTIONS: Array<{ value: BarsPatternMode; label: string }> = [
  { value: 'bars', label: 'Bars' },
  { value: 'close', label: 'Line (Close)' },
  { value: 'open', label: 'Line (Open)' },
  { value: 'high', label: 'Line (High)' },
  { value: 'low', label: 'Line (Low)' },
  { value: 'hl2', label: 'Line (HL2)' },
  { value: 'hlc3', label: 'Line (HLC3)' },
  { value: 'ohlc4', label: 'Line (OHLC4)' },
];

const GANN_FAN_ANGLE_LABELS = ['8x1', '4x1', '3x1', '2x1', '1x1', '1x2', '1x3', '1x4', '1x8'] as const;

const GANN_BOX_LEVEL_PRESETS: Record<'standard' | 'quarters' | 'eighths' | 'fib', number[]> = {
  standard: [0, 0.25, 0.333, 0.5, 0.667, 0.75, 1],
  quarters: [0, 0.25, 0.5, 0.75, 1],
  eighths: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1],
  fib: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1],
};

const GANN_BOX_PRESET_OPTIONS = [
  { value: 'standard', label: 'Standard' },
  { value: 'quarters', label: 'Quarters (25%)' },
  { value: 'eighths', label: 'Eighths (12.5%)' },
  { value: 'fib', label: 'Fibonacci' },
];

const REG_SOURCE_OPTIONS: Array<{ value: VwapSource; label: string }> = [
  { value: 'close', label: 'Close' },
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'hl2', label: '(H + L)/2' },
  { value: 'hlc3', label: '(H + L + C)/3' },
  { value: 'ohlc4', label: '(O + H + L + C)/4' },
];

const DIMENSION_SYMBOL_OPTIONS = [
  { value: 'Δ', label: 'Delta (Δ)' },
  { value: '↕', label: 'Span (↕)' },
  { value: 'R:', label: 'Radius (R:)' },
  { value: 'none', label: 'None' },
  { value: '$', label: 'Dollar ($)' },
  { value: '€', label: 'Euro (€)' },
  { value: '£', label: 'Pound (£)' },
  { value: '₹', label: 'Rupee (₹)' },
];

const VP_LINE_ROWS = [
  { showKey: 'vpShowVah', colorKey: 'vpVahColor', styleKey: 'vpVahStyle', opKey: 'vpVahOpacity', label: 'VAH', defShow: false, defColor: '#787b86' },
  { showKey: 'vpShowVal', colorKey: 'vpValColor', styleKey: 'vpValStyle', opKey: 'vpValOpacity', label: 'VAL', defShow: false, defColor: '#787b86' },
  { showKey: 'vpShowPoc', colorKey: 'vpPocColor', styleKey: 'vpPocStyle', opKey: 'vpPocOpacity', label: 'POC', defShow: true, defColor: '#e0e3eb' },
  { showKey: 'vpShowDevelopingPoc', colorKey: 'vpDevelopingPocColor', styleKey: 'vpDevelopingPocStyle', opKey: 'vpDevelopingPocOpacity', label: 'Developing POC', defShow: false, defColor: '#787b86' },
  { showKey: 'vpShowDevelopingVa', colorKey: 'vpDevelopingVaColor', styleKey: 'vpDevelopingVaStyle', opKey: 'vpDevelopingVaOpacity', label: 'Developing VA', defShow: false, defColor: '#089981' },
] as const;

const VWAP_TIMEFRAME_ROWS: Array<{ key: keyof VwapVisibilityOptions; label: string }> = [
  { key: 'seconds', label: 'Seconds' },
  { key: 'minutes', label: 'Minutes' },
  { key: 'hours', label: 'Hours' },
  { key: 'days', label: 'Days' },
  { key: 'weeks', label: 'Weeks' },
  { key: 'months', label: 'Months' },
];

export const HexagonSettingIcon: React.FC<{ width?: number; height?: number }> = ({
  width = 16,
  height = 16,
}) => (
  <svg width={width} height={height} viewBox="0 0 33.136 28.412" style={{ pointerEvents: 'none', display: 'block' }}>
    <g id="Setting">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeMiterlimit="10"
        d="M22.77,14.206c0,3.426-2.777,6.203-6.203,6.203s-6.203-2.777-6.203-6.203s2.777-6.203,6.203-6.203S22.77,10.78,22.77,14.206z M21.22,14.206c0,2.569-2.083,4.652-4.652,4.652s-4.652-2.083-4.652-4.652s2.083-4.652,4.652-4.652S21.22,11.637,21.22,14.206z"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
        strokeMiterlimit="10"
        d="M8.039,0.25h17.057l7.753,13.956l-7.753,13.956H8.039L0.286,14.206L8.039,0.25z M2.054,14.206L8.97,1.801h15.227l6.9,12.405 l-6.9,12.405H8.97l-6.9-12.405H2.054z"
      />
    </g>
  </svg>
);

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let cleanHex = hex.replace('#', '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map((c) => c + c).join('');
  }
  const num = parseInt(cleanHex, 16);
  if (Number.isNaN(num)) return { r: 41, g: 98, b: 255 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function parseAlphaFromColor(color: string, fallback = 1): number {
  if (!color || color === 'transparent') return 0;
  const match = color.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)/i);
  if (match && match[1] !== undefined) {
    const a = parseFloat(match[1]);
    return Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : fallback;
  }
  return fallback;
}

function toRgbaColor(color: string, opacity: number): string {
  if (opacity <= 0 || color === 'transparent') return 'transparent';
  if (opacity >= 1) return color;
  const { r, g, b } = hexToRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function formatModalTitle(name: string): string {
  const lower = (name || '').toLowerCase();
  const titleMap: Record<string, string> = {
    'ghost-feed': 'Ghost Feed',
    ghostfeed: 'Ghost Feed',
    'bars-pattern': 'Bars Pattern',
    barspattern: 'Bars Pattern',
    sector: 'Sector',
    projection: 'Sector',
    'gann-box': 'Gann Box',
    gannbox: 'Gann Box',
    box: 'Gann Box',
    'gann-fan': 'Gann Fan',
    gannfan: 'Gann Fan',
    fan: 'Gann Fan',
    'gann-square': 'Gann Square',
    gannsquare: 'Gann Square',
    square: 'Gann Square',
    'price-range': 'Price Range',
    pricerange: 'Price Range',
    'date-range': 'Date Range',
    daterange: 'Date Range',
    'date-price-range': 'Date and Price Range',
    datepricerange: 'Date and Price Range',
    forecast: 'Forecast',
    'anchored-vwap': 'Anchored VWAP',
    anchoredvwap: 'Anchored VWAP',
    'fixed-range-volume-profile': 'FRVP',
    fixedrangevolumeprofile: 'FRVP',
    'anchored-volume-profile': 'Anchored Volume Profile',
    anchoredvolumeprofile: 'Anchored Volume Profile',
    'time-cycles': 'Time Cycles',
    timecycles: 'Time Cycles',
    'parallel-channel': 'Parallel Channel',
    parallelchannel: 'Parallel Channel',
    parallelstraightline: 'Parallel Channel',
    'flat-top-bottom': 'Flat Top/Bottom',
    flattopbottom: 'Flat Top/Bottom',
    'disjoint-channel': 'Disjoint Channel',
    disjointchannel: 'Disjoint Channel',
    'regression-trend': 'Regression Trend',
    regressiontrend: 'Regression Trend',
    'trend-line': 'Trend Line',
    trendline: 'Trend Line',
    'info-line': 'Info Line',
    infoline: 'Info Line',
    'trend-angle': 'Trend Angle',
    trendangle: 'Trend Angle',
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
    ray: 'Ray',
    arrow: 'Arrow',
    'extended-line': 'Extended Line',
    extendedline: 'Extended Line',
    rectangle: 'Rectangle',
    'rotated-rectangle': 'Rotated Rectangle',
    rotatedrectangle: 'Rotated Rectangle',
    circle: 'Circle',
    triangle: 'Triangle',
    ellipse: 'Ellipse',
    arc: 'Arc',
    path: 'Path',
    polyline: 'Polyline',
    curve: 'Curve',
    'double-curve': 'Double Curve',
    doublecurve: 'Double Curve',
    brush: 'Brush',
    highlighter: 'Highlighter',
    'arrow-mark-up': 'Arrow Mark Up',
    arrowmarkup: 'Arrow Mark Up',
    'arrow-mark-down': 'Arrow Mark Down',
    arrowmarkdown: 'Arrow Mark Down',
    'cyclic-lines': 'Cyclic Lines',
    cycliclines: 'Cyclic Lines',
    'sine-line': 'Sine Line',
    sineline: 'Sine Line',
    'xabcd-pattern': 'XABCD Pattern',
    xabcdpattern: 'XABCD Pattern',
    'cypher-pattern': 'Cypher Pattern',
    cypherpattern: 'Cypher Pattern',
    'abcd-pattern': 'ABCD Pattern',
    abcdpattern: 'ABCD Pattern',
    'triangle-pattern': 'Triangle Pattern',
    trianglepattern: 'Triangle Pattern',
    'three-drives-pattern': 'Three Drives Pattern',
    threedrivespattern: 'Three Drives Pattern',
    'head-and-shoulders': 'Head and Shoulders',
    headandshoulders: 'Head and Shoulders',
  };
  if (titleMap[lower]) return titleMap[lower];
  return (name || 'Drawing')
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function ModalCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}) {
  return (
    <label
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      tabIndex={0}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onChange(!checked);
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          onChange(!checked);
        }
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          width: '16px',
          height: '16px',
          borderRadius: '4px',
          border: checked ? '1px solid #2962ff' : '1px solid #4a4d57',
          backgroundColor: checked ? '#2962ff' : 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'all 0.15s ease',
          flexShrink: 0,
          boxSizing: 'border-box',
        }}
      >
        {checked && (
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none" style={{ display: 'block' }}>
            <path
              d="M1.5 4L4 6.5L8.5 1.5"
              stroke="#ffffff"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
      {label && (
        <span style={{ fontSize: '13px', color: '#d1d4dc', fontWeight: 500 }}>
          {label}
        </span>
      )}
    </label>
  );
}

function resolveBarTimestamp(
  dataList: Array<{ timestamp?: number }>,
  barIdx: number,
  fallback?: number
): number | undefined {
  if (!Array.isArray(dataList) || dataList.length === 0) return fallback;
  const idx = Math.max(0, Math.round(barIdx));
  if (idx < dataList.length) {
    return dataList[idx]?.timestamp ?? fallback;
  }
  const lastIdx = dataList.length - 1;
  const lastTs = Number(dataList[lastIdx]?.timestamp);
  if (!Number.isFinite(lastTs)) return fallback;
  const prevTs = dataList.length >= 2 ? Number(dataList[lastIdx - 1]?.timestamp) : NaN;
  const step = Number.isFinite(prevTs) && prevTs < lastTs ? lastTs - prevTs : 60_000;
  return Math.round(lastTs + (idx - lastIdx) * step);
}

function formatStepperValue(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '0';
  return decimals > 0 ? String(Number(value.toFixed(decimals))) : String(Math.round(value));
}

function NumericStepperInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  decimals = 0,
  width = 146,
  height = 28,
  testId,
  ariaLabel,
}: {
  value: number;
  onChange: (nextVal: number) => void;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  width?: number;
  height?: number;
  testId?: string;
  ariaLabel?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<string>(() => formatStepperValue(value, decimals));
  const wrapperRef = useRef<HTMLDivElement>(null);
  const liveDraftRef = useRef<string>(draft);
  liveDraftRef.current = draft;

  useEffect(() => {
    if (!focused) {
      const formatted = formatStepperValue(value, decimals);
      setDraft(formatted);
      liveDraftRef.current = formatted;
    }
  }, [value, decimals, focused]);

  const clampAndRound = (raw: number): number => {
    let next = raw;
    if (typeof min === 'number') next = Math.max(min, next);
    if (typeof max === 'number') next = Math.min(max, next);
    const factor = Math.pow(10, decimals);
    return decimals > 0 ? Math.round(next * factor) / factor : Math.round(next);
  };

  const commitValue = (nextRaw: number) => {
    if (!Number.isFinite(nextRaw)) return;
    const clamped = clampAndRound(nextRaw);
    const formatted = formatStepperValue(clamped, decimals);
    liveDraftRef.current = formatted;
    setDraft(formatted);
    onChange(clamped);
  };

  const stepBy = (delta: number) => {
    const parsedDraft = parseFloat(liveDraftRef.current);
    const base = Number.isFinite(parsedDraft) ? parsedDraft : value;
    commitValue(base + delta);
  };

  const stepByRef = useRef(stepBy);
  stepByRef.current = stepBy;
  const stepPropRef = useRef(step);
  stepPropRef.current = step;

  useWheelNumberStep(wrapperRef, (dir, shiftKey) => {
    const mult = shiftKey ? 5 : 1;
    stepByRef.current(dir * stepPropRef.current * mult);
  });

  const atMin = typeof min === 'number' && value <= min;
  const atMax = typeof max === 'number' && value >= max;

  const stepBtnStyle = (disabled: boolean, borderSide: 'left' | 'right'): React.CSSProperties => ({
    width: '26px',
    height: '100%',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    border: 'none',
    ...(borderSide === 'right'
      ? { borderRight: '1px solid rgba(255, 255, 255, 0.08)' }
      : { borderLeft: '1px solid rgba(255, 255, 255, 0.08)' }),
    color: disabled ? '#4a4d57' : '#b2b5be',
    fontSize: '14px',
    fontWeight: 500,
    lineHeight: 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
    padding: 0,
    outline: 'none',
    transition: 'background-color 0.12s ease, color 0.12s ease',
  });

  return (
    <div
      ref={wrapperRef}
      data-testid={testId ? `${testId}-wrapper` : undefined}
      title="Scroll wheel or click − / + to adjust"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        width: `${width}px`,
        height: `${height}px`,
        backgroundColor: '#131722',
        border: focused ? '1px solid #2962ff' : '1px solid #363a45',
        borderRadius: '4px',
        boxSizing: 'border-box',
        overflow: 'hidden',
        transition: 'border-color 0.15s ease',
      }}
    >
      <button
        type="button"
        disabled={atMin}
        data-testid={testId ? `${testId}-dec` : undefined}
        aria-label={ariaLabel ? `Decrease ${ariaLabel}` : 'Decrease value'}
        onClick={(e) => {
          e.stopPropagation();
          if (!atMin) stepBy(-step);
        }}
        onMouseEnter={(e) => {
          if (!atMin) {
            e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
            e.currentTarget.style.color = '#ffffff';
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
          e.currentTarget.style.color = atMin ? '#4a4d57' : '#b2b5be';
        }}
        style={stepBtnStyle(atMin, 'right')}
      >
        −
      </button>
      <input
        type="text"
        inputMode={decimals > 0 ? 'decimal' : 'numeric'}
        data-testid={testId}
        aria-label={ariaLabel}
        value={draft}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseFloat(draft);
          if (Number.isFinite(parsed)) {
            commitValue(parsed);
          } else {
            setDraft(formatStepperValue(value, decimals));
          }
        }}
        onChange={(e) => {
          const nextText = e.target.value;
          if (!/^-?\d*\.?\d*$/.test(nextText)) return;
          setDraft(nextText);
          const parsed = parseFloat(nextText);
          if (Number.isFinite(parsed)) {
            const withinMin = typeof min !== 'number' || parsed >= min;
            const withinMax = typeof max !== 'number' || parsed <= max;
            if (withinMin && withinMax) {
              const factor = Math.pow(10, decimals);
              const rounded = decimals > 0 ? Math.round(parsed * factor) / factor : Math.round(parsed);
              onChange(rounded);
            }
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            stepBy(step);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            stepBy(-step);
          } else if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        style={{
          flex: 1,
          minWidth: 0,
          height: '100%',
          backgroundColor: 'transparent',
          border: 'none',
          color: '#d1d4dc',
          fontSize: '13px',
          fontFamily: "'Rubik', sans-serif",
          textAlign: 'center',
          padding: '0 4px',
          outline: 'none',
          boxSizing: 'border-box',
        }}
      />
      <button
        type="button"
        disabled={atMax}
        data-testid={testId ? `${testId}-inc` : undefined}
        aria-label={ariaLabel ? `Increase ${ariaLabel}` : 'Increase value'}
        onClick={(e) => {
          e.stopPropagation();
          if (!atMax) stepBy(step);
        }}
        onMouseEnter={(e) => {
          if (!atMax) {
            e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
            e.currentTarget.style.color = '#ffffff';
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
          e.currentTarget.style.color = atMax ? '#4a4d57' : '#b2b5be';
        }}
        style={stepBtnStyle(atMax, 'left')}
      >
        +
      </button>
    </div>
  );
}

function renderPointCoordinatesSection(
  pts: Array<{ timestamp?: number; dataIndex?: number; value?: number }>,
  onApply: (updates: Partial<DrawingOverlayData>) => void,
  options: { prefix: string; exactIndices?: number[] }
) {
  const updatePointCoord = (coordIdx: number, field: 'bar' | 'price', nextVal: number) => {
    if (!Number.isFinite(nextVal)) return;
    const chart = (window as any).__active_chart_instance__;
    const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : [];
    const nextPts = pts.map((p) => ({ ...p }));
    while (nextPts.length <= coordIdx) {
      nextPts.push({ dataIndex: 0, value: 0 });
    }
    if (field === 'bar') {
      const nextIdx = Math.max(0, Math.round(nextVal));
      nextPts[coordIdx] = {
        ...nextPts[coordIdx],
        dataIndex: nextIdx,
        timestamp: resolveBarTimestamp(dataList, nextIdx, nextPts[coordIdx]?.timestamp),
      };
    } else {
      nextPts[coordIdx] = {
        ...nextPts[coordIdx],
        value: nextVal,
      };
    }
    onApply({ points: nextPts });
  };

  if (pts.length === 0) {
    return (
      <span style={{ fontSize: '12px', color: '#787b86' }}>
        No anchor coordinates recorded for this drawing.
      </span>
    );
  }

  const indices =
    options.exactIndices ??
    (pts.length > 8 ? [0, pts.length - 1] : pts.map((_, i) => i));
  const samplePrice = Math.abs(Number(pts[0]?.value ?? 100)) || 100;
  const priceDecimals = samplePrice >= 100 ? 2 : samplePrice >= 1 ? 3 : 4;
  const priceStep = samplePrice >= 100 ? 1 : samplePrice >= 1 ? 0.1 : 0.001;

  return (
    <>
      {indices.map((ptIdx, displayOrder) => {
        const displayNum = pts.length > 8 ? (displayOrder === 0 ? 'Start' : 'End') : `#${ptIdx + 1}`;
        return (
          <React.Fragment key={ptIdx}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '13px', color: '#d1d4dc' }}>{`${displayNum} (bar)`}</span>
              <NumericStepperInput
                testId={`${options.prefix}-coord-bar-${displayOrder}`}
                ariaLabel={`${displayNum} bar`}
                value={Math.round(Number(pts[ptIdx]?.dataIndex ?? 0))}
                min={0}
                step={1}
                width={146}
                onChange={(val) => updatePointCoord(ptIdx, 'bar', val)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '13px', color: '#d1d4dc' }}>{`${displayNum} (price)`}</span>
              <NumericStepperInput
                testId={`${options.prefix}-coord-price-${displayOrder}`}
                ariaLabel={`${displayNum} price`}
                value={Number(pts[ptIdx]?.value ?? 0)}
                step={priceStep}
                decimals={priceDecimals}
                width={146}
                onChange={(val) => updatePointCoord(ptIdx, 'price', val)}
              />
            </div>
          </React.Fragment>
        );
      })}
    </>
  );
}

function renderDimensionControlsSection(
  drawing: DrawingOverlayData,
  onApply: (updates: Partial<DrawingOverlayData>) => void,
  isCircle: boolean
) {
  return (
    <>
      <ModalCheckbox
        label="Show Dimensions"
        checked={drawing.shapeShowDimensions ?? false}
        onChange={(c) => onApply({ shapeShowDimensions: c })}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Dimension Symbol</span>
        <div data-testid="dimension-symbol-dropdown">
          <CustomDropdown
            value={drawing.dimensionSymbol ?? (isCircle ? 'R:' : 'Δ')}
            options={DIMENSION_SYMBOL_OPTIONS}
            onChange={(val) => onApply({ dimensionSymbol: val, shapeShowDimensions: true })}
            width={146}
            height={28}
          />
        </div>
      </div>
      <ModalCheckbox
        label="Dimension % Change"
        checked={drawing.lineShowPercentChange ?? false}
        onChange={(c) => onApply({ lineShowPercentChange: c })}
      />
      <ModalCheckbox
        label="Dimension Bars"
        checked={drawing.lineShowBars ?? false}
        onChange={(c) => onApply({ lineShowBars: c })}
      />
    </>
  );
}

function renderCustomTextFieldRow(
  drawing: DrawingOverlayData,
  onApply: (updates: Partial<DrawingOverlayData>) => void,
  options?: {
    showTextInput?: boolean;
    showHAlign?: boolean;
    showVAlign?: boolean;
    defaultVAlign?: 'top' | 'middle' | 'bottom';
  }
) {
  const showTextInput = options?.showTextInput !== false;
  const showBox = drawing.labelShowBox ?? true;
  const showFill = drawing.labelShowFill ?? true;
  const showBorder = drawing.labelShowBorder ?? true;
  const boldActive = drawing.labelBold ?? true;
  const italicActive = drawing.labelItalic ?? false;
  const smallPillStyle = (active: boolean): React.CSSProperties => ({
    flex: 1,
    height: '24px',
    borderRadius: '4px',
    border: active ? '1px solid #2962ff' : '1px solid #2a2e39',
    backgroundColor: active ? 'rgba(41, 98, 255, 0.16)' : '#161922',
    color: active ? '#2979ff' : '#d1d4dc',
    fontSize: '11px',
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    outline: 'none',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '8px' }}>
      {showTextInput && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <ModalCheckbox
            label="Text"
            checked={drawing.lineShowLabel ?? true}
            onChange={(c) => onApply({ lineShowLabel: c })}
          />
          <input
            type="text"
            data-testid="tool-label-text-input"
            placeholder="Add text..."
            value={drawing.lineLabelText ?? ''}
            onChange={(e) => onApply({ lineLabelText: e.target.value, lineShowLabel: true })}
            style={{
              width: '146px',
              height: '28px',
              backgroundColor: '#131722',
              border: '1px solid #363a45',
              borderRadius: '4px',
              color: '#d1d4dc',
              fontSize: '12px',
              fontFamily: "'Rubik', sans-serif",
              padding: '0 8px',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <ModalCheckbox
          label="Outer Box"
          checked={showBox}
          onChange={(c) => onApply({ labelShowBox: c })}
        />
        <span style={{ fontSize: '11px', color: '#787b86' }}>
          {showBox ? 'Box enabled' : 'No outer box'}
        </span>
      </div>

      {showBox && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <ModalCheckbox
              label="Box Fill"
              checked={showFill}
              onChange={(c) => onApply({ labelShowFill: c })}
            />
            <div data-testid="label-fill-color-picker">
              <ColorStylePicker
                color={drawing.labelBgColor && drawing.labelBgColor !== 'transparent' ? drawing.labelBgColor : '#131722'}
                opacity={drawing.labelBgColor ? parseAlphaFromColor(drawing.labelBgColor, 1) : 0.88}
                style="solid"
                isFillColorPicker={true}
                hideStyleSelector={true}
                onChange={(newColor, newOpacity) => {
                  const transparent = newOpacity === 0 || newColor === 'transparent';
                  onApply({
                    labelBgColor: transparent ? 'transparent' : toRgbaColor(newColor, newOpacity),
                    labelShowFill: !transparent,
                    labelShowBox: true,
                  });
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <ModalCheckbox
              label="Box Outline"
              checked={showBorder}
              onChange={(c) => onApply({ labelShowBorder: c })}
            />
            <div data-testid="label-outline-color-picker">
              <ColorStylePicker
                color={
                  drawing.labelBorderColor && drawing.labelBorderColor !== 'transparent'
                    ? drawing.labelBorderColor
                    : drawing.lineColor || '#2962ff'
                }
                opacity={drawing.labelBorderColor ? parseAlphaFromColor(drawing.labelBorderColor, 1) : 1}
                style="solid"
                isBorderColorPicker={true}
                hideStyleSelector={true}
                onChange={(newColor, newOpacity) => {
                  const transparent = newOpacity === 0 || newColor === 'transparent';
                  onApply({
                    labelBorderColor: transparent ? 'transparent' : toRgbaColor(newColor, newOpacity),
                    labelShowBorder: !transparent,
                    labelShowBox: true,
                  });
                }}
              />
            </div>
          </div>
        </>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Text Style</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <div data-testid="label-text-color-picker" title="Text Color">
            <ColorStylePicker
              color={drawing.labelTextColor || '#ffffff'}
              opacity={drawing.labelTextColor ? parseAlphaFromColor(drawing.labelTextColor, 1) : 1}
              style="solid"
              isTextColorPicker={true}
              hideStyleSelector={true}
              onChange={(newColor, newOpacity) => {
                onApply({
                  labelTextColor: newOpacity === 0 || newColor === 'transparent' ? '#ffffff' : toRgbaColor(newColor, newOpacity),
                });
              }}
            />
          </div>
          <button
            type="button"
            data-testid="label-bold-btn"
            title="Bold"
            onClick={() => onApply({ labelBold: !boldActive })}
            style={{ ...smallPillStyle(boldActive), flex: 'none', width: '26px', height: '28px', fontWeight: 700 }}
          >
            B
          </button>
          <button
            type="button"
            data-testid="label-italic-btn"
            title="Italic"
            onClick={() => onApply({ labelItalic: !italicActive })}
            style={{ ...smallPillStyle(italicActive), flex: 'none', width: '26px', height: '28px', fontStyle: 'italic' }}
          >
            I
          </button>
          <NumericStepperInput
            testId="label-font-size-input"
            ariaLabel="Label Font Size"
            value={drawing.labelFontSize ?? 11}
            min={8}
            max={32}
            step={1}
            width={88}
            height={28}
            onChange={(val) => onApply({ labelFontSize: val })}
          />
        </div>
      </div>

      {options?.showHAlign && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Text Alignment</span>
          <div style={{ display: 'flex', gap: '4px', width: '146px' }}>
            {(['left', 'center', 'right'] as const).map((align) => (
              <button
                key={align}
                type="button"
                data-testid={`label-align-${align}`}
                onClick={() => onApply({ lineLabelAlign: align })}
                style={smallPillStyle((drawing.lineLabelAlign ?? 'center') === align)}
              >
                {align.charAt(0).toUpperCase() + align.slice(1)}
              </button>
            ))}
          </div>
        </div>
      )}

      {options?.showVAlign && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Text Position</span>
          <div style={{ display: 'flex', gap: '4px', width: '146px' }}>
            {(['top', 'middle', 'bottom'] as const).map((valign) => (
              <button
                key={valign}
                type="button"
                data-testid={`label-valign-${valign}`}
                onClick={() => onApply({ lineLabelVAlign: valign })}
                style={smallPillStyle((drawing.lineLabelVAlign ?? options.defaultVAlign ?? 'top') === valign)}
              >
                {valign.charAt(0).toUpperCase() + valign.slice(1)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const MODAL_WIDTH = 390;

export interface DrawingSettingsModalProps {
  drawing: DrawingOverlayData;
  onApply: (updates: Partial<DrawingOverlayData>) => void;
  onConfirm: () => void;
  onCancel: () => void;
  onDefaults: () => void;
}

export const DrawingSettingsModal: React.FC<DrawingSettingsModalProps> = ({
  drawing,
  onApply,
  onConfirm,
  onCancel,
  onDefaults,
}) => {
  const [modalPos, setModalPos] = useState<{ x: number; y: number }>(() => ({
    x: Math.max(10, Math.round(window.innerWidth / 2 - MODAL_WIDTH / 2)),
    y: Math.max(10, Math.round(window.innerHeight / 2 - 220)),
  }));
  const [isDragging, setIsDragging] = useState(false);
  const [vwapTab, setVwapTab] = useState<'inputs' | 'style' | 'coordinates' | 'visibility'>('inputs');
  const [vpTab, setVpTab] = useState<'inputs' | 'style' | 'coordinates' | 'visibility'>('inputs');
  const [barsTab, setBarsTab] = useState<'style' | 'coordinates' | 'visibility'>('style');
  const [ghostTab, setGhostTab] = useState<'settings' | 'coordinates' | 'visibility'>('settings');
  const [toolTab, setToolTab] = useState<'style' | 'coordinates' | 'visibility'>('style');
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const modalBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVwapTab('inputs');
    setVpTab('inputs');
    setBarsTab('style');
    setGhostTab('settings');
    setToolTab('style');
  }, [drawing.overlayId]);

  useLayoutEffect(() => {
    const boxEl = modalBoxRef.current;
    if (!boxEl || isDragging) return;
    const boxH = boxEl.offsetHeight;
    if (!boxH) return;
    const maxAllowedY = Math.max(12, window.innerHeight - boxH - 16);
    setModalPos((prev) => {
      if (prev.y <= maxAllowedY) return prev;
      return {
        x: prev.x,
        y: Math.max(12, Math.round((window.innerHeight - boxH) / 2)),
      };
    });
  }, [drawing.overlayId, toolTab, vwapTab, vpTab, barsTab, ghostTab, drawing.labelShowBox, isDragging]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onCancel]);

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: MouseEvent) => {
      const boxH = modalBoxRef.current?.offsetHeight || 420;
      setModalPos({
        x: Math.max(10, Math.min(window.innerWidth - MODAL_WIDTH - 10, e.clientX - dragOffsetRef.current.dx)),
        y: Math.max(10, Math.min(window.innerHeight - boxH - 10, e.clientY - dragOffsetRef.current.dy)),
      });
    };
    const handleUp = () => setIsDragging(false);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isDragging]);

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement)?.closest('button')) return;
    dragOffsetRef.current = {
      dx: e.clientX - modalPos.x,
      dy: e.clientY - modalPos.y,
    };
    setIsDragging(true);
    e.preventDefault();
  };

  const lowerName = (drawing.overlayName || '').toLowerCase();
  const isGhostFeed = drawing.category === 'ghost-feed';
  const isBarsPattern = lowerName === 'bars-pattern' || lowerName === 'barspattern';
  const isSectorTool = lowerName === 'sector' || lowerName === 'projection';
  const isGannBox = lowerName === 'gann-box' || lowerName === 'gannbox' || lowerName === 'box';
  const isGannFan = lowerName === 'gann-fan' || lowerName === 'gannfan' || lowerName === 'fan';
  const isGannSquare = lowerName === 'gann-square' || lowerName === 'gannsquare' || lowerName === 'square';
  const isPriceRange = lowerName === 'price-range' || lowerName === 'pricerange';
  const isDateRange = lowerName === 'date-range' || lowerName === 'daterange';
  const isDatePriceRange = lowerName === 'date-price-range' || lowerName === 'datepricerange';
  const isForecastTool = lowerName === 'forecast';
  const isAnchoredVwap = lowerName === 'anchored-vwap' || lowerName === 'anchoredvwap';
  const isFixedRangeProfile = lowerName === 'fixed-range-volume-profile' || lowerName === 'fixedrangevolumeprofile';
  const isAnchoredProfile = lowerName === 'anchored-volume-profile' || lowerName === 'anchoredvolumeprofile';
  const isVolumeProfile = drawing.category === 'volume-profile' || isFixedRangeProfile || isAnchoredProfile;
  const isTimeCycles = lowerName === 'time-cycles' || lowerName === 'timecycles';
  const isCyclicLines = lowerName === 'cyclic-lines' || lowerName === 'cycliclines';
  const isSineLine = lowerName === 'sine-line' || lowerName === 'sineline';
  const isParallelOrDisjointChannel =
    lowerName === 'parallel-channel' || lowerName === 'parallelchannel' || lowerName === 'parallelstraightline' ||
    lowerName === 'disjoint-channel' || lowerName === 'disjointchannel';
  const isFlatTopBottom = lowerName === 'flat-top-bottom' || lowerName === 'flattopbottom';
  const isRegression = lowerName === 'regression-trend' || lowerName === 'regressiontrend';
  const isTrendLineTool = lowerName === 'trend-line' || lowerName === 'trendline';
  const isRayTool = lowerName === 'ray';
  const isExtendedLineTool = lowerName === 'extended-line' || lowerName === 'extendedline';
  const isArrowTool = lowerName === 'arrow';
  const isInfoLineTool = lowerName === 'info-line' || lowerName === 'infoline';
  const isTrendAngleTool = lowerName === 'trend-angle' || lowerName === 'trendangle';
  const isHorizontalLineOnly = lowerName === 'horizontal-line' || lowerName === 'horizontalline' || lowerName === 'horizontalstraightline';
  const isHorizontalRayTool = lowerName === 'horizontal-ray' || lowerName === 'horizontalray' || lowerName === 'horizontalrayline';
  const isVerticalLineTool = lowerName === 'vertical-line' || lowerName === 'verticalline' || lowerName === 'verticalstraightline';
  const isCrossLineTool = lowerName === 'cross-line' || lowerName === 'crossline';
  const isRectangleTool = lowerName === 'rectangle';
  const isRotatedRectangleTool = lowerName === 'rotated-rectangle' || lowerName === 'rotatedrectangle';
  const isCircleTool = lowerName === 'circle';
  const isEllipseTool = lowerName === 'ellipse';
  const isTriangleTool = lowerName === 'triangle';
  const isArcTool = lowerName === 'arc';
  const isPolylineTool = lowerName === 'polyline';
  const isPathTool = lowerName === 'path';
  const isCurveTool = lowerName === 'curve' || lowerName === 'double-curve' || lowerName === 'doublecurve';
  const isBrushTool = lowerName === 'brush';
  const isHighlighterTool = lowerName === 'highlighter';
  const isArrowMarkTool =
    lowerName === 'arrow-mark-up' || lowerName === 'arrowmarkup' ||
    lowerName === 'arrow-mark-down' || lowerName === 'arrowmarkdown';
  const isPatternTool =
    lowerName === 'xabcd-pattern' || lowerName === 'xabcdpattern' ||
    lowerName === 'cypher-pattern' || lowerName === 'cypherpattern' ||
    lowerName === 'abcd-pattern' || lowerName === 'abcdpattern' ||
    lowerName === 'triangle-pattern' || lowerName === 'trianglepattern' ||
    lowerName === 'three-drives-pattern' || lowerName === 'threedrivespattern' ||
    lowerName === 'head-and-shoulders' || lowerName === 'headandshoulders';
  const hasPatternRatios =
    lowerName === 'xabcd-pattern' || lowerName === 'xabcdpattern' ||
    lowerName === 'cypher-pattern' || lowerName === 'cypherpattern' ||
    lowerName === 'abcd-pattern' || lowerName === 'abcdpattern' ||
    lowerName === 'three-drives-pattern' || lowerName === 'threedrivespattern';
  const hasPatternFill =
    lowerName === 'xabcd-pattern' || lowerName === 'xabcdpattern' ||
    lowerName === 'cypher-pattern' || lowerName === 'cypherpattern' ||
    lowerName === 'triangle-pattern' || lowerName === 'trianglepattern' ||
    lowerName === 'head-and-shoulders' || lowerName === 'headandshoulders';

  const hasStandardFillSection =
    isSectorTool || isGannBox || isGannSquare || isPriceRange || isDateRange ||
    isDatePriceRange || isForecastTool || isTimeCycles || isParallelOrDisjointChannel ||
    isFlatTopBottom || hasPatternFill || isRectangleTool || isRotatedRectangleTool ||
    isCircleTool || isEllipseTool || isTriangleTool || isArcTool ||
    (isPolylineTool && (drawing.polyClosed ?? false)) ||
    (isPathTool && (drawing.pathClosed ?? false));

  const fillDisplayColor = drawing.fillColor === 'auto'
    ? drawing.lineColor
    : (drawing.fillColor || 'transparent');

  const panelTestId = isGhostFeed
    ? 'ghost-feed-settings-panel'
    : isPatternTool
    ? 'pattern-settings-panel'
    : 'tool-settings-panel';

  const pillBtnStyle = (active: boolean) => ({
    flex: 1,
    height: '24px',
    borderRadius: '4px',
    border: active ? '1px solid #2962ff' : '1px solid #2a2e39',
    backgroundColor: active ? 'rgba(41, 98, 255, 0.16)' : '#161922',
    color: active ? '#2979ff' : '#d1d4dc',
    fontSize: '11px',
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    outline: 'none',
    padding: '0 6px',
  } as React.CSSProperties);

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        zIndex: 200000,
        userSelect: 'none',
        pointerEvents: 'auto',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onCancel();
      }}
    >
      <div
        ref={modalBoxRef}
        className="settings-modal-box"
        data-testid={panelTestId}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: `${modalPos.x}px`,
          top: `${modalPos.y}px`,
          width: `${MODAL_WIDTH}px`,
          maxHeight: '86vh',
          backgroundColor: '#161720',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '12px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.75)',
          color: '#d1d4dc',
          fontFamily: "'Rubik', sans-serif",
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header (Matches Fib Retracement & Position Settings Modals) */}
        <div
          onMouseDown={handleHeaderMouseDown}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: '#11131a',
            cursor: 'move',
            userSelect: 'none',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: '15px', color: '#ffffff', letterSpacing: '0.3px' }}>
            {formatModalTitle(drawing.overlayName)}
          </span>
          <button
            data-testid="tool-settings-close-btn"
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
            title="Close"
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#868993',
              cursor: 'pointer',
              borderRadius: '6px',
              width: '28px',
              height: '28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              outline: 'none',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = '#ffffff';
              e.currentTarget.style.backgroundColor = 'rgba(242, 54, 69, 0.2)';
              e.currentTarget.style.borderColor = 'rgba(242, 54, 69, 0.4)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = '#868993';
              e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.08)';
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            backgroundColor: '#101217',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            padding: '0 12px',
          }}
        >
          {(isAnchoredVwap
            ? ([
                { id: 'inputs', label: 'Inputs' },
                { id: 'style', label: 'Style' },
                { id: 'coordinates', label: 'Coordinates' },
                { id: 'visibility', label: 'Visibility' },
              ] as const)
            : isVolumeProfile
            ? ([
                { id: 'inputs', label: 'Inputs' },
                { id: 'style', label: 'Style' },
                { id: 'coordinates', label: 'Coordinates' },
                { id: 'visibility', label: 'Visibility' },
              ] as const)
            : isBarsPattern
            ? ([
                { id: 'style', label: 'Style' },
                { id: 'coordinates', label: 'Coordinates' },
                { id: 'visibility', label: 'Visibility' },
              ] as const)
            : isGhostFeed
            ? ([
                { id: 'settings', label: 'Settings' },
                { id: 'coordinates', label: 'Coordinates' },
                { id: 'visibility', label: 'Visibility' },
              ] as const)
            : ([
                { id: 'style', label: 'Style' },
                { id: 'coordinates', label: 'Coordinates' },
                { id: 'visibility', label: 'Visibility' },
              ] as const)
          ).map((tab) => {
            const active = isAnchoredVwap
              ? vwapTab === tab.id
              : isVolumeProfile
              ? vpTab === tab.id
              : isBarsPattern
              ? barsTab === tab.id
              : isGhostFeed
              ? ghostTab === tab.id
              : toolTab === tab.id;
            const prefix = isAnchoredVwap
              ? 'vwap'
              : isVolumeProfile
              ? 'vp'
              : isBarsPattern
              ? 'bars'
              : isGhostFeed
              ? 'ghost'
              : 'tool';
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`${prefix}-tab-${tab.id}`}
                onClick={() => {
                  if (isAnchoredVwap) setVwapTab(tab.id as 'inputs' | 'style' | 'coordinates' | 'visibility');
                  else if (isVolumeProfile) setVpTab(tab.id as 'inputs' | 'style' | 'coordinates' | 'visibility');
                  else if (isBarsPattern) setBarsTab(tab.id as 'style' | 'coordinates' | 'visibility');
                  else if (isGhostFeed) setGhostTab(tab.id as 'settings' | 'coordinates' | 'visibility');
                  else setToolTab(tab.id as 'style' | 'coordinates' | 'visibility');
                }}
                style={{
                  padding: '9px 14px',
                  background: active ? 'rgba(41, 98, 255, 0.08)' : 'transparent',
                  border: 'none',
                  borderBottom: active ? '2px solid #2962ff' : '2px solid transparent',
                  color: active ? '#2962ff' : '#868993',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: active ? 600 : 500,
                  transition: 'all 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Modal Body */}
        <div
          style={{
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            overflowY: 'auto',
            backgroundColor: '#161720',
          }}
        >
          {/* Ghost Feed Body */}
          {isGhostFeed && ghostTab === 'settings' && (
            <>
              <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.07em', color: '#787b86' }}>
                INPUTS
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Avg HL (ticks)</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <NumericStepperInput
                    testId="ghost-avg-hl-input"
                    ariaLabel="Avg HL (ticks)"
                    value={drawing.ghostAvgHl !== undefined ? drawing.ghostAvgHl : (drawing.ghostAutoAvgHl ?? 100)}
                    min={1}
                    step={1}
                    width={108}
                    onChange={(val) => onApply({ ghostAvgHl: val })}
                  />
                  <button
                    data-testid="ghost-avg-hl-auto"
                    onClick={() => onApply({ ghostAvgHl: undefined })}
                    title="Use automatic Avg HL"
                    style={{
                      height: '28px',
                      padding: '0 8px',
                      borderRadius: '4px',
                      border: drawing.ghostAvgHl === undefined ? '1px solid #2962ff' : '1px solid #2a2e39',
                      backgroundColor: drawing.ghostAvgHl === undefined ? 'rgba(41, 98, 255, 0.16)' : '#161922',
                      color: drawing.ghostAvgHl === undefined ? '#2979ff' : '#868993',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Auto
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Variance (ticks)</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <NumericStepperInput
                    testId="ghost-variance-input"
                    ariaLabel="Variance (ticks)"
                    value={drawing.ghostVariance !== undefined ? drawing.ghostVariance : (drawing.ghostAutoVariance ?? 72)}
                    min={0}
                    step={1}
                    width={108}
                    onChange={(val) => onApply({ ghostVariance: val })}
                  />
                  <button
                    data-testid="ghost-variance-auto"
                    onClick={() => onApply({ ghostVariance: undefined })}
                    title="Use automatic variance"
                    style={{
                      height: '28px',
                      padding: '0 8px',
                      borderRadius: '4px',
                      border: drawing.ghostVariance === undefined ? '1px solid #2962ff' : '1px solid #2a2e39',
                      backgroundColor: drawing.ghostVariance === undefined ? 'rgba(41, 98, 255, 0.16)' : '#161922',
                      color: drawing.ghostVariance === undefined ? '#2979ff' : '#868993',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Auto
                  </button>
                </div>
              </div>

              <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px', fontSize: '10px', fontWeight: 700, letterSpacing: '0.07em', color: '#787b86' }}>
                STYLE
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Candles (Up / Down)</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ColorStylePicker
                    color={drawing.ghostUpColor || '#089981'}
                    opacity={Math.max(0.05, (100 - (drawing.ghostTransparency ?? 55)) / 100)}
                    style="solid"
                    hideStyleSelector={true}
                    onChange={(newColor, newOpacity) => {
                      const curA = Math.max(0.05, (100 - (drawing.ghostTransparency ?? 55)) / 100);
                      const updates: Partial<DrawingOverlayData> = { ghostUpColor: newColor };
                      if (newColor !== 'transparent' && Math.abs(newOpacity - curA) > 0.02) {
                        updates.ghostTransparency = Math.max(0, Math.min(95, Math.round((1 - newOpacity) * 100)));
                      }
                      onApply(updates);
                    }}
                  />
                  <ColorStylePicker
                    color={drawing.ghostDownColor || '#f23645'}
                    opacity={Math.max(0.05, (100 - (drawing.ghostTransparency ?? 55)) / 100)}
                    style="solid"
                    hideStyleSelector={true}
                    onChange={(newColor, newOpacity) => {
                      const curA = Math.max(0.05, (100 - (drawing.ghostTransparency ?? 55)) / 100);
                      const updates: Partial<DrawingOverlayData> = { ghostDownColor: newColor };
                      if (newColor !== 'transparent' && Math.abs(newOpacity - curA) > 0.02) {
                        updates.ghostTransparency = Math.max(0, Math.min(95, Math.round((1 - newOpacity) * 100)));
                      }
                      onApply(updates);
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Transparency</span>
                <TransparencySliderBar
                  testId="ghost-transparency-slider"
                  mode="transparency"
                  min={0}
                  max={95}
                  step={5}
                  color={drawing.ghostUpColor || '#089981'}
                  isLight={false}
                  width={175}
                  value={drawing.ghostTransparency ?? 55}
                  onChange={(val) => onApply({ ghostTransparency: val })}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '2px' }}>
                <ModalCheckbox
                  label="Show Wicks"
                  checked={drawing.ghostShowWicks ?? true}
                  onChange={(checked) => onApply({ ghostShowWicks: checked })}
                />
                <ModalCheckbox
                  label="Show Borders"
                  checked={drawing.ghostShowBorders ?? true}
                  onChange={(checked) => onApply({ ghostShowBorders: checked })}
                />
                <ModalCheckbox
                  label="Show Guide Line"
                  checked={drawing.ghostShowGuideLine ?? true}
                  onChange={(checked) => onApply({ ghostShowGuideLine: checked })}
                />
              </div>
            </>
          )}

          {/* Anchored VWAP Body (Inputs | Style | Visibility) */}
          {isAnchoredVwap && vwapTab === 'inputs' && (
            <>
              <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.07em', color: '#787b86' }}>
                BANDS SETTINGS
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Bands Calculation Mode</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div data-testid="vwap-calc-mode-dropdown">
                    <CustomDropdown
                      value={drawing.vwapCalcMode ?? 'stdDev'}
                      options={VWAP_CALC_MODE_OPTIONS}
                      onChange={(val) => onApply({ vwapCalcMode: val })}
                      width={146}
                      height={28}
                    />
                  </div>
                  <span
                    title="Standard Deviation computes cumulative volume-weighted σ from the anchor. Percentage offsets VWAP by a fixed %."
                    style={{ display: 'inline-flex', color: '#787b86', cursor: 'help' }}
                  >
                    <Info size={15} />
                  </span>
                </div>
              </div>

              {([
                { idx: 1, showKey: 'vwapShowBand1', multKey: 'vwapBandMult1', defShow: true, defMult: 1 },
                { idx: 2, showKey: 'vwapShowBand2', multKey: 'vwapBandMult2', defShow: false, defMult: 2 },
                { idx: 3, showKey: 'vwapShowBand3', multKey: 'vwapBandMult3', defShow: false, defMult: 3 },
              ] as const).map(({ idx, showKey, multKey, defShow, defMult }) => {
                const checked = (drawing[showKey] as boolean | undefined) ?? defShow;
                const val = (drawing[multKey] as number | undefined) ?? defMult;
                return (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <ModalCheckbox
                      label={`Bands Multiplier #${idx}`}
                      checked={checked}
                      onChange={(c) => onApply({ [showKey]: c } as Partial<DrawingOverlayData>)}
                    />
                    <NumericStepperInput
                      testId={`vwap-mult-${idx}-input`}
                      ariaLabel={`Bands Multiplier #${idx}`}
                      value={val}
                      min={0}
                      max={20}
                      step={0.5}
                      decimals={1}
                      width={146}
                      onChange={(nextVal) => onApply({ [multKey]: nextVal } as Partial<DrawingOverlayData>)}
                    />
                  </div>
                );
              })}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '2px' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Source</span>
                <div data-testid="vwap-source-dropdown">
                  <CustomDropdown
                    value={drawing.vwapSource ?? 'hlc3'}
                    options={VWAP_SOURCE_OPTIONS}
                    onChange={(val) => onApply({ vwapSource: val })}
                    width={146}
                    height={28}
                  />
                </div>
              </div>
            </>
          )}

          {isAnchoredVwap && vwapTab === 'style' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc', fontWeight: 500 }}>VWAP</span>
                <ColorStylePicker
                  color={drawing.lineColor || '#2962ff'}
                  opacity={drawing.lineOpacity ?? 1}
                  style={drawing.lineStyle ?? 'solid'}
                  hideStyleSelector={false}
                  onChange={(newColor, newOpacity, newStyle) => {
                    const finalColor =
                      newOpacity === 0 || newColor === 'transparent'
                        ? 'transparent'
                        : newOpacity < 1
                        ? `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`
                        : newColor;
                    onApply({
                      lineColor: finalColor,
                      lineOpacity: newOpacity,
                      lineStyle: newStyle,
                    });
                  }}
                />
              </div>

              {(
                [
                  {
                    idx: 1,
                    lowerShow: 'vwapShowLowerBand1',
                    lowerColor: 'vwapLowerBand1Color',
                    lowerOpacity: 'vwapLowerBand1Opacity',
                    lowerStyle: 'vwapLowerBand1Style',
                    upperShow: 'vwapShowUpperBand1',
                    upperColor: 'vwapUpperBand1Color',
                    upperOpacity: 'vwapUpperBand1Opacity',
                    upperStyle: 'vwapUpperBand1Style',
                    defColor: '#4caf50',
                    hasBg: true,
                  },
                  {
                    idx: 2,
                    lowerShow: 'vwapShowLowerBand2',
                    lowerColor: 'vwapLowerBand2Color',
                    lowerOpacity: 'vwapLowerBand2Opacity',
                    lowerStyle: 'vwapLowerBand2Style',
                    upperShow: 'vwapShowUpperBand2',
                    upperColor: 'vwapUpperBand2Color',
                    upperOpacity: 'vwapUpperBand2Opacity',
                    upperStyle: 'vwapUpperBand2Style',
                    defColor: '#808000',
                    hasBg: false,
                  },
                  {
                    idx: 3,
                    lowerShow: 'vwapShowLowerBand3',
                    lowerColor: 'vwapLowerBand3Color',
                    lowerOpacity: 'vwapLowerBand3Opacity',
                    lowerStyle: 'vwapLowerBand3Style',
                    upperShow: 'vwapShowUpperBand3',
                    upperColor: 'vwapUpperBand3Color',
                    upperOpacity: 'vwapUpperBand3Opacity',
                    upperStyle: 'vwapUpperBand3Style',
                    defColor: '#00897b',
                    hasBg: false,
                  },
                ] as const
              ).map((band) => (
                <React.Fragment key={band.idx}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <ModalCheckbox
                      label={`Lower band #${band.idx}`}
                      checked={(drawing[band.lowerShow] as boolean | undefined) ?? true}
                      onChange={(c) => onApply({ [band.lowerShow]: c } as Partial<DrawingOverlayData>)}
                    />
                    <ColorStylePicker
                      color={(drawing[band.lowerColor] as string | undefined) || band.defColor}
                      opacity={(drawing[band.lowerOpacity] as number | undefined) ?? 1}
                      style={(drawing[band.lowerStyle] as 'solid' | 'dashed' | 'dotted' | undefined) ?? 'solid'}
                      hideStyleSelector={false}
                      onChange={(c, op, st) => onApply({
                        [band.lowerColor]: c,
                        [band.lowerOpacity]: op,
                        [band.lowerStyle]: st,
                      } as Partial<DrawingOverlayData>)}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <ModalCheckbox
                      label={`Upper band #${band.idx}`}
                      checked={(drawing[band.upperShow] as boolean | undefined) ?? true}
                      onChange={(c) => onApply({ [band.upperShow]: c } as Partial<DrawingOverlayData>)}
                    />
                    <ColorStylePicker
                      color={(drawing[band.upperColor] as string | undefined) || band.defColor}
                      opacity={(drawing[band.upperOpacity] as number | undefined) ?? 1}
                      style={(drawing[band.upperStyle] as 'solid' | 'dashed' | 'dotted' | undefined) ?? 'solid'}
                      hideStyleSelector={false}
                      onChange={(c, op, st) => onApply({
                        [band.upperColor]: c,
                        [band.upperOpacity]: op,
                        [band.upperStyle]: st,
                      } as Partial<DrawingOverlayData>)}
                    />
                  </div>

                  {band.hasBg && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <ModalCheckbox
                        label="Background #1"
                        checked={drawing.vwapShowBg1 ?? true}
                        onChange={(c) => onApply({ vwapShowBg1: c })}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <ColorStylePicker
                          color={drawing.vwapBg1Color || 'rgba(76, 175, 80, 0.08)'}
                          opacity={drawing.vwapBandsOpacity ?? 0.08}
                          style="solid"
                          isFillColorPicker={true}
                          hideStyleSelector={true}
                          onChange={(c, op) => {
                            const finalCol = op === 0 || c === 'transparent'
                              ? 'transparent'
                              : `rgba(${hexToRgb(c).r}, ${hexToRgb(c).g}, ${hexToRgb(c).b}, ${op})`;
                            onApply({
                              vwapBg1Color: finalCol,
                              vwapBandsOpacity: op,
                              vwapShowBg1: op > 0 && finalCol !== 'transparent',
                            });
                          }}
                        />
                        <TransparencySliderBar
                          testId="vwap-bands-opacity-slider"
                          mode="opacity"
                          min={0}
                          max={60}
                          step={2}
                          color={drawing.vwapBg1Color || '#4caf50'}
                          disabled={!(drawing.vwapShowBg1 ?? true)}
                          isLight={false}
                          width={116}
                          value={Math.round((drawing.vwapBandsOpacity ?? 0.08) * 100)}
                          onChange={(val) => onApply({ vwapBandsOpacity: val / 100, vwapShowBg1: val > 0 })}
                        />
                      </div>
                    </div>
                  )}
                </React.Fragment>
              ))}

              <div style={{ paddingTop: '2px' }}>
                <ModalCheckbox
                  label="Price label"
                  checked={drawing.vwapShowLabel ?? true}
                  onChange={(checked) => onApply({ vwapShowLabel: checked })}
                />
              </div>
            </>
          )}

          {/* Volume Profile / FRVP Body (Inputs | Style | Coordinates | Visibility) */}
          {isVolumeProfile && vpTab === 'inputs' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Rows Layout</span>
                <div data-testid="vp-rows-layout-dropdown">
                  <CustomDropdown
                    value={drawing.vpRowsLayout ?? 'number-of-rows'}
                    options={VP_ROWS_LAYOUT_OPTIONS}
                    onChange={(val) => onApply({ vpRowsLayout: val })}
                    width={146}
                    height={28}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Row Size</span>
                <NumericStepperInput
                  testId="vp-row-size-input"
                  ariaLabel="Row Size"
                  value={drawing.vpRowCount ?? 24}
                  min={1}
                  max={200}
                  step={1}
                  width={146}
                  onChange={(val) => onApply({ vpRowCount: val })}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Volume</span>
                <div data-testid="vp-volume-mode-dropdown">
                  <CustomDropdown
                    value={drawing.vpVolumeMode ?? 'up-down'}
                    options={VP_VOLUME_MODE_OPTIONS}
                    onChange={(val) => onApply({ vpVolumeMode: val })}
                    width={146}
                    height={28}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Value Area Volume</span>
                <NumericStepperInput
                  testId="vp-va-percent-input"
                  ariaLabel="Value Area Volume"
                  value={drawing.vpValueAreaPercent ?? 70}
                  min={5}
                  max={100}
                  step={1}
                  width={146}
                  onChange={(val) => onApply({ vpValueAreaPercent: val })}
                />
              </div>

              <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {!isAnchoredProfile && (
                  <ModalCheckbox
                    label="Extend right"
                    checked={drawing.vpExtendRight ?? false}
                    onChange={(c) => onApply({ vpExtendRight: c })}
                  />
                )}
                <ModalCheckbox
                  label="Extend POC right"
                  checked={drawing.vpExtendPocRight ?? isAnchoredProfile}
                  onChange={(c) => onApply({ vpExtendPocRight: c })}
                />
                <ModalCheckbox
                  label="Extend VA right"
                  checked={drawing.vpExtendVaRight ?? false}
                  onChange={(c) => onApply({ vpExtendVaRight: c })}
                />
              </div>
            </>
          )}

          {isVolumeProfile && vpTab === 'style' && (
            <>
              <ModalCheckbox
                label="Volume profile"
                checked={drawing.vpShowProfile ?? true}
                onChange={(c) => onApply({ vpShowProfile: c })}
              />

              <div
                style={{
                  paddingLeft: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  opacity: (drawing.vpShowProfile ?? true) ? 1 : 0.55,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <ModalCheckbox
                    label="Values"
                    checked={drawing.vpShowValues ?? false}
                    onChange={(c) => onApply({ vpShowValues: c })}
                  />
                  <ColorStylePicker
                    color={drawing.vpValuesColor || '#787b86'}
                    opacity={parseAlphaFromColor(drawing.vpValuesColor || '#787b86', 1)}
                    style="solid"
                    hideStyleSelector={true}
                    onChange={(c, op) => onApply({ vpValuesColor: toRgbaColor(c, op) })}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Width (% of the box)</span>
                  <NumericStepperInput
                    testId="vp-width-pct-input"
                    ariaLabel="Width (% of the box)"
                    value={drawing.vpWidthPercent ?? (isAnchoredProfile ? 45 : 30)}
                    min={10}
                    max={100}
                    step={1}
                    width={146}
                    onChange={(val) => onApply({ vpWidthPercent: val })}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Placement</span>
                  <div data-testid="vp-placement-dropdown">
                    <CustomDropdown
                      value={drawing.vpPlacement ?? (isAnchoredProfile ? 'right' : 'left')}
                      options={VP_PLACEMENT_OPTIONS}
                      onChange={(val) => onApply({ vpPlacement: val })}
                      width={146}
                      height={28}
                    />
                  </div>
                </div>

                {(
                  [
                    { key: 'vpUpVolumeColor', label: 'Up Volume', def: 'rgba(8, 153, 129, 0.5)' },
                    { key: 'vpDownVolumeColor', label: 'Down Volume', def: 'rgba(218, 52, 102, 0.5)' },
                    { key: 'vpVaUpColor', label: 'Value Area Up', def: 'rgba(26, 178, 172, 0.86)' },
                    { key: 'vpVaDownColor', label: 'Value Area Down', def: 'rgba(218, 52, 102, 0.86)' },
                  ] as const
                ).map((swatch) => (
                  <div key={swatch.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>{swatch.label}</span>
                    <ColorStylePicker
                      color={(drawing[swatch.key] as string | undefined) || swatch.def}
                      opacity={parseAlphaFromColor((drawing[swatch.key] as string | undefined) || swatch.def, 1)}
                      style="solid"
                      hideStyleSelector={true}
                      onChange={(c, op) => onApply({ [swatch.key]: toRgbaColor(c, op) } as Partial<DrawingOverlayData>)}
                    />
                  </div>
                ))}
              </div>

              {VP_LINE_ROWS.map((row) => (
                <div key={row.showKey} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <ModalCheckbox
                    label={row.label}
                    checked={(drawing[row.showKey] as boolean | undefined) ?? row.defShow}
                    onChange={(c) => onApply({ [row.showKey]: c } as Partial<DrawingOverlayData>)}
                  />
                  <ColorStylePicker
                    color={(drawing[row.colorKey] as string | undefined) || row.defColor}
                    opacity={(drawing[row.opKey] as number | undefined) ?? 1}
                    style={(drawing[row.styleKey] as 'solid' | 'dashed' | 'dotted' | undefined) ?? 'solid'}
                    hideStyleSelector={false}
                    onChange={(c, op, st) => onApply({
                      [row.colorKey]: c,
                      [row.opKey]: op,
                      [row.styleKey]: st,
                    } as Partial<DrawingOverlayData>)}
                  />
                </div>
              ))}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Histogram Box</span>
                <ColorStylePicker
                  color={drawing.vpHistogramBoxColor || (isAnchoredProfile ? 'rgba(26, 178, 172, 0.065)' : 'rgba(33, 150, 243, 0.08)')}
                  opacity={parseAlphaFromColor(
                    drawing.vpHistogramBoxColor || (isAnchoredProfile ? 'rgba(26, 178, 172, 0.065)' : 'rgba(33, 150, 243, 0.08)'),
                    0.08
                  )}
                  style="solid"
                  hideStyleSelector={true}
                  onChange={(c, op) => onApply({ vpHistogramBoxColor: toRgbaColor(c, op) })}
                />
              </div>
            </>
          )}

          {isVolumeProfile && vpTab === 'coordinates' && (() => {
            const pts = drawing.points ?? [];
            const updateCoordBar = (coordIdx: number, rawBar: number) => {
              if (Number.isNaN(rawBar)) return;
              const chart = (window as any).__active_chart_instance__;
              const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : [];
              const nextIdx = Math.max(0, Math.round(rawBar));
              const nextPts = pts.map((p) => ({ ...p }));
              while (nextPts.length <= coordIdx) {
                nextPts.push({ dataIndex: nextIdx, value: 0 });
              }
              nextPts[coordIdx] = {
                ...nextPts[coordIdx],
                dataIndex: nextIdx,
                timestamp: resolveBarTimestamp(dataList, nextIdx, nextPts[coordIdx]?.timestamp),
              };
              if (isAnchoredProfile && dataList.length > 0) {
                const startBar = Math.max(0, Math.min(dataList.length - 1, nextIdx));
                const avpProfile = computeVolumeProfileForSlice(dataList, startBar, dataList.length - 1, {
                  rowsLayout: drawing.vpRowsLayout,
                  rowCount: drawing.vpRowCount ?? 24,
                  valueAreaPercent: drawing.vpValueAreaPercent ?? 70,
                });
                if (avpProfile && Number.isFinite(avpProfile.pocPrice)) {
                  nextPts[0].value = avpProfile.pocPrice;
                }
              } else if (nextPts.length >= 2 && dataList.length > 0) {
                const i0 = Math.round(Number(nextPts[0]?.dataIndex ?? 0));
                const i1 = Math.round(Number(nextPts[1]?.dataIndex ?? i0));
                const loBar = Math.max(0, Math.min(dataList.length - 1, Math.min(i0, i1)));
                const hiBar = Math.max(0, Math.min(dataList.length - 1, Math.max(i0, i1)));
                let minLow = Number.POSITIVE_INFINITY;
                let maxHigh = Number.NEGATIVE_INFINITY;
                for (let b = loBar; b <= hiBar; b++) {
                  const lo = Number(dataList[b]?.low);
                  const hi = Number(dataList[b]?.high);
                  if (Number.isFinite(lo) && lo < minLow) minLow = lo;
                  if (Number.isFinite(hi) && hi > maxHigh) maxHigh = hi;
                }
                if (Number.isFinite(minLow) && Number.isFinite(maxHigh)) {
                  nextPts[0].value = i0 <= i1 ? maxHigh : minLow;
                  nextPts[1].value = i0 <= i1 ? minLow : maxHigh;
                }
              }
              onApply({ points: nextPts });
            };
            const indicesToShow = isAnchoredProfile ? [0] : [0, 1];
            return (
              <>
                {indicesToShow.map((idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>{`#${idx + 1} (bar)`}</span>
                    <NumericStepperInput
                      testId={`vp-coord-bar-${idx}`}
                      ariaLabel={`Point ${idx + 1} bar`}
                      value={Math.round(Number(pts[idx]?.dataIndex ?? 0))}
                      min={0}
                      step={1}
                      width={146}
                      onChange={(val) => updateCoordBar(idx, val)}
                    />
                  </div>
                ))}
              </>
            );
          })()}

          {/* Bars Pattern Body (Style | Coordinates | Visibility) */}
          {isBarsPattern && barsTab === 'style' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Color</span>
                <ColorStylePicker
                  color={drawing.lineColor || '#2962ff'}
                  opacity={drawing.lineOpacity}
                  style={drawing.lineStyle}
                  hideStyleSelector={(drawing.barsMode ?? 'bars') === 'bars'}
                  onChange={(newColor, newOpacity, newStyle) => {
                    const finalColor =
                      newOpacity === 0 || newColor === 'transparent'
                        ? 'transparent'
                        : newOpacity < 1
                        ? `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`
                        : newColor;
                    onApply({
                      lineColor: finalColor,
                      lineOpacity: newOpacity,
                      lineStyle: newStyle,
                    });
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Mode</span>
                <div data-testid="bars-mode-dropdown">
                  <CustomDropdown
                    value={drawing.barsMode ?? 'bars'}
                    options={BARS_MODE_OPTIONS}
                    onChange={(val) => onApply({ barsMode: val as BarsPatternMode })}
                    width={146}
                    height={28}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Line Width</span>
                <div style={{ display: 'flex', gap: '4px', width: '146px' }}>
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onApply({ lineWidth: w })}
                      style={pillBtnStyle(drawing.lineWidth === w)}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Transparency</span>
                <TransparencySliderBar
                  testId="bars-transparency-slider"
                  mode="transparency"
                  min={0}
                  max={95}
                  step={5}
                  color={drawing.lineColor || '#2962ff'}
                  isLight={false}
                  width={146}
                  value={drawing.barsTransparency ?? 55}
                  onChange={(val) => onApply({ barsTransparency: val })}
                />
              </div>

              <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <ModalCheckbox
                  label="Mirrored"
                  checked={drawing.barsMirrored ?? false}
                  onChange={(checked) => onApply({ barsMirrored: checked })}
                />
                <ModalCheckbox
                  label="Flipped"
                  checked={drawing.barsFlipped ?? false}
                  onChange={(checked) => onApply({ barsFlipped: checked })}
                />
                {(drawing.barsMode ?? 'bars') === 'bars' && (
                  <>
                    <ModalCheckbox
                      label="Show Wicks"
                      checked={drawing.barsShowWicks ?? true}
                      onChange={(checked) => onApply({ barsShowWicks: checked })}
                    />
                    <ModalCheckbox
                      label="Show Borders"
                      checked={drawing.barsShowBorders ?? true}
                      onChange={(checked) => onApply({ barsShowBorders: checked })}
                    />
                  </>
                )}
              </div>
            </>
          )}

          {isBarsPattern && barsTab === 'coordinates' &&
            renderPointCoordinatesSection(drawing.points ?? [], onApply, { prefix: 'bars', exactIndices: [0, 1] })}

          {isAnchoredVwap && vwapTab === 'coordinates' &&
            renderPointCoordinatesSection(drawing.points ?? [], onApply, { prefix: 'vwap', exactIndices: [0] })}

          {isGhostFeed && ghostTab === 'coordinates' &&
            renderPointCoordinatesSection(drawing.points ?? [], onApply, { prefix: 'ghost' })}

          {!isGhostFeed && !isAnchoredVwap && !isVolumeProfile && !isBarsPattern && toolTab === 'coordinates' &&
            renderPointCoordinatesSection(drawing.points ?? [], onApply, { prefix: 'tool' })}

          {((isAnchoredVwap && vwapTab === 'visibility') ||
            (isVolumeProfile && vpTab === 'visibility') ||
            (isBarsPattern && barsTab === 'visibility') ||
            (isGhostFeed && ghostTab === 'visibility') ||
            (!isGhostFeed && !isAnchoredVwap && !isVolumeProfile && !isBarsPattern && toolTab === 'visibility')) && (() => {
            const visKey = isAnchoredVwap
              ? 'vwapVisibility'
              : isBarsPattern
              ? 'barsVisibility'
              : isVolumeProfile
              ? 'vpVisibility'
              : 'toolVisibility';
            const curVis = (isAnchoredVwap
              ? drawing.vwapVisibility
              : isBarsPattern
              ? drawing.barsVisibility
              : isVolumeProfile
              ? drawing.vpVisibility
              : drawing.toolVisibility) ?? {
              seconds: true,
              minutes: true,
              hours: true,
              days: true,
              weeks: true,
              months: true,
            };
            const allEnabled = VWAP_TIMEFRAME_ROWS.every((row) => curVis[row.key] !== false);
            return (
              <>
                <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.07em', color: '#787b86' }}>
                  TIMEFRAMES
                </div>
                <ModalCheckbox
                  label="All timeframes"
                  checked={allEnabled}
                  onChange={(checked) => onApply({
                    [visKey]: {
                      seconds: checked,
                      minutes: checked,
                      hours: checked,
                      days: checked,
                      weeks: checked,
                      months: checked,
                    },
                  } as Partial<DrawingOverlayData>)}
                />
                <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {VWAP_TIMEFRAME_ROWS.map((row) => (
                    <ModalCheckbox
                      key={row.key}
                      label={row.label}
                      checked={curVis[row.key] !== false}
                      onChange={(checked) => onApply({
                        [visKey]: {
                          ...curVis,
                          [row.key]: checked,
                        },
                      } as Partial<DrawingOverlayData>)}
                    />
                  ))}
                </div>
              </>
            );
          })()}

          {/* Non-Ghost Tools: Line / Color & Style Section */}
          {!isGhostFeed && !isAnchoredVwap && !isVolumeProfile && !isBarsPattern && toolTab === 'style' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', color: '#d1d4dc' }}>
                  {isBrushTool || isHighlighterTool || isArrowMarkTool ? 'Color' : 'Line'}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {(isDatePriceRange || isForecastTool) && !drawing.isAutoLineColor && (
                    <button
                      onClick={() => onApply({ lineColor: 'auto', lineOpacity: 1 })}
                      style={{
                        height: '24px',
                        padding: '0 8px',
                        borderRadius: '4px',
                        border: '1px solid #2a2e39',
                        backgroundColor: '#161922',
                        color: '#2979ff',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Auto
                    </button>
                  )}
                  <ColorStylePicker
                    color={drawing.lineColor}
                    opacity={drawing.lineOpacity}
                    style={drawing.lineStyle}
                    hideStyleSelector={isBrushTool || isHighlighterTool || isArrowMarkTool}
                    onChange={(newColor, newOpacity, newStyle) => {
                      const finalColor =
                        newOpacity === 0 || newColor === 'transparent'
                          ? 'transparent'
                          : newOpacity < 1
                          ? `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`
                          : newColor;
                      onApply({
                        lineColor: finalColor,
                        lineOpacity: newOpacity,
                        lineStyle: newStyle,
                      });
                    }}
                  />
                </div>
              </div>

              {!isBrushTool && !isHighlighterTool && !isArrowMarkTool && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Line Width</span>
                  <div style={{ display: 'flex', gap: '4px', width: '175px' }}>
                    {[1, 2, 3, 4].map((w) => (
                      <button
                        key={w}
                        onClick={() => onApply({ lineWidth: w })}
                        style={pillBtnStyle(drawing.lineWidth === w)}
                      >
                        {w}px
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(isBrushTool || isHighlighterTool) && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Stroke Width</span>
                    <div style={{ display: 'flex', gap: '4px', width: '175px' }}>
                      {(isHighlighterTool ? [8, 14, 20, 28, 36] : [1, 2, 4, 8, 12]).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onApply({ lineWidth: w })}
                          style={pillBtnStyle(drawing.lineWidth === w)}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Transparency</span>
                    <TransparencySliderBar
                      testId="brush-transparency-slider"
                      mode="transparency"
                      min={0}
                      max={95}
                      step={5}
                      color={drawing.lineColor || '#2962ff'}
                      isLight={false}
                      width={146}
                      value={Math.max(0, Math.min(95, Math.round((1 - (drawing.lineOpacity ?? (isHighlighterTool ? 0.4 : 1))) * 100)))}
                      onChange={(val) => onApply({ lineOpacity: Math.max(0.05, Number(((100 - val) / 100).toFixed(2))) })}
                    />
                  </div>
                  <ModalCheckbox
                    label="Smooth Stroke"
                    checked={(drawing.brushSmoothing ?? 0.5) > 0.05}
                    onChange={(c) => onApply({ brushSmoothing: c ? 0.5 : 0 })}
                  />
                </>
              )}

              {isArrowMarkTool && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Marker Size</span>
                    <NumericStepperInput
                      testId="marker-size-input"
                      ariaLabel="Marker Size"
                      value={drawing.markerSize ?? 16}
                      min={10}
                      max={36}
                      step={2}
                      width={146}
                      onChange={(val) => onApply({ markerSize: val })}
                    />
                  </div>
                  {renderCustomTextFieldRow(drawing, onApply)}
                </>
              )}
            </>
          )}

          {/* Background Fill & Transparency Row (matches Fib Modal) */}
          {hasStandardFillSection && toolTab === 'style' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px' }}>
              <ModalCheckbox
                label="Background"
                checked={drawing.filled ?? true}
                onChange={(checked) => onApply({
                  filled: checked,
                  fillOpacity: checked ? Math.max(0.05, drawing.fillOpacity || 0.2) : 0,
                })}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ColorStylePicker
                  color={fillDisplayColor}
                  opacity={drawing.fillOpacity ?? (drawing.filled ? 0.2 : 0)}
                  style="solid"
                  isFillColorPicker={true}
                  hideStyleSelector={true}
                  onChange={(newColor, newOpacity) => {
                    const finalColor =
                      newOpacity === 0 || newColor === 'transparent'
                        ? 'transparent'
                        : `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`;
                    onApply({
                      fillColor: finalColor,
                      fillOpacity: newOpacity,
                      filled: newOpacity > 0 && finalColor !== 'transparent',
                    });
                  }}
                />
                <TransparencySliderBar
                  testId="tool-fill-opacity-slider"
                  mode="opacity"
                  min={0}
                  max={100}
                  step={5}
                  color={fillDisplayColor !== 'transparent' ? fillDisplayColor : drawing.lineColor}
                  disabled={!(drawing.filled ?? true)}
                  isLight={false}
                  width={136}
                  value={Math.round((drawing.fillOpacity ?? 0.2) * 100)}
                  onChange={(val) => onApply({
                    fillOpacity: val / 100,
                    filled: val > 0,
                  })}
                />
              </div>
            </div>
          )}

          {/* Regression Trend Shades */}
          {isRegression && toolTab === 'style' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px' }}>
              <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Channel Fills (Up / Down)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ColorStylePicker
                  color={drawing.upFillColor || '#009688'}
                  opacity={drawing.upFillOpacity ?? 0.18}
                  style="solid"
                  isFillColorPicker={true}
                  hideStyleSelector={true}
                  onChange={(newColor, newOpacity) => {
                    const finalColor =
                      newOpacity === 0 || newColor === 'transparent'
                        ? 'transparent'
                        : `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`;
                    onApply({ upFillColor: finalColor, upFillOpacity: newOpacity, filled: true });
                  }}
                />
                <ColorStylePicker
                  color={drawing.downFillColor || '#ef5350'}
                  opacity={drawing.downFillOpacity ?? 0.16}
                  style="solid"
                  isFillColorPicker={true}
                  hideStyleSelector={true}
                  onChange={(newColor, newOpacity) => {
                    const finalColor =
                      newOpacity === 0 || newColor === 'transparent'
                        ? 'transparent'
                        : `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`;
                    onApply({ downFillColor: finalColor, downFillOpacity: newOpacity, filled: true });
                  }}
                />
              </div>
            </div>
          )}

          {/* Tool-Specific Settings Section */}
          {!isGhostFeed && !isAnchoredVwap && !isVolumeProfile && !isBarsPattern && toolTab === 'style' && !isBrushTool && !isHighlighterTool && !isArrowMarkTool && (
            <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {isSectorTool && (
                <>
                  <ModalCheckbox
                    label="Show Label"
                    checked={drawing.toolShowLabels ?? true}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                  <ModalCheckbox
                    label="Show Target Price"
                    checked={drawing.toolShowPrices ?? true}
                    onChange={(checked) => onApply({ toolShowPrices: checked })}
                  />
                  <ModalCheckbox
                    label="Show % Change"
                    checked={drawing.toolShowPercentage ?? true}
                    onChange={(checked) => onApply({ toolShowPercentage: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isGannBox && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Levels Preset</span>
                    <div data-testid="gann-box-preset-dropdown">
                      <CustomDropdown
                        value={drawing.gannBoxLevelsPreset ?? 'standard'}
                        options={GANN_BOX_PRESET_OPTIONS}
                        onChange={(val) => {
                          const preset = val as keyof typeof GANN_BOX_LEVEL_PRESETS;
                          const levels = GANN_BOX_LEVEL_PRESETS[preset] ?? GANN_BOX_LEVEL_PRESETS.standard;
                          onApply({
                            gannBoxLevelsPreset: preset,
                            gannPriceLevels: levels,
                            gannTimeLevels: levels,
                          });
                        }}
                        width={146}
                        height={28}
                      />
                    </div>
                  </div>
                  <ModalCheckbox
                    label="Show Diagonals"
                    checked={drawing.gannShowDiagonals ?? true}
                    onChange={(checked) => onApply({ gannShowDiagonals: checked })}
                  />
                  <ModalCheckbox
                    label="Show Fan Lines"
                    checked={drawing.gannShowFanLines ?? false}
                    onChange={(checked) => onApply({ gannShowFanLines: checked })}
                  />
                  <ModalCheckbox
                    label="Show Level Labels"
                    checked={drawing.toolShowLabels ?? true}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                </>
              )}

              {isGannFan && (
                <>
                  <ModalCheckbox
                    label="Extend Lines"
                    checked={drawing.gannExtendLines ?? true}
                    onChange={(checked) => onApply({ gannExtendLines: checked })}
                  />
                  <ModalCheckbox
                    label="Show Angle Labels"
                    checked={drawing.toolShowLabels ?? true}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ fontSize: '12px', color: '#868993' }}>Fan Angles</span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '4px' }}>
                      {GANN_FAN_ANGLE_LABELS.map((lbl) => {
                        const map = drawing.gannEnabledAngles ?? {};
                        const active = map[lbl] !== false;
                        return (
                          <button
                            key={lbl}
                            type="button"
                            onClick={() =>
                              onApply({
                                gannEnabledAngles: {
                                  ...map,
                                  [lbl]: !active,
                                },
                              })
                            }
                            style={pillBtnStyle(active)}
                          >
                            {lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {isGannSquare && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Grid Divisions</span>
                    <div style={{ display: 'flex', gap: '4px', width: '175px' }}>
                      {[4, 6, 8, 10].map((div) => (
                        <button
                          key={div}
                          onClick={() => onApply({ gannDivisions: div })}
                          style={pillBtnStyle((drawing.gannDivisions ?? 8) === div)}
                        >
                          {div}x{div}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ModalCheckbox
                    label="Show Diagonals"
                    checked={drawing.gannShowDiagonals ?? true}
                    onChange={(checked) => onApply({ gannShowDiagonals: checked })}
                  />
                  <ModalCheckbox
                    label="Show Cardinal Cross"
                    checked={drawing.gannShowCardinalCross ?? true}
                    onChange={(checked) => onApply({ gannShowCardinalCross: checked })}
                  />
                  <ModalCheckbox
                    label="Show Spiral"
                    checked={drawing.gannShowSpiral ?? false}
                    onChange={(checked) => onApply({ gannShowSpiral: checked })}
                  />
                  <ModalCheckbox
                    label="Show Number Labels"
                    checked={drawing.toolShowLabels ?? true}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                </>
              )}

              {isPriceRange && (
                <>
                  <ModalCheckbox
                    label="Show Prices"
                    checked={drawing.toolShowPrices ?? true}
                    onChange={(checked) => onApply({ toolShowPrices: checked })}
                  />
                  <ModalCheckbox
                    label="Show Price Change"
                    checked={drawing.toolShowRange ?? true}
                    onChange={(checked) => onApply({ toolShowRange: checked })}
                  />
                  <ModalCheckbox
                    label="Show % Change"
                    checked={drawing.toolShowPercentage ?? true}
                    onChange={(checked) => onApply({ toolShowPercentage: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isDateRange && (
                <>
                  <ModalCheckbox
                    label="Show Bars Count"
                    checked={drawing.toolShowBars ?? true}
                    onChange={(checked) => onApply({ toolShowBars: checked })}
                  />
                  <ModalCheckbox
                    label="Show Duration"
                    checked={drawing.toolShowDays ?? true}
                    onChange={(checked) => onApply({ toolShowDays: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isDatePriceRange && (
                <>
                  <ModalCheckbox
                    label="Show Price Change"
                    checked={drawing.toolShowPrices ?? true}
                    onChange={(checked) => onApply({ toolShowPrices: checked })}
                  />
                  <ModalCheckbox
                    label="Show % Change"
                    checked={drawing.toolShowPercentage ?? true}
                    onChange={(checked) => onApply({ toolShowPercentage: checked })}
                  />
                  <ModalCheckbox
                    label="Show Bars Count"
                    checked={drawing.toolShowBars ?? true}
                    onChange={(checked) => onApply({ toolShowBars: checked })}
                  />
                  <ModalCheckbox
                    label="Show Duration"
                    checked={drawing.toolShowDays ?? true}
                    onChange={(checked) => onApply({ toolShowDays: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isForecastTool && (
                <>
                  <ModalCheckbox
                    label="Show Labels"
                    checked={drawing.toolShowLabels ?? true}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                  <ModalCheckbox
                    label="Show Target Price"
                    checked={drawing.toolShowPrices ?? true}
                    onChange={(checked) => onApply({ toolShowPrices: checked })}
                  />
                  <ModalCheckbox
                    label="Show % Change"
                    checked={drawing.toolShowPercentage ?? true}
                    onChange={(checked) => onApply({ toolShowPercentage: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {(isTimeCycles || isCyclicLines) && (
                <>
                  <ModalCheckbox
                    label="Show Cycle Labels"
                    checked={drawing.toolShowLabels ?? isTimeCycles}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: false })}
                </>
              )}

              {isSineLine && (
                <>
                  <ModalCheckbox
                    label="Show Center Line"
                    checked={drawing.cycleShowCenterLine ?? true}
                    onChange={(checked) => onApply({ cycleShowCenterLine: checked })}
                  />
                  <ModalCheckbox
                    label="Show Period Label"
                    checked={drawing.toolShowLabels ?? false}
                    onChange={(checked) => onApply({ toolShowLabels: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isParallelOrDisjointChannel && (
                <>
                  <ModalCheckbox
                    label="Show Middle Line"
                    checked={drawing.channelShowMiddleLine ?? true}
                    onChange={(checked) => onApply({ channelShowMiddleLine: checked })}
                  />
                  <ModalCheckbox
                    label="Extend Lines"
                    checked={drawing.channelExtendLines ?? false}
                    onChange={(checked) => onApply({ channelExtendLines: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true, defaultVAlign: 'middle' })}
                </>
              )}

              {isFlatTopBottom && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Flat Side</span>
                    <div style={{ display: 'flex', gap: '4px', width: '146px' }}>
                      {(['top', 'bottom'] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => {
                            const curPos = drawing.flatPosition ?? 'top';
                            if (curPos === pos) return;
                            const pts = drawing.points ?? [];
                            if (pts.length >= 4) {
                              const trendMid = (Number(pts[0]?.value ?? 0) + Number(pts[1]?.value ?? 0)) / 2;
                              const curFlat = Number(pts[2]?.value ?? trendMid);
                              const gap = Math.max(Math.abs(curFlat - trendMid), trendMid * 0.01 || 1);
                              const flippedFlat = pos === 'top' ? trendMid + gap : trendMid - gap;
                              const nextPts = pts.map((p, idx) => (idx >= 2 ? { ...p, value: flippedFlat } : { ...p }));
                              onApply({ flatPosition: pos, points: nextPts });
                            } else {
                              onApply({ flatPosition: pos });
                            }
                          }}
                          style={pillBtnStyle((drawing.flatPosition ?? 'top') === pos)}
                        >
                          {pos === 'top' ? 'Top' : 'Bottom'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ModalCheckbox
                    label="Extend Lines"
                    checked={drawing.channelExtendLines ?? false}
                    onChange={(checked) => onApply({ channelExtendLines: checked })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true, defaultVAlign: 'middle' })}
                </>
              )}

              {isRegression && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Source</span>
                    <div data-testid="reg-source-dropdown">
                      <CustomDropdown
                        value={drawing.regSource ?? 'close'}
                        options={REG_SOURCE_OPTIONS}
                        onChange={(val) => onApply({ regSource: val })}
                        width={146}
                        height={28}
                      />
                    </div>
                  </div>
                  <ModalCheckbox
                    label="Show Median Line"
                    checked={drawing.channelShowMiddleLine ?? true}
                    onChange={(checked) => onApply({ channelShowMiddleLine: checked })}
                  />
                  <ModalCheckbox
                    label="Extend Lines"
                    checked={drawing.channelExtendLines ?? false}
                    onChange={(checked) => onApply({ channelExtendLines: checked })}
                  />
                  <ModalCheckbox
                    label="Show Pearson's R"
                    checked={drawing.regShowPearsonR ?? false}
                    onChange={(checked) => onApply({ regShowPearsonR: checked })}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <ModalCheckbox
                      label="Upper Std Dev (σ)"
                      checked={drawing.regUseUpperDeviation ?? true}
                      onChange={(checked) => onApply({ regUseUpperDeviation: checked })}
                    />
                    <NumericStepperInput
                      testId="reg-upper-dev-input"
                      ariaLabel="Upper Std Dev"
                      value={drawing.regUpperDeviation ?? 2}
                      min={0.5}
                      max={5}
                      step={0.5}
                      decimals={1}
                      width={146}
                      onChange={(val) => onApply({ regUpperDeviation: val })}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <ModalCheckbox
                      label="Lower Std Dev (σ)"
                      checked={drawing.regUseLowerDeviation ?? true}
                      onChange={(checked) => onApply({ regUseLowerDeviation: checked })}
                    />
                    <NumericStepperInput
                      testId="reg-lower-dev-input"
                      ariaLabel="Lower Std Dev"
                      value={drawing.regLowerDeviation ?? 2}
                      min={0.5}
                      max={5}
                      step={0.5}
                      decimals={1}
                      width={146}
                      onChange={(val) => onApply({ regLowerDeviation: val })}
                    />
                  </div>
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true, defaultVAlign: 'bottom' })}
                </>
              )}

              {isTrendLineTool && (
                <>
                  <ModalCheckbox label="Extend Left" checked={drawing.lineExtendLeft ?? false} onChange={(c) => onApply({ lineExtendLeft: c })} />
                  <ModalCheckbox label="Extend Right" checked={drawing.lineExtendRight ?? false} onChange={(c) => onApply({ lineExtendRight: c })} />
                  <ModalCheckbox label="Left Arrow" checked={drawing.lineLeftArrow ?? false} onChange={(c) => onApply({ lineLeftArrow: c })} />
                  <ModalCheckbox label="Right Arrow" checked={drawing.lineRightArrow ?? false} onChange={(c) => onApply({ lineRightArrow: c })} />
                  <ModalCheckbox label="Show Middle Point" checked={drawing.lineShowMiddlePoint ?? false} onChange={(c) => onApply({ lineShowMiddlePoint: c })} />
                  <ModalCheckbox label="Show Angle" checked={drawing.lineShowAngle ?? false} onChange={(c) => onApply({ lineShowAngle: c })} />
                  <ModalCheckbox label="Show Price Change" checked={drawing.lineShowPriceChange ?? false} onChange={(c) => onApply({ lineShowPriceChange: c })} />
                  <ModalCheckbox label="Show % Change" checked={drawing.lineShowPercentChange ?? false} onChange={(c) => onApply({ lineShowPercentChange: c })} />
                  <ModalCheckbox label="Show Bars" checked={drawing.lineShowBars ?? false} onChange={(c) => onApply({ lineShowBars: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {(isRayTool || isExtendedLineTool) && (
                <>
                  <ModalCheckbox label="Show Middle Point" checked={drawing.lineShowMiddlePoint ?? false} onChange={(c) => onApply({ lineShowMiddlePoint: c })} />
                  <ModalCheckbox label="Show Angle" checked={drawing.lineShowAngle ?? false} onChange={(c) => onApply({ lineShowAngle: c })} />
                  <ModalCheckbox label="Show Price Change" checked={drawing.lineShowPriceChange ?? false} onChange={(c) => onApply({ lineShowPriceChange: c })} />
                  <ModalCheckbox label="Show % Change" checked={drawing.lineShowPercentChange ?? false} onChange={(c) => onApply({ lineShowPercentChange: c })} />
                  <ModalCheckbox label="Show Bars" checked={drawing.lineShowBars ?? false} onChange={(c) => onApply({ lineShowBars: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isArrowTool && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Arrow Size</span>
                    <NumericStepperInput
                      testId="arrow-size-input"
                      ariaLabel="Arrow Size"
                      value={drawing.arrowSize ?? 12}
                      min={6}
                      max={28}
                      step={2}
                      width={146}
                      onChange={(val) => onApply({ arrowSize: val })}
                    />
                  </div>
                  <ModalCheckbox label="Arrow at Both Ends" checked={drawing.arrowShowBothEnds ?? false} onChange={(c) => onApply({ arrowShowBothEnds: c })} />
                  <ModalCheckbox label="Show Middle Point" checked={drawing.lineShowMiddlePoint ?? false} onChange={(c) => onApply({ lineShowMiddlePoint: c })} />
                  <ModalCheckbox label="Show Angle" checked={drawing.lineShowAngle ?? false} onChange={(c) => onApply({ lineShowAngle: c })} />
                  <ModalCheckbox label="Show Price Change" checked={drawing.lineShowPriceChange ?? false} onChange={(c) => onApply({ lineShowPriceChange: c })} />
                  <ModalCheckbox label="Show % Change" checked={drawing.lineShowPercentChange ?? false} onChange={(c) => onApply({ lineShowPercentChange: c })} />
                  <ModalCheckbox label="Show Bars" checked={drawing.lineShowBars ?? false} onChange={(c) => onApply({ lineShowBars: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isInfoLineTool && (
                <>
                  <ModalCheckbox label="Show Distance" checked={drawing.lineShowDistance ?? true} onChange={(c) => onApply({ lineShowDistance: c })} />
                  <ModalCheckbox label="Show Angle" checked={drawing.lineShowAngle ?? true} onChange={(c) => onApply({ lineShowAngle: c })} />
                  <ModalCheckbox label="Show Price Change" checked={drawing.lineShowPriceChange ?? true} onChange={(c) => onApply({ lineShowPriceChange: c })} />
                  <ModalCheckbox label="Show % Change" checked={drawing.lineShowPercentChange ?? true} onChange={(c) => onApply({ lineShowPercentChange: c })} />
                  <ModalCheckbox label="Show Bars" checked={drawing.lineShowBars ?? true} onChange={(c) => onApply({ lineShowBars: c })} />
                  <ModalCheckbox label="Show Time" checked={drawing.lineShowTime ?? false} onChange={(c) => onApply({ lineShowTime: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isTrendAngleTool && (
                <>
                  <ModalCheckbox label="Show Arc" checked={drawing.lineShowArc ?? true} onChange={(c) => onApply({ lineShowArc: c })} />
                  <ModalCheckbox label="Show Degrees" checked={drawing.lineShowDegrees ?? true} onChange={(c) => onApply({ lineShowDegrees: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isHorizontalLineOnly && (
                <>
                  <ModalCheckbox label="Show Price" checked={drawing.lineShowPrice ?? true} onChange={(c) => onApply({ lineShowPrice: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isHorizontalRayTool && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Ray Direction</span>
                    <div style={{ display: 'flex', gap: '4px', width: '146px' }}>
                      {(['left', 'right'] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => onApply({ horizRayDirection: dir })}
                          style={pillBtnStyle((drawing.horizRayDirection ?? 'right') === dir)}
                        >
                          {dir === 'left' ? 'Left' : 'Right'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ModalCheckbox label="Show Price" checked={drawing.lineShowPrice ?? true} onChange={(c) => onApply({ lineShowPrice: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isVerticalLineTool && (
                <>
                  <ModalCheckbox label="Show Time" checked={drawing.lineShowTime ?? true} onChange={(c) => onApply({ lineShowTime: c })} />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true, showHAlign: true, showVAlign: true })}
                </>
              )}

              {isCrossLineTool && (
                <>
                  <ModalCheckbox label="Show Price" checked={drawing.lineShowPrice ?? true} onChange={(c) => onApply({ lineShowPrice: c })} />
                  <ModalCheckbox label="Show Time" checked={drawing.lineShowTime ?? true} onChange={(c) => onApply({ lineShowTime: c })} />
                </>
              )}

              {(isRectangleTool || isRotatedRectangleTool) && (
                <>
                  {renderDimensionControlsSection(drawing, onApply, false)}
                  <ModalCheckbox label="Show Middle Line" checked={drawing.shapeShowMiddleLine ?? false} onChange={(c) => onApply({ shapeShowMiddleLine: c })} />
                  {isRectangleTool && (
                    <>
                      <ModalCheckbox label="Extend Left" checked={drawing.shapeExtendLeft ?? false} onChange={(c) => onApply({ shapeExtendLeft: c })} />
                      <ModalCheckbox label="Extend Right" checked={drawing.shapeExtendRight ?? false} onChange={(c) => onApply({ shapeExtendRight: c })} />
                    </>
                  )}
                  {renderCustomTextFieldRow(drawing, onApply, {
                    showTextInput: true,
                    showHAlign: true,
                    showVAlign: true,
                    defaultVAlign: 'middle',
                  })}
                </>
              )}

              {(isCircleTool || isEllipseTool) && (
                <>
                  <ModalCheckbox label="Show Center Point" checked={drawing.shapeShowCenterPoint ?? isCircleTool} onChange={(c) => onApply({ shapeShowCenterPoint: c })} />
                  {renderDimensionControlsSection(drawing, onApply, isCircleTool)}
                  {renderCustomTextFieldRow(drawing, onApply, {
                    showTextInput: true,
                    showHAlign: true,
                    showVAlign: true,
                    defaultVAlign: isCircleTool ? 'top' : 'middle',
                  })}
                </>
              )}

              {(isTriangleTool || isArcTool) && renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}

              {isPolylineTool && (
                <>
                  <ModalCheckbox label="Close Shape" checked={drawing.polyClosed ?? false} onChange={(c) => onApply({ polyClosed: c })} />
                  <ModalCheckbox label="Show Vertices" checked={drawing.polyShowVertices ?? true} onChange={(c) => onApply({ polyShowVertices: c })} />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Vertex Size</span>
                    <NumericStepperInput
                      testId="poly-vertex-size-input"
                      ariaLabel="Vertex Size"
                      value={drawing.polyVertexRadius ?? 4}
                      min={2}
                      max={10}
                      step={1}
                      width={146}
                      onChange={(val) => onApply({ polyVertexRadius: val })}
                    />
                  </div>
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isPathTool && (
                <>
                  <ModalCheckbox label="Close Path" checked={drawing.pathClosed ?? false} onChange={(c) => onApply({ pathClosed: c })} />
                  <ModalCheckbox label="Show End Arrow" checked={drawing.pathShowEndArrow ?? true} onChange={(c) => onApply({ pathShowEndArrow: c })} />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Arrow Size</span>
                    <NumericStepperInput
                      testId="path-arrow-size-input"
                      ariaLabel="Arrow Size"
                      value={drawing.arrowSize ?? 10}
                      min={6}
                      max={24}
                      step={2}
                      width={146}
                      onChange={(val) => onApply({ arrowSize: val })}
                    />
                  </div>
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isCurveTool && (
                <>
                  <ModalCheckbox
                    label="Show Control Guides"
                    checked={drawing.curveShowControlLines ?? false}
                    onChange={(c) => onApply({ curveShowControlLines: c })}
                  />
                  {renderCustomTextFieldRow(drawing, onApply, { showTextInput: true })}
                </>
              )}

              {isPatternTool && (
                <>
                  <ModalCheckbox
                    label="Show Labels"
                    checked={drawing.patternShowLabels ?? true}
                    onChange={(c) => onApply({ patternShowLabels: c })}
                  />
                  {hasPatternRatios && (
                    <ModalCheckbox
                      label="Show Ratios"
                      checked={drawing.patternShowRatios ?? true}
                      onChange={(c) => onApply({ patternShowRatios: c })}
                    />
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Font Size</span>
                    <div style={{ display: 'flex', gap: '4px', width: '175px' }}>
                      {[10, 11, 12, 14].map((fs) => (
                        <button
                          key={fs}
                          onClick={() => onApply({ patternFontSize: fs })}
                          style={pillBtnStyle((drawing.patternFontSize ?? 11) === fs)}
                        >
                          {fs}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '13px', color: '#d1d4dc' }}>Text Style</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        onClick={() => onApply({ patternBold: !(drawing.patternBold ?? true) })}
                        style={{ ...pillBtnStyle(drawing.patternBold ?? true), flex: 'none', width: '28px', fontWeight: 700 }}
                        title="Bold"
                      >
                        B
                      </button>
                      <button
                        onClick={() => onApply({ patternItalic: !(drawing.patternItalic ?? false) })}
                        style={{ ...pillBtnStyle(drawing.patternItalic ?? false), flex: 'none', width: '28px', fontStyle: 'italic' }}
                        title="Italic"
                      >
                        I
                      </button>
                      <div style={{ display: 'flex', gap: '4px', marginLeft: '4px' }} title="Label Text Color">
                        {['#ffffff', '#d1d4dc', '#131722', '#ffeb3b'].map((lc) => {
                          const active = (drawing.patternLabelColor || '#ffffff').toLowerCase() === lc;
                          return (
                            <button
                              key={lc}
                              onClick={() => onApply({ patternLabelColor: lc })}
                              style={{
                                width: '16px',
                                height: '16px',
                                borderRadius: '50%',
                                backgroundColor: lc,
                                border: active ? '2px solid #2962ff' : '1px solid #555966',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer (Matches Fib Retracement & Position Settings Modals) */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#11131a',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              data-testid={isGhostFeed ? 'ghost-reset-btn' : 'tool-settings-defaults-btn'}
              onClick={onDefaults}
              style={{
                backgroundColor: 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '6px',
                color: '#d1d4dc',
                padding: '6px 14px',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = '#d1d4dc';
              }}
            >
              Defaults
            </button>
            <ToolbarAlertButton
              overlayId={drawing.overlayId}
              overlayName={drawing.overlayName}
              points={drawing.points}
              isLight={false}
              buttonSize={28}
              iconSize={16}
              onAfterClick={() => onConfirm()}
            />
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              data-testid="tool-settings-cancel-btn"
              onClick={onCancel}
              style={{
                backgroundColor: 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '6px',
                color: '#d1d4dc',
                padding: '6px 16px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.04)';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = '#d1d4dc';
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="tool-settings-ok-btn"
              onClick={onConfirm}
              style={{
                padding: '6px 20px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '6px',
                backgroundColor: '#2962ff',
                color: '#ffffff',
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#1e53e5';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#2962ff';
              }}
            >
              OK
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default DrawingSettingsModal;
