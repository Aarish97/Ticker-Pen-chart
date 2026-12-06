import React, { useState, useEffect, useRef, useId } from 'react';
import {
  GripVertical,
  Copy,
  Layers,
  ChevronsUp,
  ChevronUp,
  ChevronDown,
  ChevronsDown,
  Check,
  Eye
} from 'lucide-react';
import { LockbtnIcon, UnlockbtnIcon, DeletebtnIcon } from './SidebarIcons';
import ColorStylePicker, { parseColorAndAlpha, isColorTransparent } from './ColorStylePicker';
import { DrawingSettingsModal, HexagonSettingIcon } from './DrawingSettingsModal';
import { ToolbarAlertButton } from './ToolbarAlertButton';
import { announcePanelOpen, subscribeCloseOtherPanels } from '../utils/panelCoordinator';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';
import type { VwapBandsCalcMode, VwapSource, VwapVisibilityOptions } from '../tools/forecasting/anchored-vwap';
import type { BarsPatternMode } from '../tools/forecasting/bars-pattern';

const VWAP_EXTEND_KEY_MAP: ReadonlyArray<readonly [keyof DrawingOverlayData, string]> = [
  ['vwapCalcMode', 'calcMode'],
  ['vwapSource', 'source'],
  ['vwapShowBand1', 'showBand1'],
  ['vwapBandMult1', 'bandMult1'],
  ['vwapShowBand2', 'showBand2'],
  ['vwapBandMult2', 'bandMult2'],
  ['vwapShowBand3', 'showBand3'],
  ['vwapBandMult3', 'bandMult3'],
  ['vwapShowBands', 'showBands'],
  ['vwapShowLabel', 'showLabel'],
  ['vwapBandsOpacity', 'bandsOpacity'],
  ['vwapShowLowerBand1', 'showLowerBand1'],
  ['vwapLowerBand1Color', 'lowerBand1Color'],
  ['vwapLowerBand1Style', 'lowerBand1Style'],
  ['vwapLowerBand1Opacity', 'lowerBand1Opacity'],
  ['vwapShowUpperBand1', 'showUpperBand1'],
  ['vwapUpperBand1Color', 'upperBand1Color'],
  ['vwapUpperBand1Style', 'upperBand1Style'],
  ['vwapUpperBand1Opacity', 'upperBand1Opacity'],
  ['vwapShowBg1', 'showBg1'],
  ['vwapBg1Color', 'bg1Color'],
  ['vwapShowLowerBand2', 'showLowerBand2'],
  ['vwapLowerBand2Color', 'lowerBand2Color'],
  ['vwapLowerBand2Style', 'lowerBand2Style'],
  ['vwapLowerBand2Opacity', 'lowerBand2Opacity'],
  ['vwapShowUpperBand2', 'showUpperBand2'],
  ['vwapUpperBand2Color', 'upperBand2Color'],
  ['vwapUpperBand2Style', 'upperBand2Style'],
  ['vwapUpperBand2Opacity', 'upperBand2Opacity'],
  ['vwapShowLowerBand3', 'showLowerBand3'],
  ['vwapLowerBand3Color', 'lowerBand3Color'],
  ['vwapLowerBand3Style', 'lowerBand3Style'],
  ['vwapLowerBand3Opacity', 'lowerBand3Opacity'],
  ['vwapShowUpperBand3', 'showUpperBand3'],
  ['vwapUpperBand3Color', 'upperBand3Color'],
  ['vwapUpperBand3Style', 'upperBand3Style'],
  ['vwapUpperBand3Opacity', 'upperBand3Opacity'],
  ['vwapVisibility', 'visibility'],
];

const VP_EXTEND_KEY_MAP: Array<[keyof DrawingOverlayData, string]> = [
  ['vpPlacement', 'placement'],
  ['vpVolumeMode', 'volumeMode'],
  ['vpRowsLayout', 'rowsLayout'],
  ['vpRowCount', 'rowCount'],
  ['vpValueAreaPercent', 'valueAreaPercent'],
  ['vpWidthPercent', 'widthPercent'],
  ['vpShowProfile', 'showVolumeProfile'],
  ['vpShowValues', 'showValues'],
  ['vpValuesColor', 'valuesColor'],
  ['vpUpVolumeColor', 'upVolumeColor'],
  ['vpDownVolumeColor', 'downVolumeColor'],
  ['vpVaUpColor', 'vaUpColor'],
  ['vpVaDownColor', 'vaDownColor'],
  ['vpShowVah', 'showVah'],
  ['vpVahColor', 'vahColor'],
  ['vpVahStyle', 'vahStyle'],
  ['vpVahOpacity', 'vahOpacity'],
  ['vpShowVal', 'showVal'],
  ['vpValColor', 'valColor'],
  ['vpValStyle', 'valStyle'],
  ['vpValOpacity', 'valOpacity'],
  ['vpShowPoc', 'showPoc'],
  ['vpPocColor', 'pocColor'],
  ['vpPocStyle', 'pocStyle'],
  ['vpPocOpacity', 'pocOpacity'],
  ['vpShowDevelopingPoc', 'showDevelopingPoc'],
  ['vpDevelopingPocColor', 'developingPocColor'],
  ['vpDevelopingPocStyle', 'developingPocStyle'],
  ['vpDevelopingPocOpacity', 'developingPocOpacity'],
  ['vpShowDevelopingVa', 'showDevelopingVa'],
  ['vpDevelopingVaColor', 'developingVaColor'],
  ['vpDevelopingVaStyle', 'developingVaStyle'],
  ['vpDevelopingVaOpacity', 'developingVaOpacity'],
  ['vpHistogramBoxColor', 'histogramBoxColor'],
  ['vpExtendRight', 'extendRight'],
  ['vpExtendPocRight', 'extendPocRight'],
  ['vpExtendVaRight', 'extendVaRight'],
  ['vpVisibility', 'visibility'],
];

const DEFAULT_VISIBILITY_MAP: VwapVisibilityOptions = {
  seconds: true,
  minutes: true,
  hours: true,
  days: true,
  weeks: true,
  months: true,
};

const EXTRA_TOOL_EXTEND_KEY_MAP: ReadonlyArray<readonly [keyof DrawingOverlayData, string]> = [
  ['arrowSize', 'arrowSize'],
  ['arrowShowBothEnds', 'showBothEnds'],
  ['lineShowMiddlePoint', 'showMiddlePoint'],
  ['lineShowLabel', 'showLabel'],
  ['lineLabelText', 'labelText'],
  ['lineLabelAlign', 'labelAlign'],
  ['lineLabelVAlign', 'labelVAlign'],
  ['labelShowBox', 'labelShowBox'],
  ['labelShowFill', 'labelShowFill'],
  ['labelShowBorder', 'labelShowBorder'],
  ['labelBgColor', 'labelBgColor'],
  ['labelBorderColor', 'labelBorderColor'],
  ['labelTextColor', 'labelTextColor'],
  ['labelFontSize', 'labelFontSize'],
  ['labelBold', 'labelBold'],
  ['labelItalic', 'labelItalic'],
  ['dimensionSymbol', 'dimensionSymbol'],
  ['lineLeftArrow', 'leftArrow'],
  ['lineRightArrow', 'rightArrow'],
  ['horizRayDirection', 'direction'],
  ['shapeShowDimensions', 'showDimensions'],
  ['shapeShowMiddleLine', 'showMiddleLine'],
  ['shapeExtendLeft', 'extendLeft'],
  ['shapeExtendRight', 'extendRight'],
  ['shapeShowCenterPoint', 'showCenterPoint'],
  ['polyShowVertices', 'showVertices'],
  ['polyVertexRadius', 'vertexRadius'],
  ['polyClosed', 'closed'],
  ['pathClosed', 'closed'],
  ['pathShowEndArrow', 'showEndArrow'],
  ['curveShowControlLines', 'showControlLines'],
  ['curveResolution', 'resolution'],
  ['brushSmoothing', 'smoothing'],
  ['markerSize', 'markerSize'],
  ['cycleShowCenterLine', 'showCenterLine'],
  ['gannShowFanLines', 'showFanLines'],
  ['gannEnabledAngles', 'enabledAngles'],
  ['gannBoxLevelsPreset', 'boxLevelsPreset'],
  ['gannPriceLevels', 'priceLevels'],
  ['gannTimeLevels', 'timeLevels'],
  ['flatPosition', 'flatPosition'],
  ['regShowPearsonR', 'showPearsonR'],
  ['regSource', 'source'],
  ['toolVisibility', 'visibility'],
];

export type DrawingCategory = 'line' | 'channel' | 'shape' | 'brush' | 'simple' | 'volume-profile' | 'ghost-feed';

export interface DrawingOverlayData {
  overlayId: string;
  overlayName: string;
  category: DrawingCategory;
  lineColor: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  lineOpacity: number;
  fillColor?: string;
  fillOpacity?: number;
  filled?: boolean;
  upFillColor?: string;
  upFillOpacity?: number;
  downFillColor?: string;
  downFillOpacity?: number;
  vpPlacement?: 'left' | 'right';
  vpVolumeMode?: 'up-down' | 'total' | 'delta';
  vpRowsLayout?: 'number-of-rows' | 'ticks-per-row';
  vpRowCount?: number;
  vpValueAreaPercent?: number;
  vpWidthPercent?: number;
  vpShowProfile?: boolean;
  vpShowValues?: boolean;
  vpValuesColor?: string;
  vpUpVolumeColor?: string;
  vpDownVolumeColor?: string;
  vpVaUpColor?: string;
  vpVaDownColor?: string;
  vpShowVah?: boolean;
  vpVahColor?: string;
  vpVahStyle?: 'solid' | 'dashed' | 'dotted';
  vpVahOpacity?: number;
  vpShowVal?: boolean;
  vpValColor?: string;
  vpValStyle?: 'solid' | 'dashed' | 'dotted';
  vpValOpacity?: number;
  vpShowPoc?: boolean;
  vpPocColor?: string;
  vpPocStyle?: 'solid' | 'dashed' | 'dotted';
  vpPocOpacity?: number;
  vpShowDevelopingPoc?: boolean;
  vpDevelopingPocColor?: string;
  vpDevelopingPocStyle?: 'solid' | 'dashed' | 'dotted';
  vpDevelopingPocOpacity?: number;
  vpShowDevelopingVa?: boolean;
  vpDevelopingVaColor?: string;
  vpDevelopingVaStyle?: 'solid' | 'dashed' | 'dotted';
  vpDevelopingVaOpacity?: number;
  vpHistogramBoxColor?: string;
  vpExtendRight?: boolean;
  vpExtendPocRight?: boolean;
  vpExtendVaRight?: boolean;
  vpVisibility?: VwapVisibilityOptions;
  patternShowLabels?: boolean;
  patternShowRatios?: boolean;
  patternLabelColor?: string;
  patternFontSize?: number;
  patternBold?: boolean;
  patternItalic?: boolean;
  ghostAvgHl?: number;
  ghostVariance?: number;
  ghostAutoAvgHl?: number;
  ghostAutoVariance?: number;
  ghostTickSize?: number;
  ghostUpColor?: string;
  ghostDownColor?: string;
  ghostShowWicks?: boolean;
  ghostShowBorders?: boolean;
  ghostTransparency?: number;
  ghostShowGuideLine?: boolean;
  isAutoLineColor?: boolean;
  openToolSettings?: boolean;
  barsMirrored?: boolean;
  barsFlipped?: boolean;
  barsMode?: BarsPatternMode;
  barsShowWicks?: boolean;
  barsShowBorders?: boolean;
  barsTransparency?: number;
  barsVisibility?: VwapVisibilityOptions;
  toolShowLabels?: boolean;
  toolShowPrices?: boolean;
  toolShowPercentage?: boolean;
  toolShowRange?: boolean;
  toolShowBars?: boolean;
  toolShowDays?: boolean;
  gannShowDiagonals?: boolean;
  gannShowCardinalCross?: boolean;
  gannShowSpiral?: boolean;
  gannExtendLines?: boolean;
  gannDivisions?: number;
  vwapShowBands?: boolean;
  vwapShowLabel?: boolean;
  vwapBandsOpacity?: number;
  vwapCalcMode?: VwapBandsCalcMode;
  vwapSource?: VwapSource;
  vwapShowBand1?: boolean;
  vwapBandMult1?: number;
  vwapShowBand2?: boolean;
  vwapBandMult2?: number;
  vwapShowBand3?: boolean;
  vwapBandMult3?: number;
  vwapShowLowerBand1?: boolean;
  vwapLowerBand1Color?: string;
  vwapLowerBand1Style?: 'solid' | 'dashed' | 'dotted';
  vwapLowerBand1Opacity?: number;
  vwapShowUpperBand1?: boolean;
  vwapUpperBand1Color?: string;
  vwapUpperBand1Style?: 'solid' | 'dashed' | 'dotted';
  vwapUpperBand1Opacity?: number;
  vwapShowBg1?: boolean;
  vwapBg1Color?: string;
  vwapShowLowerBand2?: boolean;
  vwapLowerBand2Color?: string;
  vwapLowerBand2Style?: 'solid' | 'dashed' | 'dotted';
  vwapLowerBand2Opacity?: number;
  vwapShowUpperBand2?: boolean;
  vwapUpperBand2Color?: string;
  vwapUpperBand2Style?: 'solid' | 'dashed' | 'dotted';
  vwapUpperBand2Opacity?: number;
  vwapShowLowerBand3?: boolean;
  vwapLowerBand3Color?: string;
  vwapLowerBand3Style?: 'solid' | 'dashed' | 'dotted';
  vwapLowerBand3Opacity?: number;
  vwapShowUpperBand3?: boolean;
  vwapUpperBand3Color?: string;
  vwapUpperBand3Style?: 'solid' | 'dashed' | 'dotted';
  vwapUpperBand3Opacity?: number;
  vwapVisibility?: VwapVisibilityOptions;
  channelShowMiddleLine?: boolean;
  channelExtendLines?: boolean;
  regUseUpperDeviation?: boolean;
  regUseLowerDeviation?: boolean;
  regUpperDeviation?: number;
  regLowerDeviation?: number;
  lineExtendLeft?: boolean;
  lineExtendRight?: boolean;
  lineShowAngle?: boolean;
  lineShowDistance?: boolean;
  lineShowPriceChange?: boolean;
  lineShowPercentChange?: boolean;
  lineShowBars?: boolean;
  lineShowTime?: boolean;
  lineShowPrice?: boolean;
  lineShowArc?: boolean;
  lineShowDegrees?: boolean;
  arrowSize?: number;
  arrowShowBothEnds?: boolean;
  lineShowMiddlePoint?: boolean;
  lineShowLabel?: boolean;
  lineLabelText?: string;
  lineLabelAlign?: 'left' | 'center' | 'right';
  lineLabelVAlign?: 'top' | 'middle' | 'bottom';
  labelShowBox?: boolean;
  labelShowFill?: boolean;
  labelShowBorder?: boolean;
  labelBgColor?: string;
  labelBorderColor?: string;
  labelTextColor?: string;
  labelFontSize?: number;
  labelBold?: boolean;
  labelItalic?: boolean;
  dimensionSymbol?: string;
  lineLeftArrow?: boolean;
  lineRightArrow?: boolean;
  horizRayDirection?: 'right' | 'left';
  shapeShowDimensions?: boolean;
  shapeShowMiddleLine?: boolean;
  shapeExtendLeft?: boolean;
  shapeExtendRight?: boolean;
  shapeShowCenterPoint?: boolean;
  polyShowVertices?: boolean;
  polyVertexRadius?: number;
  polyClosed?: boolean;
  pathClosed?: boolean;
  pathShowEndArrow?: boolean;
  curveShowControlLines?: boolean;
  curveResolution?: number;
  brushSmoothing?: number;
  markerSize?: number;
  cycleShowCenterLine?: boolean;
  gannShowFanLines?: boolean;
  gannEnabledAngles?: Record<string, boolean>;
  gannBoxLevelsPreset?: 'standard' | 'quarters' | 'eighths' | 'fib';
  gannPriceLevels?: number[];
  gannTimeLevels?: number[];
  flatPosition?: 'top' | 'bottom';
  regShowPearsonR?: boolean;
  regSource?: VwapSource;
  toolVisibility?: VwapVisibilityOptions;
  locked?: boolean;
  points?: Array<{ timestamp?: number; dataIndex?: number; value?: number }>;
  screenX?: number;
  screenY?: number;
}

const LINE_NAMES = new Set([
  'trend-line', 'trendLine',
  'horizontal-line', 'horizontalLine', 'horizontalStraightLine',
  'vertical-line', 'verticalLine', 'verticalStraightLine',
  'ray',
  'arrow',
  'extended-line', 'extendedLine',
  'cross-line', 'crossLine',
  'info-line', 'infoLine',
  'trend-angle', 'trendAngle',
  'horizontal-ray', 'horizontalRay', 'horizontalRayLine',
  'arrow-mark-up', 'arrowMarkUp',
  'arrow-mark-down', 'arrowMarkDown',
  'cyclic-lines', 'cyclicLines',
  'sine-line', 'sineLine',
  'anchored-vwap', 'anchoredVwap',
  'gann-fan', 'gannFan', 'fan'
]);

const CHANNEL_NAMES = new Set([
  'parallel-channel', 'parallelChannel', 'parallelStraightLine',
  'regression-trend', 'regressionTrend',
  'flat-top-bottom', 'flatTopBottom',
  'disjoint-channel', 'disjointChannel'
]);

const SHAPE_NAMES = new Set([
  'rectangle',
  'rotated-rectangle', 'rotatedRectangle',
  'circle',
  'triangle',
  'ellipse',
  'arc',
  'path',
  'polyline',
  'curve',
  'double-curve', 'doubleCurve',
  'xabcd-pattern', 'xabcdPattern',
  'cypher-pattern', 'cypherPattern',
  'abcd-pattern', 'abcdPattern',
  'triangle-pattern', 'trianglePattern',
  'three-drives-pattern', 'threeDrivesPattern',
  'head-and-shoulders', 'headAndShoulders',
  'time-cycles', 'timeCycles',
  'sector', 'projection',
  'bars-pattern', 'barsPattern',
  'gann-box', 'gannBox', 'box',
  'gann-square', 'gannSquare', 'square',
  'price-range', 'priceRange',
  'date-range', 'dateRange',
  'date-price-range', 'datePriceRange',
  'forecast'
]);

const BRUSH_NAMES = new Set([
  'brush',
  'highlighter'
]);

const SIMPLE_TOOL_NAMES = new Set([
  // Annotations
  'anchored-text', 'anchoredText',
  'text-box', 'textBox',
  'price-note', 'priceNote',
  'price-label', 'priceLabel',
  'comment',
  'signpost',
  'emoji'
]);

const VOLUME_PROFILE_NAMES = new Set([
  'fixed-range-volume-profile', 'fixedRangeVolumeProfile',
  'anchored-volume-profile', 'anchoredVolumeProfile'
]);

const GHOST_FEED_NAMES = new Set([
  'ghost-feed', 'ghostFeed'
]);

export function getDrawingCategory(name: string): DrawingCategory | null {
  if (LINE_NAMES.has(name)) return 'line';
  if (CHANNEL_NAMES.has(name)) return 'channel';
  if (SHAPE_NAMES.has(name)) return 'shape';
  if (BRUSH_NAMES.has(name)) return 'brush';
  if (GHOST_FEED_NAMES.has(name)) return 'ghost-feed';
  if (VOLUME_PROFILE_NAMES.has(name)) return 'volume-profile';
  if (SIMPLE_TOOL_NAMES.has(name)) return 'simple';
  return null;
}

export function formatToolTitle(name: string): string {
  if (!name) return 'Drawing';
  const spaced = name
    .replace(/([A-Z])/g, ' $1')
    .replace(/[-_]/g, ' ')
    .trim();
  return spaced
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let cleanHex = hex.replace('#', '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map(char => char + char).join('');
  }
  const num = parseInt(cleanHex, 16);
  if (isNaN(num)) return { r: 41, g: 98, b: 255 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export const DrawingDragToolbar: React.FC = () => {
  const [activeDrawing, setActiveDrawing] = useState<DrawingOverlayData | null>(null);
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number }>({
    x: 64,
    y: 140
  });
  const [isToolbarDragging, setIsToolbarDragging] = useState(false);
  const toolbarDragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Dropdowns
  const [isWidthDropdownOpen, setIsWidthDropdownOpen] = useState(false);
  const [isStyleDropdownOpen, setIsStyleDropdownOpen] = useState(false);
  const [isLayersDropdownOpen, setIsLayersDropdownOpen] = useState(false);
  const [isPatternSettingsOpen, setIsPatternSettingsOpen] = useState(false);
  const [isGhostFeedSettingsOpen, setIsGhostFeedSettingsOpen] = useState(false);
  const [isToolSettingsOpen, setIsToolSettingsOpen] = useState(false);
  const settingsSnapshotRef = useRef<DrawingOverlayData | null>(null);
  const toolbarSubmenuId = useId();
  const [chromeTheme, setChromeTheme] = useState<'light' | 'dark'>(() => (isLightChrome() ? 'light' : 'dark'));
  const isLight = chromeTheme === 'light';

  useEffect(() => {
    return subscribeChromeTheme((effective) => setChromeTheme(effective));
  }, []);

  useEffect(() => {
    return subscribeCloseOtherPanels(`drawing-toolbar-menu-${toolbarSubmenuId}`, 'subdropdown', () => {
      setIsWidthDropdownOpen(false);
      setIsStyleDropdownOpen(false);
      setIsLayersDropdownOpen(false);
    });
  }, [toolbarSubmenuId]);

  useEffect(() => {
    return subscribeCloseOtherPanels('drawing-settings-modal', 'modal', () => {
      setIsPatternSettingsOpen(false);
      setIsGhostFeedSettingsOpen(false);
      setIsToolSettingsOpen(false);
    });
  }, []);

  // References
  const widthBtnRef = useRef<HTMLButtonElement>(null);
  const styleBtnRef = useRef<HTMLButtonElement>(null);

  // Apply real-time update to the active chart
  const applyDrawingUpdate = (updatedProps: Partial<DrawingOverlayData>) => {
    setActiveDrawing(prev => {
      if (!prev) return null;
      const next = { ...prev, ...updatedProps };
      const activeChart = (window as any).__active_chart_instance__;
      if (activeChart) {
        const overlays = typeof activeChart.getOverlays === 'function' ? activeChart.getOverlays() : [];
        const target = overlays.find((o: any) => o.id === next.overlayId);
        if (target) {
          if (!target.extendData) target.extendData = {};
          if (!target.styles) target.styles = {};

          if (updatedProps.lineColor !== undefined || updatedProps.isAutoLineColor === true) {
            if (updatedProps.lineColor === 'auto' || updatedProps.isAutoLineColor === true) {
              target.extendData.lineColor = 'auto';
              delete target.extendData.color;
              delete target.extendData.strokeColor;
              if (target.styles.line) delete target.styles.line.color;
              delete target.styles.color;
              const pts = target.points || next.points || [];
              const isUpDir = pts.length >= 2 ? Number(pts[1]?.value ?? 0) >= Number(pts[0]?.value ?? 0) : true;
              const lowerOvl = (next.overlayName || '').toLowerCase();
              next.lineColor = lowerOvl === 'forecast'
                ? (isUpDir ? '#26a69a' : '#ef5350')
                : (isUpDir ? '#089981' : '#f23645');
              next.isAutoLineColor = true;
            } else if (updatedProps.lineColor !== undefined) {
              target.extendData.lineColor = updatedProps.lineColor;
              target.extendData.color = updatedProps.lineColor;
              target.extendData.strokeColor = updatedProps.lineColor;
              if (!target.styles.line) target.styles.line = {};
              target.styles.line.color = updatedProps.lineColor;
              target.styles.color = updatedProps.lineColor;
              if (Array.isArray(target.styles.lines) && target.styles.lines.length > 0) {
                target.styles.lines.forEach((l: any) => { if (l) l.color = updatedProps.lineColor; });
              }
              if (target.styles.polygon) {
                target.styles.polygon.borderColor = updatedProps.lineColor;
              }
              if (target.styles.rect) {
                target.styles.rect.borderColor = updatedProps.lineColor;
              }
              if (target.styles.circle) {
                target.styles.circle.borderColor = updatedProps.lineColor;
              }
              next.isAutoLineColor = false;
            }
          }
          if (updatedProps.lineOpacity !== undefined) {
            target.extendData.lineOpacity = updatedProps.lineOpacity;
            if ((next.overlayName || '').toLowerCase() === 'highlighter' || (next.overlayName || '').toLowerCase() === 'brush') {
              target.extendData.opacity = updatedProps.lineOpacity;
            }
          }
          if (updatedProps.lineWidth !== undefined) {
            target.extendData.lineWidth = updatedProps.lineWidth;
            target.extendData.size = updatedProps.lineWidth;
            target.extendData.trendlineWidth = updatedProps.lineWidth;
            target.extendData.levelLineWidth = updatedProps.lineWidth;
            target.extendData.medianWidth = updatedProps.lineWidth;
            target.extendData.gridLineWidth = updatedProps.lineWidth;
            target.extendData.channelLineWidth = updatedProps.lineWidth;
            target.extendData.brushSize = updatedProps.lineWidth;
            target.extendData.highlighterWidth = updatedProps.lineWidth;
            target.extendData.borderSize = updatedProps.lineWidth;

            if (!target.styles) target.styles = {};
            target.styles.size = updatedProps.lineWidth;
            target.styles.lineWidth = updatedProps.lineWidth;
            target.styles.borderSize = updatedProps.lineWidth;

            if (!target.styles.line) target.styles.line = {};
            target.styles.line.size = updatedProps.lineWidth;
            target.styles.line.lineWidth = updatedProps.lineWidth;

            if (Array.isArray(target.styles.lines)) {
              target.styles.lines.forEach((l: any) => {
                if (l) {
                  l.size = updatedProps.lineWidth;
                  l.lineWidth = updatedProps.lineWidth;
                }
              });
            }
            if (target.styles.polygon) {
              target.styles.polygon.borderSize = updatedProps.lineWidth;
              target.styles.polygon.size = updatedProps.lineWidth;
            }
            if (target.styles.rect) {
              target.styles.rect.borderSize = updatedProps.lineWidth;
              target.styles.rect.size = updatedProps.lineWidth;
            }
            if (target.styles.circle) {
              target.styles.circle.borderSize = updatedProps.lineWidth;
              target.styles.circle.size = updatedProps.lineWidth;
            }
            if (target.styles.arc) {
              target.styles.arc.borderSize = updatedProps.lineWidth;
              target.styles.arc.size = updatedProps.lineWidth;
            }
          }
          if (updatedProps.lineStyle !== undefined) {
            target.extendData.lineStyle = updatedProps.lineStyle;
            target.extendData.lineDash = updatedProps.lineStyle === 'dashed' ? [6, 6] : updatedProps.lineStyle === 'dotted' ? [2, 3] : [];
            if (!target.styles.line) target.styles.line = {};
            target.styles.line.style = updatedProps.lineStyle;
            target.styles.line.dash = target.extendData.lineDash;
            if (Array.isArray(target.styles.lines) && target.styles.lines.length > 0) {
              target.styles.lines.forEach((l: any) => { if (l) l.style = updatedProps.lineStyle; });
            }
          }
          if (updatedProps.fillColor !== undefined) {
            if (updatedProps.fillColor === 'auto') {
              target.extendData.fillColor = 'auto';
              if (target.styles.polygon) delete target.styles.polygon.color;
              delete target.styles.fillColor;
              if (target.styles.rect) delete target.styles.rect.color;
              if (target.styles.circle) delete target.styles.circle.color;
            } else {
              target.extendData.fillColor = updatedProps.fillColor;
              if (!target.styles.polygon) target.styles.polygon = {};
              target.styles.polygon.color = updatedProps.fillColor;
              target.styles.fillColor = updatedProps.fillColor;
              if (target.styles.rect) target.styles.rect.color = updatedProps.fillColor;
              if (target.styles.circle) target.styles.circle.color = updatedProps.fillColor;
            }
          }
          if (updatedProps.upFillColor !== undefined) {
            target.extendData.upFillColor = updatedProps.upFillColor;
            target.extendData.upperFillColor = updatedProps.upFillColor;
          }
          if (updatedProps.upFillOpacity !== undefined) {
            target.extendData.upFillOpacity = updatedProps.upFillOpacity;
          }
          if (updatedProps.downFillColor !== undefined) {
            target.extendData.downFillColor = updatedProps.downFillColor;
            target.extendData.lowerFillColor = updatedProps.downFillColor;
          }
          if (updatedProps.downFillOpacity !== undefined) {
            target.extendData.downFillOpacity = updatedProps.downFillOpacity;
          }
          if (updatedProps.fillOpacity !== undefined) {
            target.extendData.fillOpacity = updatedProps.fillOpacity;
            if (updatedProps.fillColor === undefined) {
              const lowerOvl = (next.overlayName || '').toLowerCase();
              const isAutoDir = lowerOvl === 'date-price-range' || lowerOvl === 'datepricerange' || lowerOvl === 'forecast';
              const hasCustomFill = Boolean(next.fillColor && next.fillColor !== 'transparent' && next.fillColor !== 'auto');
              if (hasCustomFill) {
                const rgb = hexToRgb(parseColorAndAlpha(next.fillColor!, 0.2).hex);
                const syncedFill = updatedProps.fillOpacity <= 0
                  ? 'transparent'
                  : `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${updatedProps.fillOpacity})`;
                target.extendData.fillColor = syncedFill;
                if (!target.styles.polygon) target.styles.polygon = {};
                target.styles.polygon.color = syncedFill;
                target.styles.fillColor = syncedFill;
                if (target.styles.rect) target.styles.rect.color = syncedFill;
                if (target.styles.circle) target.styles.circle.color = syncedFill;
                next.fillColor = syncedFill;
              } else if (!isAutoDir && updatedProps.fillOpacity > 0) {
                const fallbackHex = next.lineColor && next.lineColor !== 'transparent' && next.lineColor !== 'auto'
                  ? parseColorAndAlpha(next.lineColor, 1).hex
                  : '#2962ff';
                const rgb = hexToRgb(fallbackHex);
                const syncedFill = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${updatedProps.fillOpacity})`;
                target.extendData.fillColor = syncedFill;
                if (!target.styles.polygon) target.styles.polygon = {};
                target.styles.polygon.color = syncedFill;
                target.styles.fillColor = syncedFill;
                if (target.styles.rect) target.styles.rect.color = syncedFill;
                if (target.styles.circle) target.styles.circle.color = syncedFill;
                next.fillColor = syncedFill;
              }
            }
          }
          if (updatedProps.filled !== undefined) {
            target.extendData.filled = updatedProps.filled;
          }
          if (updatedProps.locked !== undefined) {
            target.lock = updatedProps.locked;
            target.extendData.locked = updatedProps.locked;
          }
          for (const [propKey, extendKey] of VP_EXTEND_KEY_MAP) {
            if (updatedProps[propKey] !== undefined) {
              target.extendData[extendKey] = updatedProps[propKey];
            }
          }
          if (updatedProps.vpShowVah !== undefined || updatedProps.vpShowVal !== undefined) {
            const anyVa = (updatedProps.vpShowVah ?? next.vpShowVah ?? false) || (updatedProps.vpShowVal ?? next.vpShowVal ?? false);
            target.extendData.showVahVal = anyVa;
          }
          if (updatedProps.points !== undefined) {
            target.points = updatedProps.points.map((p) => ({ ...p }));
          }
          const lowerOvlScope = (next.overlayName || '').toLowerCase();
          const isInfoLineOvl = lowerOvlScope === 'info-line' || lowerOvlScope === 'infoline';
          const isToolShowBarsOvl = lowerOvlScope === 'date-range' || lowerOvlScope === 'daterange' || lowerOvlScope === 'date-price-range' || lowerOvlScope === 'datepricerange' || lowerOvlScope === 'bars-pattern' || lowerOvlScope === 'barspattern';
          const isShapeOvl = next.category === 'shape' || lowerOvlScope === 'rectangle' || lowerOvlScope === 'rotated-rectangle' || lowerOvlScope === 'rotatedrectangle' || lowerOvlScope === 'circle' || lowerOvlScope === 'ellipse';
          const isChannelOvl = next.category === 'channel' || lowerOvlScope === 'parallel-channel' || lowerOvlScope === 'parallelchannel' || lowerOvlScope === 'parallelstraightline' || lowerOvlScope === 'disjoint-channel' || lowerOvlScope === 'disjointchannel' || lowerOvlScope === 'flat-top-bottom' || lowerOvlScope === 'flattopbottom' || lowerOvlScope === 'regression-trend' || lowerOvlScope === 'regressiontrend';
          const isGannOvl = lowerOvlScope.startsWith('gann') || lowerOvlScope === 'box' || lowerOvlScope === 'fan' || lowerOvlScope === 'square';
          const isPathOvl = lowerOvlScope === 'path';
          const isPolyOvl = lowerOvlScope === 'polyline';
          const isPatternOvl = (lowerOvlScope.includes('pattern') && lowerOvlScope !== 'bars-pattern' && lowerOvlScope !== 'barspattern') || lowerOvlScope === 'head-and-shoulders' || lowerOvlScope === 'headandshoulders';

          if (updatedProps.patternShowLabels !== undefined && isPatternOvl) target.extendData.showLabels = updatedProps.patternShowLabels;
          if (updatedProps.patternShowRatios !== undefined) target.extendData.showRatios = updatedProps.patternShowRatios;
          if (updatedProps.patternLabelColor !== undefined) target.extendData.labelColor = updatedProps.patternLabelColor;
          if (updatedProps.patternFontSize !== undefined) target.extendData.fontSize = updatedProps.patternFontSize;
          if (updatedProps.patternBold !== undefined) target.extendData.bold = updatedProps.patternBold;
          if (updatedProps.patternItalic !== undefined) target.extendData.italic = updatedProps.patternItalic;
          if ('ghostAvgHl' in updatedProps) target.extendData.avgHl = updatedProps.ghostAvgHl;
          if ('ghostVariance' in updatedProps) target.extendData.variance = updatedProps.ghostVariance;
          if (updatedProps.ghostUpColor !== undefined) target.extendData.upColor = updatedProps.ghostUpColor;
          if (updatedProps.ghostDownColor !== undefined) target.extendData.downColor = updatedProps.ghostDownColor;
          if (updatedProps.ghostShowWicks !== undefined) target.extendData.showWicks = updatedProps.ghostShowWicks;
          if (updatedProps.ghostShowBorders !== undefined) target.extendData.showBorders = updatedProps.ghostShowBorders;
          if (updatedProps.ghostTransparency !== undefined) target.extendData.transparency = updatedProps.ghostTransparency;
          if (updatedProps.ghostShowGuideLine !== undefined) target.extendData.showGuideLine = updatedProps.ghostShowGuideLine;
          if (updatedProps.barsMirrored !== undefined) target.extendData.mirrored = updatedProps.barsMirrored;
          if (updatedProps.barsFlipped !== undefined) target.extendData.flipped = updatedProps.barsFlipped;
          if (updatedProps.barsMode !== undefined) target.extendData.mode = updatedProps.barsMode;
          if (updatedProps.barsShowWicks !== undefined) target.extendData.showWicks = updatedProps.barsShowWicks;
          if (updatedProps.barsShowBorders !== undefined) target.extendData.showBorders = updatedProps.barsShowBorders;
          if (updatedProps.barsTransparency !== undefined) target.extendData.transparency = updatedProps.barsTransparency;
          if (updatedProps.barsVisibility !== undefined) target.extendData.visibility = updatedProps.barsVisibility;
          if (updatedProps.toolShowLabels !== undefined && !isPatternOvl) target.extendData.showLabels = updatedProps.toolShowLabels;
          if (updatedProps.toolShowPrices !== undefined) target.extendData.showPrices = updatedProps.toolShowPrices;
          if (updatedProps.toolShowPercentage !== undefined) target.extendData.showPercentage = updatedProps.toolShowPercentage;
          if (updatedProps.toolShowRange !== undefined) target.extendData.showRange = updatedProps.toolShowRange;
          if (updatedProps.toolShowBars !== undefined && isToolShowBarsOvl) target.extendData.showBars = updatedProps.toolShowBars;
          if (updatedProps.toolShowDays !== undefined) target.extendData.showDays = updatedProps.toolShowDays;
          if (updatedProps.gannShowDiagonals !== undefined) target.extendData.showDiagonals = updatedProps.gannShowDiagonals;
          if (updatedProps.gannShowCardinalCross !== undefined) target.extendData.showCardinalCross = updatedProps.gannShowCardinalCross;
          if (updatedProps.gannShowSpiral !== undefined) target.extendData.showSpiral = updatedProps.gannShowSpiral;
          if (updatedProps.gannExtendLines !== undefined && isGannOvl) target.extendData.extendLines = updatedProps.gannExtendLines;
          if (updatedProps.gannDivisions !== undefined) target.extendData.divisions = updatedProps.gannDivisions;
          for (const [propKey, extendKey] of VWAP_EXTEND_KEY_MAP) {
            if (updatedProps[propKey] !== undefined) {
              target.extendData[extendKey] = updatedProps[propKey];
            }
          }
          for (const [propKey, extendKey] of EXTRA_TOOL_EXTEND_KEY_MAP) {
            if (updatedProps[propKey] === undefined) continue;
            if (propKey === 'shapeShowMiddleLine' && isChannelOvl) continue;
            if ((propKey === 'shapeExtendLeft' || propKey === 'shapeExtendRight') && !isShapeOvl) continue;
            if (propKey === 'polyClosed' && !isPolyOvl) continue;
            if (propKey === 'pathClosed' && !isPathOvl) continue;
            target.extendData[extendKey] = updatedProps[propKey];
          }
          if (updatedProps.polyClosed !== undefined && isPolyOvl) {
            target.extendData.__polylineClosed = updatedProps.polyClosed;
          }
          if (updatedProps.curveShowControlLines !== undefined) {
            target.extendData.showControlPoints = updatedProps.curveShowControlLines;
          }
          if (updatedProps.markerSize !== undefined) {
            target.extendData.size = updatedProps.markerSize;
          }
          if (updatedProps.vwapShowBand1 !== undefined) {
            target.extendData.showBands = updatedProps.vwapShowBand1;
            next.vwapShowBands = updatedProps.vwapShowBand1;
          } else if (updatedProps.vwapShowBands !== undefined) {
            target.extendData.showBand1 = updatedProps.vwapShowBands;
            next.vwapShowBand1 = updatedProps.vwapShowBands;
          }
          if (updatedProps.channelShowMiddleLine !== undefined && isChannelOvl) {
            target.extendData.showMiddleLine = updatedProps.channelShowMiddleLine;
            target.extendData.showMedianLine = updatedProps.channelShowMiddleLine;
          }
          if (updatedProps.channelExtendLines !== undefined && !isGannOvl) target.extendData.extendLines = updatedProps.channelExtendLines;
          if (updatedProps.regUseUpperDeviation !== undefined) target.extendData.useUpperDeviation = updatedProps.regUseUpperDeviation;
          if (updatedProps.regUseLowerDeviation !== undefined) target.extendData.useLowerDeviation = updatedProps.regUseLowerDeviation;
          if (updatedProps.regUpperDeviation !== undefined) target.extendData.upperDeviation = updatedProps.regUpperDeviation;
          if (updatedProps.regLowerDeviation !== undefined) target.extendData.lowerDeviation = updatedProps.regLowerDeviation;
          if (updatedProps.lineExtendLeft !== undefined && !isShapeOvl) target.extendData.extendLeft = updatedProps.lineExtendLeft;
          if (updatedProps.lineExtendRight !== undefined && !isShapeOvl) target.extendData.extendRight = updatedProps.lineExtendRight;
          if (updatedProps.lineShowAngle !== undefined) target.extendData.showAngle = updatedProps.lineShowAngle;
          if (isInfoLineOvl) {
            if (updatedProps.lineShowDistance !== undefined) target.extendData.showDistance = updatedProps.lineShowDistance;
          } else {
            delete target.extendData.showDistance;
          }
          if (updatedProps.lineShowPriceChange !== undefined) target.extendData.showPriceChange = updatedProps.lineShowPriceChange;
          if (updatedProps.lineShowPercentChange !== undefined) target.extendData.showPercentChange = updatedProps.lineShowPercentChange;
          if (updatedProps.lineShowBars !== undefined && !isToolShowBarsOvl) target.extendData.showBars = updatedProps.lineShowBars;
          if (updatedProps.lineShowTime !== undefined) target.extendData.showTime = updatedProps.lineShowTime;
          if (updatedProps.lineShowPrice !== undefined) target.extendData.showPrice = updatedProps.lineShowPrice;
          if (updatedProps.lineShowArc !== undefined) target.extendData.showArc = updatedProps.lineShowArc;
          if (updatedProps.lineShowDegrees !== undefined) target.extendData.showDegrees = updatedProps.lineShowDegrees;

          if (typeof activeChart.overrideOverlay === 'function') {
            activeChart.overrideOverlay({
              id: target.id,
              styles: target.styles,
              extendData: target.extendData,
              lock: target.lock,
              ...(updatedProps.points !== undefined ? { points: target.points } : {})
            });
          }
          if (typeof activeChart.updatePane === 'function') {
            activeChart.updatePane(1);
          }
          if (typeof activeChart.invalidate === 'function') {
            activeChart.invalidate();
          }
        }
      }
      return next;
    });
  };

  // Hide overlay
  const handleHideDrawing = () => {
    if (!activeDrawing) return;
    const activeChart = (window as any).__active_chart_instance__;
    if (activeChart && typeof activeChart.overrideOverlay === 'function') {
      activeChart.overrideOverlay({
        id: activeDrawing.overlayId,
        visible: false
      });
      if (typeof activeChart.invalidate === 'function') {
        activeChart.invalidate();
      }
    }
    setActiveDrawing(null);
    window.dispatchEvent(new CustomEvent('update-layer-panel'));
    window.dispatchEvent(new CustomEvent('save-history-state'));
  };

  // Reorder overlay in chart stack
  const reorderActiveDrawing = (action: 'front' | 'forward' | 'backward' | 'back') => {
    if (!activeDrawing) return;
    const activeChart = (window as any).__active_chart_instance__;
    if (!activeChart || typeof activeChart.getOverlays !== 'function') return;

    const allOverlays = activeChart.getOverlays() || [];
    const userOverlays = allOverlays.filter((o: any) => o.id && o.name !== 'future-time-scale');
    if (userOverlays.length <= 1) return;

    const currentVisualList = [...userOverlays].reverse();
    const fromVisualIdx = currentVisualList.findIndex((o: any) => o.id === activeDrawing.overlayId);
    if (fromVisualIdx === -1) return;

    let destVisualIdx = fromVisualIdx;
    if (action === 'front') {
      destVisualIdx = 0;
    } else if (action === 'forward') {
      destVisualIdx = Math.max(0, fromVisualIdx - 1);
    } else if (action === 'backward') {
      destVisualIdx = Math.min(currentVisualList.length - 1, fromVisualIdx + 1);
    } else if (action === 'back') {
      destVisualIdx = currentVisualList.length - 1;
    }

    if (destVisualIdx === fromVisualIdx) return;

    const [movedItem] = currentVisualList.splice(fromVisualIdx, 1);
    currentVisualList.splice(destVisualIdx, 0, movedItem);

    const newActualStack = [...currentVisualList].reverse();

    newActualStack.forEach((o: any, idx: number) => {
      const newZ = (idx + 1) * 10;
      try {
        if (typeof activeChart.overrideOverlay === 'function') {
          activeChart.overrideOverlay({ id: o.id, zLevel: newZ });
        }
      } catch (e) {}
      o.zLevel = newZ;
      if (typeof o.setPrevZLevel === 'function') {
        o.setPrevZLevel(newZ);
      }
    });

    const coreChart = (activeChart as any)._chartApi || activeChart;
    const store = coreChart?._chartStore || (activeChart as any)?._chartStore;
    if (store && store._overlays) {
      try {
        store._overlays.forEach((paneOverlays: any[]) => {
          if (Array.isArray(paneOverlays)) {
            paneOverlays.sort((a, b) => (Number(a.zLevel) || 0) - (Number(b.zLevel) || 0));
          }
        });
        if (typeof store._sortOverlays === 'function') {
          store._sortOverlays();
        }
      } catch (e) {}
    }

    if (typeof activeChart.updatePane === 'function') activeChart.updatePane(1);
    if (typeof activeChart.invalidate === 'function') activeChart.invalidate();

    // Notify layer panel for visual refresh
    window.dispatchEvent(new CustomEvent('reorder-drawing-layer', { detail: { overlayId: activeDrawing.overlayId } }));
    window.dispatchEvent(new CustomEvent('update-layer-panel'));
    setTimeout(() => window.dispatchEvent(new CustomEvent('save-history-state')), 50);
  };

  // Event Listeners
  useEffect(() => {
    const handleOpenToolbar = (e: Event) => {
      const detail = (e as CustomEvent).detail as DrawingOverlayData;
      if (!detail || !detail.overlayId) return;

      const activeChart = (window as any).__active_chart_instance__;
      let targetOverlay: any = null;
      if (activeChart && typeof activeChart.getOverlays === 'function') {
        const overlays = activeChart.getOverlays() || [];
        targetOverlay = overlays.find((o: any) => o.id === detail.overlayId);
      }

      const overlayName = detail.overlayName || targetOverlay?.name || 'trend-line';
      const category = detail.category || getDrawingCategory(overlayName) || 'line';
      const isAnchoredProfile =
        overlayName === 'anchored-volume-profile' ||
        overlayName === 'anchoredVolumeProfile';

      const lowerOvlName = overlayName.toLowerCase();
      const pts = detail.points || targetOverlay?.points || [];
      const isAutoDirTool = lowerOvlName === 'date-price-range' || lowerOvlName === 'datepricerange' || lowerOvlName === 'forecast';
      const isUpDir = pts.length >= 2 ? Number(pts[1]?.value ?? 0) >= Number(pts[0]?.value ?? 0) : true;
      const autoDirLineDefault = lowerOvlName === 'forecast'
        ? (isUpDir ? '#26a69a' : '#ef5350')
        : (isUpDir ? '#089981' : '#f23645');

      const defaultColor = (overlayName === 'arrow-mark-up' || overlayName === 'arrowMarkUp')
        ? '#089981'
        : (overlayName === 'arrow-mark-down' || overlayName === 'arrowMarkDown')
        ? '#f23645'
        : isAutoDirTool
        ? 'auto'
        : '#2962ff';
      const isNoShadeTool = overlayName === 'path' ||
                            overlayName === 'curve' ||
                            overlayName === 'double-curve' ||
                            overlayName === 'doubleCurve' ||
                            overlayName === 'bars-pattern' ||
                            overlayName === 'barsPattern' ||
                            overlayName === 'abcd-pattern' ||
                            overlayName === 'abcdPattern' ||
                            overlayName === 'three-drives-pattern' ||
                            overlayName === 'threeDrivesPattern';
      const isShapeOrChannel = (category === 'shape' || category === 'channel') && !isNoShadeTool;
      const defaultOpacity = 1;
      // 1. Line color: prioritize explicit detail/extendData
      const extendLineColor = detail.lineColor ?? targetOverlay?.extendData?.lineColor ?? targetOverlay?.extendData?.strokeColor ?? targetOverlay?.extendData?.color;
      let rawColor = extendLineColor;
      if (rawColor === undefined) {
        const styleColor = [
          targetOverlay?.styles?.line?.color,
          targetOverlay?.styles?.lines?.[0]?.color,
          targetOverlay?.styles?.color,
          targetOverlay?.styles?.polygon?.borderColor,
          targetOverlay?.styles?.rect?.borderColor,
          targetOverlay?.styles?.circle?.borderColor,
          targetOverlay?.styles?.arc?.borderColor,
          targetOverlay?.styles?.arc?.color
        ].find(c => c && !isColorTransparent(c));
        rawColor = styleColor !== undefined ? styleColor : defaultColor;
      }

      const isAutoLine = rawColor === 'auto';
      const resolvedRawColor = isAutoLine ? autoDirLineDefault : rawColor;
      const isLineNone = !isAutoLine && (isColorTransparent(resolvedRawColor) || detail.lineOpacity === 0 || targetOverlay?.extendData?.lineOpacity === 0);
      const { hex: parsedHex, opacity: parsedLineAlpha } = parseColorAndAlpha(resolvedRawColor, detail.lineOpacity ?? targetOverlay?.extendData?.lineOpacity ?? defaultOpacity);
      const lineAlpha = isLineNone ? 0 : ((detail.lineOpacity !== undefined)
        ? detail.lineOpacity
        : (targetOverlay?.extendData?.lineOpacity !== undefined)
        ? targetOverlay.extendData.lineOpacity
        : (parsedLineAlpha > 0 ? parsedLineAlpha : defaultOpacity));

      // 2. Fill color: prioritize explicit detail/extendData
      const extendFillColor = detail.fillColor ?? targetOverlay?.extendData?.fillColor;
      let rawFillColor = extendFillColor;
      if (rawFillColor === undefined) {
        const styleFill = [
          targetOverlay?.styles?.polygon?.color,
          targetOverlay?.styles?.polygon?.fillColor,
          targetOverlay?.styles?.rect?.fillColor,
          targetOverlay?.styles?.circle?.fillColor
        ].find(f => f && !isColorTransparent(f));
        rawFillColor = styleFill !== undefined
          ? styleFill
          : isAutoDirTool
          ? 'auto'
          : (category === 'channel' ? 'rgba(41, 98, 255, 0.15)' : category === 'shape' ? 'rgba(41, 98, 255, 0.2)' : 'transparent');
      }

      const defaultToolFillOp = lowerOvlName === 'forecast'
        ? 0.1
        : (lowerOvlName === 'date-price-range' || lowerOvlName === 'datepricerange')
        ? 0.22
        : (lowerOvlName === 'date-range' || lowerOvlName === 'daterange')
        ? 0.18
        : (lowerOvlName === 'time-cycles' || lowerOvlName === 'timecycles')
        ? 0.12
        : 0.2;
      const isFillNone = !isShapeOrChannel || (rawFillColor !== 'auto' && isColorTransparent(rawFillColor)) || targetOverlay?.extendData?.filled === false || detail.filled === false || detail.fillOpacity === 0 || targetOverlay?.extendData?.fillOpacity === 0;
      const resolvedFillForAlpha = rawFillColor === 'auto' ? autoDirLineDefault : rawFillColor;
      const { opacity: parsedFillAlpha } = parseColorAndAlpha(resolvedFillForAlpha, detail.fillOpacity ?? targetOverlay?.extendData?.fillOpacity ?? defaultToolFillOp);
      const fillAlpha = isFillNone ? 0 : (detail.fillOpacity ?? targetOverlay?.extendData?.fillOpacity ?? (rawFillColor === 'auto' ? defaultToolFillOp : (parsedFillAlpha > 0 ? parsedFillAlpha : defaultToolFillOp)));

      const widthCandidates = [
        targetOverlay?.extendData?.lineWidth,
        targetOverlay?.extendData?.trendlineWidth,
        targetOverlay?.extendData?.levelLineWidth,
        targetOverlay?.extendData?.medianWidth,
        targetOverlay?.extendData?.gridLineWidth,
        targetOverlay?.extendData?.channelLineWidth,
        targetOverlay?.extendData?.brushSize,
        targetOverlay?.extendData?.highlighterWidth,
        targetOverlay?.extendData?.borderSize,
        targetOverlay?.styles?.line?.size,
        targetOverlay?.styles?.line?.lineWidth,
        targetOverlay?.styles?.lines?.[0]?.size,
        targetOverlay?.styles?.lines?.[0]?.lineWidth,
        targetOverlay?.styles?.polygon?.borderSize,
        targetOverlay?.styles?.rect?.borderSize,
        targetOverlay?.styles?.circle?.borderSize,
        targetOverlay?.styles?.arc?.borderSize,
        targetOverlay?.styles?.lineWidth,
        targetOverlay?.styles?.size,
        targetOverlay?.styles?.borderSize,
        detail.lineWidth
      ];

      const validLineWidth = widthCandidates.find(w => typeof w === 'number' && w > 0) || (overlayName === 'highlighter' ? 20 : (category === 'brush' ? 2 : 1));

      const _isRegression = overlayName === 'regression-trend' || overlayName === 'regressionTrend';
      const defaultUpShade = 'rgba(0, 150, 136, 0.18)';
      const defaultDownShade = 'rgba(239, 83, 80, 0.16)';
      const rawUpFill = detail.upFillColor ?? targetOverlay?.extendData?.upFillColor ?? targetOverlay?.extendData?.upperFillColor ?? defaultUpShade;
      const rawDownFill = detail.downFillColor ?? targetOverlay?.extendData?.downFillColor ?? targetOverlay?.extendData?.lowerFillColor ?? defaultDownShade;

      const { hex: parsedUpHex, opacity: parsedUpAlpha } = parseColorAndAlpha(rawUpFill, 0.18);
      const { hex: parsedDownHex, opacity: parsedDownAlpha } = parseColorAndAlpha(rawDownFill, 0.16);

      const fullData: DrawingOverlayData = {
        overlayId: detail.overlayId,
        overlayName,
        category,
        lineColor: isLineNone ? 'transparent' : (parsedHex || resolvedRawColor),
        isAutoLineColor: isAutoLine,
        lineWidth: validLineWidth,
        lineStyle: targetOverlay?.extendData?.lineStyle || targetOverlay?.styles?.line?.style || detail.lineStyle || 'solid',
        lineOpacity: lineAlpha,
        fillColor: isFillNone ? 'transparent' : (rawFillColor === 'auto' ? 'auto' : rawFillColor),
        fillOpacity: fillAlpha,
        filled: !isFillNone && (targetOverlay?.extendData?.filled ?? detail.filled ?? ((lowerOvlName === 'path' || lowerOvlName === 'gann-box' || lowerOvlName === 'gannbox' || lowerOvlName === 'box') ? false : isShapeOrChannel)),
        upFillColor: parsedUpHex || '#009688',
        upFillOpacity: parsedUpAlpha,
        downFillColor: parsedDownHex || '#ef5350',
        downFillOpacity: parsedDownAlpha,
        vpPlacement: detail.vpPlacement ?? targetOverlay?.extendData?.placement ?? (isAnchoredProfile ? 'right' : 'left'),
        vpVolumeMode: detail.vpVolumeMode ?? targetOverlay?.extendData?.volumeMode ?? 'up-down',
        vpRowsLayout: detail.vpRowsLayout ?? targetOverlay?.extendData?.rowsLayout ?? 'number-of-rows',
        vpRowCount: detail.vpRowCount ?? targetOverlay?.extendData?.rowCount ?? 24,
        vpValueAreaPercent: detail.vpValueAreaPercent ?? targetOverlay?.extendData?.valueAreaPercent ?? 70,
        vpWidthPercent: detail.vpWidthPercent ?? targetOverlay?.extendData?.widthPercent ?? (isAnchoredProfile ? 45 : 30),
        vpShowProfile: detail.vpShowProfile ?? targetOverlay?.extendData?.showVolumeProfile ?? true,
        vpShowValues: detail.vpShowValues ?? targetOverlay?.extendData?.showValues ?? false,
        vpValuesColor: detail.vpValuesColor ?? targetOverlay?.extendData?.valuesColor ?? '#787b86',
        vpUpVolumeColor: detail.vpUpVolumeColor ?? targetOverlay?.extendData?.upVolumeColor ?? 'rgba(8, 153, 129, 0.5)',
        vpDownVolumeColor: detail.vpDownVolumeColor ?? targetOverlay?.extendData?.downVolumeColor ?? 'rgba(218, 52, 102, 0.5)',
        vpVaUpColor: detail.vpVaUpColor ?? targetOverlay?.extendData?.vaUpColor ?? 'rgba(26, 178, 172, 0.86)',
        vpVaDownColor: detail.vpVaDownColor ?? targetOverlay?.extendData?.vaDownColor ?? 'rgba(218, 52, 102, 0.86)',
        vpShowVah: detail.vpShowVah ?? targetOverlay?.extendData?.showVah ?? targetOverlay?.extendData?.showVahVal ?? false,
        vpVahColor: detail.vpVahColor ?? targetOverlay?.extendData?.vahColor ?? '#787b86',
        vpVahStyle: detail.vpVahStyle ?? targetOverlay?.extendData?.vahStyle ?? 'solid',
        vpVahOpacity: detail.vpVahOpacity ?? targetOverlay?.extendData?.vahOpacity ?? 1,
        vpShowVal: detail.vpShowVal ?? targetOverlay?.extendData?.showVal ?? targetOverlay?.extendData?.showVahVal ?? false,
        vpValColor: detail.vpValColor ?? targetOverlay?.extendData?.valColor ?? '#787b86',
        vpValStyle: detail.vpValStyle ?? targetOverlay?.extendData?.valStyle ?? 'solid',
        vpValOpacity: detail.vpValOpacity ?? targetOverlay?.extendData?.valOpacity ?? 1,
        vpShowPoc: detail.vpShowPoc ?? targetOverlay?.extendData?.showPoc ?? true,
        vpPocColor: detail.vpPocColor ?? targetOverlay?.extendData?.pocColor ?? '#e0e3eb',
        vpPocStyle: detail.vpPocStyle ?? targetOverlay?.extendData?.pocStyle ?? 'solid',
        vpPocOpacity: detail.vpPocOpacity ?? targetOverlay?.extendData?.pocOpacity ?? 1,
        vpShowDevelopingPoc: detail.vpShowDevelopingPoc ?? targetOverlay?.extendData?.showDevelopingPoc ?? false,
        vpDevelopingPocColor: detail.vpDevelopingPocColor ?? targetOverlay?.extendData?.developingPocColor ?? '#787b86',
        vpDevelopingPocStyle: detail.vpDevelopingPocStyle ?? targetOverlay?.extendData?.developingPocStyle ?? 'solid',
        vpDevelopingPocOpacity: detail.vpDevelopingPocOpacity ?? targetOverlay?.extendData?.developingPocOpacity ?? 1,
        vpShowDevelopingVa: detail.vpShowDevelopingVa ?? targetOverlay?.extendData?.showDevelopingVa ?? false,
        vpDevelopingVaColor: detail.vpDevelopingVaColor ?? targetOverlay?.extendData?.developingVaColor ?? '#089981',
        vpDevelopingVaStyle: detail.vpDevelopingVaStyle ?? targetOverlay?.extendData?.developingVaStyle ?? 'solid',
        vpDevelopingVaOpacity: detail.vpDevelopingVaOpacity ?? targetOverlay?.extendData?.developingVaOpacity ?? 1,
        vpHistogramBoxColor: detail.vpHistogramBoxColor ?? targetOverlay?.extendData?.histogramBoxColor ?? (isAnchoredProfile ? 'rgba(26, 178, 172, 0.065)' : 'rgba(33, 150, 243, 0.08)'),
        vpExtendRight: detail.vpExtendRight ?? targetOverlay?.extendData?.extendRight ?? isAnchoredProfile,
        vpExtendPocRight: detail.vpExtendPocRight ?? targetOverlay?.extendData?.extendPocRight ?? isAnchoredProfile,
        vpExtendVaRight: detail.vpExtendVaRight ?? targetOverlay?.extendData?.extendVaRight ?? false,
        vpVisibility: detail.vpVisibility ?? targetOverlay?.extendData?.visibility ?? {
          seconds: true,
          minutes: true,
          hours: true,
          days: true,
          weeks: true,
          months: true,
        },
        patternShowLabels: detail.patternShowLabels ?? targetOverlay?.extendData?.showLabels ?? true,
        patternShowRatios: detail.patternShowRatios ?? targetOverlay?.extendData?.showRatios ?? true,
        patternLabelColor: detail.patternLabelColor ?? targetOverlay?.extendData?.labelColor ?? '#ffffff',
        patternFontSize: detail.patternFontSize ?? targetOverlay?.extendData?.fontSize ?? 11,
        patternBold: detail.patternBold ?? targetOverlay?.extendData?.bold ?? true,
        patternItalic: detail.patternItalic ?? targetOverlay?.extendData?.italic ?? false,
        ghostAvgHl: detail.ghostAvgHl ?? targetOverlay?.extendData?.avgHl,
        ghostVariance: detail.ghostVariance ?? targetOverlay?.extendData?.variance,
        ghostAutoAvgHl: detail.ghostAutoAvgHl ?? 100,
        ghostAutoVariance: detail.ghostAutoVariance ?? 72,
        ghostTickSize: detail.ghostTickSize ?? 0.01,
        ghostUpColor: detail.ghostUpColor ?? targetOverlay?.extendData?.upColor ?? '#089981',
        ghostDownColor: detail.ghostDownColor ?? targetOverlay?.extendData?.downColor ?? '#f23645',
        ghostShowWicks: detail.ghostShowWicks ?? targetOverlay?.extendData?.showWicks ?? true,
        ghostShowBorders: detail.ghostShowBorders ?? targetOverlay?.extendData?.showBorders ?? true,
        ghostTransparency: detail.ghostTransparency ?? targetOverlay?.extendData?.transparency ?? 55,
        ghostShowGuideLine: detail.ghostShowGuideLine ?? targetOverlay?.extendData?.showGuideLine ?? true,
        barsMirrored: targetOverlay?.extendData?.mirrored ?? false,
        barsFlipped: targetOverlay?.extendData?.flipped ?? false,
        barsMode: targetOverlay?.extendData?.mode ?? 'bars',
        barsShowWicks: targetOverlay?.extendData?.showWicks ?? true,
        barsShowBorders: targetOverlay?.extendData?.showBorders ?? true,
        barsTransparency: targetOverlay?.extendData?.transparency ?? 55,
        barsVisibility: targetOverlay?.extendData?.visibility ?? {
          seconds: true,
          minutes: true,
          hours: true,
          days: true,
          weeks: true,
          months: true,
        },
        toolShowLabels: targetOverlay?.extendData?.showLabels ?? !(lowerOvlName === 'cyclic-lines' || lowerOvlName === 'cycliclines' || lowerOvlName === 'sine-line' || lowerOvlName === 'sineline'),
        toolShowPrices: targetOverlay?.extendData?.showPrices ?? true,
        toolShowPercentage: targetOverlay?.extendData?.showPercentage ?? true,
        toolShowRange: targetOverlay?.extendData?.showRange ?? true,
        toolShowBars: targetOverlay?.extendData?.showBars ?? (lowerOvlName === 'date-range' || lowerOvlName === 'daterange' || lowerOvlName === 'date-price-range' || lowerOvlName === 'datepricerange' || lowerOvlName === 'bars-pattern' || lowerOvlName === 'barspattern'),
        toolShowDays: targetOverlay?.extendData?.showDays ?? true,
        gannShowDiagonals: targetOverlay?.extendData?.showDiagonals ?? true,
        gannShowCardinalCross: targetOverlay?.extendData?.showCardinalCross ?? true,
        gannShowSpiral: targetOverlay?.extendData?.showSpiral ?? false,
        gannExtendLines: targetOverlay?.extendData?.extendLines ?? true,
        gannDivisions: targetOverlay?.extendData?.divisions ?? 8,
        vwapCalcMode: targetOverlay?.extendData?.calcMode ?? 'stdDev',
        vwapSource: targetOverlay?.extendData?.source ?? 'hlc3',
        vwapShowBand1: targetOverlay?.extendData?.showBand1 ?? targetOverlay?.extendData?.showBands ?? true,
        vwapBandMult1: targetOverlay?.extendData?.bandMult1 ?? 1,
        vwapShowBand2: targetOverlay?.extendData?.showBand2 ?? false,
        vwapBandMult2: targetOverlay?.extendData?.bandMult2 ?? 2,
        vwapShowBand3: targetOverlay?.extendData?.showBand3 ?? false,
        vwapBandMult3: targetOverlay?.extendData?.bandMult3 ?? 3,
        vwapShowBands: targetOverlay?.extendData?.showBand1 ?? targetOverlay?.extendData?.showBands ?? true,
        vwapShowLabel: targetOverlay?.extendData?.showLabel ?? true,
        vwapBandsOpacity: targetOverlay?.extendData?.bandsOpacity ?? 0.08,
        vwapShowLowerBand1: targetOverlay?.extendData?.showLowerBand1 ?? true,
        vwapLowerBand1Color: targetOverlay?.extendData?.lowerBand1Color ?? '#4caf50',
        vwapLowerBand1Style: targetOverlay?.extendData?.lowerBand1Style ?? 'solid',
        vwapLowerBand1Opacity: targetOverlay?.extendData?.lowerBand1Opacity ?? 1,
        vwapShowUpperBand1: targetOverlay?.extendData?.showUpperBand1 ?? true,
        vwapUpperBand1Color: targetOverlay?.extendData?.upperBand1Color ?? '#4caf50',
        vwapUpperBand1Style: targetOverlay?.extendData?.upperBand1Style ?? 'solid',
        vwapUpperBand1Opacity: targetOverlay?.extendData?.upperBand1Opacity ?? 1,
        vwapShowBg1: targetOverlay?.extendData?.showBg1 ?? true,
        vwapBg1Color: targetOverlay?.extendData?.bg1Color ?? 'rgba(76, 175, 80, 0.08)',
        vwapShowLowerBand2: targetOverlay?.extendData?.showLowerBand2 ?? true,
        vwapLowerBand2Color: targetOverlay?.extendData?.lowerBand2Color ?? '#808000',
        vwapLowerBand2Style: targetOverlay?.extendData?.lowerBand2Style ?? 'solid',
        vwapLowerBand2Opacity: targetOverlay?.extendData?.lowerBand2Opacity ?? 1,
        vwapShowUpperBand2: targetOverlay?.extendData?.showUpperBand2 ?? true,
        vwapUpperBand2Color: targetOverlay?.extendData?.upperBand2Color ?? '#808000',
        vwapUpperBand2Style: targetOverlay?.extendData?.upperBand2Style ?? 'solid',
        vwapUpperBand2Opacity: targetOverlay?.extendData?.upperBand2Opacity ?? 1,
        vwapShowLowerBand3: targetOverlay?.extendData?.showLowerBand3 ?? true,
        vwapLowerBand3Color: targetOverlay?.extendData?.lowerBand3Color ?? '#00897b',
        vwapLowerBand3Style: targetOverlay?.extendData?.lowerBand3Style ?? 'solid',
        vwapLowerBand3Opacity: targetOverlay?.extendData?.lowerBand3Opacity ?? 1,
        vwapShowUpperBand3: targetOverlay?.extendData?.showUpperBand3 ?? true,
        vwapUpperBand3Color: targetOverlay?.extendData?.upperBand3Color ?? '#00897b',
        vwapUpperBand3Style: targetOverlay?.extendData?.upperBand3Style ?? 'solid',
        vwapUpperBand3Opacity: targetOverlay?.extendData?.upperBand3Opacity ?? 1,
        vwapVisibility: targetOverlay?.extendData?.visibility ?? {
          seconds: true,
          minutes: true,
          hours: true,
          days: true,
          weeks: true,
          months: true,
        },
        channelShowMiddleLine: targetOverlay?.extendData?.showMiddleLine ?? targetOverlay?.extendData?.showMedianLine ?? true,
        channelExtendLines: targetOverlay?.extendData?.extendLines ?? false,
        regUseUpperDeviation: targetOverlay?.extendData?.useUpperDeviation ?? true,
        regUseLowerDeviation: targetOverlay?.extendData?.useLowerDeviation ?? true,
        regUpperDeviation: targetOverlay?.extendData?.upperDeviation ?? 2,
        regLowerDeviation: targetOverlay?.extendData?.lowerDeviation ?? 2,
        lineExtendLeft: targetOverlay?.extendData?.extendLeft ?? false,
        lineExtendRight: targetOverlay?.extendData?.extendRight ?? false,
        lineShowAngle: targetOverlay?.extendData?.showAngle ?? (lowerOvlName === 'info-line' || lowerOvlName === 'infoline'),
        lineShowDistance: (lowerOvlName === 'info-line' || lowerOvlName === 'infoline') ? (targetOverlay?.extendData?.showDistance ?? true) : false,
        lineShowPriceChange: targetOverlay?.extendData?.showPriceChange ?? (lowerOvlName === 'info-line' || lowerOvlName === 'infoline'),
        lineShowPercentChange: targetOverlay?.extendData?.showPercentChange ?? (lowerOvlName === 'info-line' || lowerOvlName === 'infoline'),
        lineShowBars: targetOverlay?.extendData?.showBars ?? (lowerOvlName === 'info-line' || lowerOvlName === 'infoline'),
        lineShowTime: targetOverlay?.extendData?.showTime ?? (lowerOvlName === 'vertical-line' || lowerOvlName === 'verticalline' || lowerOvlName === 'verticalstraightline' || lowerOvlName === 'cross-line' || lowerOvlName === 'crossline'),
        lineShowPrice: targetOverlay?.extendData?.showPrice ?? true,
        lineShowArc: targetOverlay?.extendData?.showArc ?? true,
        lineShowDegrees: targetOverlay?.extendData?.showDegrees ?? true,
        arrowSize: targetOverlay?.extendData?.arrowSize ?? 12,
        arrowShowBothEnds: targetOverlay?.extendData?.showBothEnds ?? false,
        lineShowMiddlePoint: targetOverlay?.extendData?.showMiddlePoint ?? false,
        lineShowLabel: targetOverlay?.extendData?.showLabel ?? true,
        lineLabelText: targetOverlay?.extendData?.labelText ?? '',
        lineLabelAlign: targetOverlay?.extendData?.labelAlign ?? 'center',
        lineLabelVAlign: targetOverlay?.extendData?.labelVAlign,
        labelShowBox: targetOverlay?.extendData?.labelShowBox ?? true,
        labelShowFill: targetOverlay?.extendData?.labelShowFill ?? true,
        labelShowBorder: targetOverlay?.extendData?.labelShowBorder ?? true,
        labelBgColor: targetOverlay?.extendData?.labelBgColor,
        labelBorderColor: targetOverlay?.extendData?.labelBorderColor,
        labelTextColor: targetOverlay?.extendData?.labelTextColor ?? '#ffffff',
        labelFontSize: targetOverlay?.extendData?.labelFontSize ?? 11,
        labelBold: targetOverlay?.extendData?.labelBold ?? true,
        labelItalic: targetOverlay?.extendData?.labelItalic ?? false,
        dimensionSymbol: targetOverlay?.extendData?.dimensionSymbol ?? (lowerOvlName === 'circle' ? 'R:' : 'Δ'),
        lineLeftArrow: targetOverlay?.extendData?.leftArrow ?? false,
        lineRightArrow: targetOverlay?.extendData?.rightArrow ?? false,
        horizRayDirection: targetOverlay?.extendData?.direction ?? 'right',
        shapeShowDimensions: targetOverlay?.extendData?.showDimensions ?? false,
        shapeShowMiddleLine: targetOverlay?.extendData?.showMiddleLine ?? false,
        shapeExtendLeft: targetOverlay?.extendData?.extendLeft ?? false,
        shapeExtendRight: targetOverlay?.extendData?.extendRight ?? false,
        shapeShowCenterPoint: targetOverlay?.extendData?.showCenterPoint ?? (lowerOvlName === 'circle'),
        polyShowVertices: targetOverlay?.extendData?.showVertices ?? true,
        polyVertexRadius: targetOverlay?.extendData?.vertexRadius ?? 4,
        polyClosed: targetOverlay?.extendData?.closed ?? targetOverlay?.extendData?.__polylineClosed ?? false,
        pathClosed: targetOverlay?.extendData?.closed ?? false,
        pathShowEndArrow: targetOverlay?.extendData?.showEndArrow ?? true,
        curveShowControlLines: targetOverlay?.extendData?.showControlLines ?? targetOverlay?.extendData?.showControlPoints ?? false,
        curveResolution: targetOverlay?.extendData?.resolution ?? 50,
        brushSmoothing: targetOverlay?.extendData?.smoothing ?? 0.5,
        markerSize: targetOverlay?.extendData?.markerSize ?? targetOverlay?.extendData?.size ?? 16,
        cycleShowCenterLine: targetOverlay?.extendData?.showCenterLine ?? true,
        gannShowFanLines: targetOverlay?.extendData?.showFanLines ?? false,
        gannEnabledAngles: targetOverlay?.extendData?.enabledAngles,
        gannBoxLevelsPreset: targetOverlay?.extendData?.boxLevelsPreset ?? 'standard',
        gannPriceLevels: targetOverlay?.extendData?.priceLevels,
        gannTimeLevels: targetOverlay?.extendData?.timeLevels,
        flatPosition: targetOverlay?.extendData?.flatPosition ?? 'top',
        regShowPearsonR: targetOverlay?.extendData?.showPearsonR ?? false,
        regSource: targetOverlay?.extendData?.source ?? 'close',
        toolVisibility: targetOverlay?.extendData?.visibility ?? { ...DEFAULT_VISIBILITY_MAP },
        locked: targetOverlay?.lock ?? targetOverlay?.extendData?.locked ?? detail.locked ?? false,
        points: pts,
        screenX: detail.screenX,
        screenY: detail.screenY
      };

      const isPatName = lowerOvlName.includes('pattern') && lowerOvlName !== 'bars-pattern' && lowerOvlName !== 'barspattern'
        || lowerOvlName === 'head-and-shoulders' || lowerOvlName === 'headandshoulders';

      setActiveDrawing(fullData);
      if ((detail as any).openGhostFeedSettings) {
        settingsSnapshotRef.current = {
          ...fullData,
          points: fullData.points ? fullData.points.map((p) => ({ ...p })) : undefined,
        };
        announcePanelOpen('drawing-settings-modal', 'modal');
        setIsGhostFeedSettingsOpen(true);
        setIsToolSettingsOpen(false);
        setIsPatternSettingsOpen(false);
      } else if ((detail as any).openToolSettings) {
        settingsSnapshotRef.current = {
          ...fullData,
          points: fullData.points ? fullData.points.map((p) => ({ ...p })) : undefined,
        };
        announcePanelOpen('drawing-settings-modal', 'modal');
        if (isPatName) {
          setIsPatternSettingsOpen(true);
          setIsToolSettingsOpen(false);
        } else {
          setIsToolSettingsOpen(true);
          setIsPatternSettingsOpen(false);
        }
        setIsGhostFeedSettingsOpen(false);
      } else if (!activeDrawing || activeDrawing.overlayId !== detail.overlayId) {
        setIsGhostFeedSettingsOpen(false);
        setIsToolSettingsOpen(false);
        setIsPatternSettingsOpen(false);
      }

      setToolbarPos(curr => {
        if (curr && activeDrawing && activeDrawing.overlayId === detail.overlayId) {
          return curr;
        }
        return {
          x: 64,
          y: 140
        };
      });
    };

    const handleCloseToolbar = (e?: Event) => {
      const detail = (e as CustomEvent)?.detail;
      setActiveDrawing(prev => {
        if (!detail || !detail.overlayId || (prev && prev.overlayId === detail.overlayId)) {
          return null;
        }
        return null;
      });
      setIsWidthDropdownOpen(false);
      setIsStyleDropdownOpen(false);
      setIsLayersDropdownOpen(false);
      setIsPatternSettingsOpen(false);
      setIsGhostFeedSettingsOpen(false);
      setIsToolSettingsOpen(false);
    };

    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        !target.closest('.custom-drawing-drag-toolbar') &&
        !target.closest('.settings-modal-box') &&
        !target.closest('.color-style-picker-portal') &&
        !target.closest('.color-picker-portal')
      ) {
        setIsWidthDropdownOpen(false);
        setIsStyleDropdownOpen(false);
        setIsLayersDropdownOpen(false);
      }
    };

    window.addEventListener('open-drawing-toolbar', handleOpenToolbar);
    window.addEventListener('close-drawing-toolbar', handleCloseToolbar);
    window.addEventListener('close-all-toolbars', handleCloseToolbar);
    window.addEventListener('active-tool-change', handleCloseToolbar);
    window.addEventListener('cursor-mode-change', handleCloseToolbar);
    window.addEventListener('tickerpen-draw-start', handleCloseToolbar);
    document.addEventListener('mousedown', handleDocumentClick);

    return () => {
      window.removeEventListener('open-drawing-toolbar', handleOpenToolbar);
      window.removeEventListener('close-drawing-toolbar', handleCloseToolbar);
      window.removeEventListener('close-all-toolbars', handleCloseToolbar);
      window.removeEventListener('active-tool-change', handleCloseToolbar);
      window.removeEventListener('cursor-mode-change', handleCloseToolbar);
      window.removeEventListener('tickerpen-draw-start', handleCloseToolbar);
      document.removeEventListener('mousedown', handleDocumentClick);
    };
  }, [activeDrawing, toolbarSubmenuId]);

  // Toolbar Drag Handlers
  const handleToolbarDragStart = (e: React.MouseEvent) => {
    setIsToolbarDragging(true);
    toolbarDragStartRef.current = {
      x: e.clientX - toolbarPos.x,
      y: e.clientY - toolbarPos.y
    };
    e.preventDefault();
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isToolbarDragging) {
        setToolbarPos({
          x: Math.max(48, Math.min(window.innerWidth - 320, e.clientX - toolbarDragStartRef.current.x)),
          y: Math.max(42, Math.min(window.innerHeight - 50, e.clientY - toolbarDragStartRef.current.y))
        });
      }
    };

    const handleMouseUp = () => {
      setIsToolbarDragging(false);
    };

    if (isToolbarDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isToolbarDragging]);

  useEffect(() => {
    const handleResize = () => {
      setToolbarPos(curr => {
        if (!curr) return curr;
        return {
          x: Math.max(48, Math.min(window.innerWidth - 320, curr.x)),
          y: Math.max(42, Math.min(window.innerHeight - 50, curr.y))
        };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Actions
  const handleDeleteDrawing = () => {
    if (!activeDrawing) return;
    const activeChart = (window as any).__active_chart_instance__;
    if (activeChart && typeof activeChart.removeOverlay === 'function') {
      try {
        activeChart.removeOverlay({ id: activeDrawing.overlayId });
      } catch (e) { }
      if (typeof activeChart.updatePane === 'function') {
        activeChart.updatePane(1);
      }
      if (typeof activeChart.invalidate === 'function') {
        activeChart.invalidate();
      }
    }
    setActiveDrawing(null);
  };

  const handleToggleLock = () => {
    if (!activeDrawing) return;
    const nextLocked = !activeDrawing.locked;
    applyDrawingUpdate({ locked: nextLocked });
  };

  const handleCloneDrawing = () => {
    if (!activeDrawing) return;
    const activeChart = (window as any).__active_chart_instance__;
    if (!activeChart) return;

    const overlays = typeof activeChart.getOverlays === 'function' ? activeChart.getOverlays() : [];
    const target = overlays.find((o: any) => o.id === activeDrawing.overlayId);
    if (!target) return;

    const clonedPoints = (target.points || []).map((pt: any) => {
      let nextVal = pt.value;
      if (typeof nextVal === 'number') {
        nextVal = nextVal * 0.998;
      }
      let nextIndex = pt.dataIndex;
      if (typeof nextIndex === 'number') {
        nextIndex = nextIndex + 3;
      }
      return {
        ...pt,
        value: nextVal,
        dataIndex: nextIndex,
        timestamp: pt.timestamp ? pt.timestamp + 3 * 60000 : undefined
      };
    });

    if (typeof activeChart.createOverlay === 'function') {
      try {
        activeChart.createOverlay({
          name: target.name,
          points: clonedPoints,
          styles: JSON.parse(JSON.stringify(target.styles || {})),
          extendData: JSON.parse(JSON.stringify(target.extendData || {}))
        });
        if (typeof activeChart.updatePane === 'function') {
          activeChart.updatePane(1);
        }
        if (typeof activeChart.invalidate === 'function') {
          activeChart.invalidate();
        }
      } catch (e) { }
    }
  };

  if (!activeDrawing) return null;

  const isSimpleTool = activeDrawing.category === 'simple';
  const isVolumeProfile = activeDrawing.category === 'volume-profile';
  const isGhostFeed = activeDrawing.category === 'ghost-feed';
  const isFixedRangeProfile =
    activeDrawing.overlayName === 'fixed-range-volume-profile' ||
    activeDrawing.overlayName === 'fixedRangeVolumeProfile';
  const isBrushTool = activeDrawing.category === 'brush';
  const isHighlighter = activeDrawing.overlayName === 'highlighter';
  const isChannel = activeDrawing.category === 'channel';
  const isShape = activeDrawing.category === 'shape';
  const isArrowMark = activeDrawing.overlayName === 'arrow-mark-up' ||
                      activeDrawing.overlayName === 'arrowMarkUp' ||
                      activeDrawing.overlayName === 'arrow-mark-down' ||
                      activeDrawing.overlayName === 'arrowMarkDown';
  const isRegression = activeDrawing.overlayName === 'regression-trend' ||
                       activeDrawing.overlayName === 'regressionTrend';
  const isNoShadeTool = activeDrawing.overlayName === 'path' ||
                        activeDrawing.overlayName === 'curve' ||
                        activeDrawing.overlayName === 'double-curve' ||
                        activeDrawing.overlayName === 'doubleCurve' ||
                        activeDrawing.overlayName === 'abcd-pattern' ||
                        activeDrawing.overlayName === 'abcdPattern' ||
                        activeDrawing.overlayName === 'three-drives-pattern' ||
                        activeDrawing.overlayName === 'threeDrivesPattern' ||
                        activeDrawing.overlayName === 'bars-pattern' ||
                        activeDrawing.overlayName === 'barsPattern';
  const isPatternTool = activeDrawing.overlayName === 'xabcd-pattern' ||
                        activeDrawing.overlayName === 'xabcdPattern' ||
                        activeDrawing.overlayName === 'cypher-pattern' ||
                        activeDrawing.overlayName === 'cypherPattern' ||
                        activeDrawing.overlayName === 'abcd-pattern' ||
                        activeDrawing.overlayName === 'abcdPattern' ||
                        activeDrawing.overlayName === 'triangle-pattern' ||
                        activeDrawing.overlayName === 'trianglePattern' ||
                        activeDrawing.overlayName === 'three-drives-pattern' ||
                        activeDrawing.overlayName === 'threeDrivesPattern' ||
                        activeDrawing.overlayName === 'head-and-shoulders' ||
                        activeDrawing.overlayName === 'headAndShoulders';
  const _hasPatternRatios = activeDrawing.overlayName === 'xabcd-pattern' ||
                            activeDrawing.overlayName === 'xabcdPattern' ||
                            activeDrawing.overlayName === 'cypher-pattern' ||
                            activeDrawing.overlayName === 'cypherPattern' ||
                            activeDrawing.overlayName === 'abcd-pattern' ||
                            activeDrawing.overlayName === 'abcdPattern' ||
                            activeDrawing.overlayName === 'three-drives-pattern' ||
                            activeDrawing.overlayName === 'threeDrivesPattern';

  const lowerToolName = activeDrawing.overlayName.toLowerCase();
  const isBarsPattern = lowerToolName === 'bars-pattern' || lowerToolName === 'barspattern';
  const isGannBox = lowerToolName === 'gann-box' || lowerToolName === 'gannbox' || lowerToolName === 'box';
  const isDateRange = lowerToolName === 'date-range' || lowerToolName === 'daterange';
  const isDatePriceRange = lowerToolName === 'date-price-range' || lowerToolName === 'datepricerange';
  const isForecastTool = lowerToolName === 'forecast';
  const isTimeCycles = lowerToolName === 'time-cycles' || lowerToolName === 'timecycles';
  const isInfoLineTool = lowerToolName === 'info-line' || lowerToolName === 'infoline';
  const isVerticalLineTool = lowerToolName === 'vertical-line' || lowerToolName === 'verticalline' || lowerToolName === 'verticalstraightline';
  const isCrossLineTool = lowerToolName === 'cross-line' || lowerToolName === 'crossline';

  const hasToolSettingsPanel = !isSimpleTool && !isGhostFeed && !isPatternTool;

  const fillPickerDisplayColor = activeDrawing.fillColor === 'auto'
    ? activeDrawing.lineColor
    : (activeDrawing.fillColor || 'transparent');

  const widthOptions = isHighlighter
    ? [8, 14, 20, 28, 36]
    : isBrushTool
    ? [1, 2, 4, 8, 12]
    : [1, 2, 3, 4];

  const isNearBottom = toolbarPos.y + 38 + 180 > window.innerHeight - 10;
  const isNearRight = toolbarPos.x + 180 > window.innerWidth - 10;

  const isSettingsModalOpen = isToolSettingsOpen || isGhostFeedSettingsOpen || isPatternSettingsOpen;

  const openDrawingSettingsModal = (mode: 'ghost' | 'pattern' | 'tool') => {
    settingsSnapshotRef.current = {
      ...activeDrawing,
      points: activeDrawing.points ? activeDrawing.points.map((p) => ({ ...p })) : undefined,
    };
    setIsWidthDropdownOpen(false);
    setIsStyleDropdownOpen(false);
    setIsLayersDropdownOpen(false);
    announcePanelOpen('drawing-settings-modal', 'modal');
    setIsGhostFeedSettingsOpen(mode === 'ghost');
    setIsPatternSettingsOpen(mode === 'pattern');
    setIsToolSettingsOpen(mode === 'tool');
  };

  const closeSettingsModal = () => {
    setIsToolSettingsOpen(false);
    setIsGhostFeedSettingsOpen(false);
    setIsPatternSettingsOpen(false);
  };

  const handleCancelSettingsModal = () => {
    if (settingsSnapshotRef.current) {
      applyDrawingUpdate(settingsSnapshotRef.current);
    }
    closeSettingsModal();
  };

  const handleDefaultsSettingsModal = () => {
    if (isVolumeProfile) {
      const isAnchored = !isFixedRangeProfile;
      applyDrawingUpdate({
        vpRowsLayout: 'number-of-rows',
        vpRowCount: 24,
        vpVolumeMode: 'up-down',
        vpValueAreaPercent: 70,
        vpPlacement: isAnchored ? 'right' : 'left',
        vpWidthPercent: isAnchored ? 45 : 30,
        vpShowProfile: true,
        vpShowValues: false,
        vpValuesColor: '#787b86',
        vpUpVolumeColor: 'rgba(8, 153, 129, 0.5)',
        vpDownVolumeColor: 'rgba(218, 52, 102, 0.5)',
        vpVaUpColor: 'rgba(26, 178, 172, 0.86)',
        vpVaDownColor: 'rgba(218, 52, 102, 0.86)',
        vpShowVah: false,
        vpVahColor: '#787b86',
        vpVahStyle: 'solid',
        vpVahOpacity: 1,
        vpShowVal: false,
        vpValColor: '#787b86',
        vpValStyle: 'solid',
        vpValOpacity: 1,
        vpShowPoc: true,
        vpPocColor: '#e0e3eb',
        vpPocStyle: 'solid',
        vpPocOpacity: 1,
        vpShowDevelopingPoc: false,
        vpDevelopingPocColor: '#787b86',
        vpDevelopingPocStyle: 'solid',
        vpDevelopingPocOpacity: 1,
        vpShowDevelopingVa: false,
        vpDevelopingVaColor: '#089981',
        vpDevelopingVaStyle: 'solid',
        vpDevelopingVaOpacity: 1,
        vpHistogramBoxColor: isAnchored ? 'rgba(26, 178, 172, 0.065)' : 'rgba(33, 150, 243, 0.08)',
        vpExtendRight: isAnchored,
        vpExtendPocRight: isAnchored,
        vpExtendVaRight: false,
        vpVisibility: {
          seconds: true,
          minutes: true,
          hours: true,
          days: true,
          weeks: true,
          months: true,
        },
      });
      return;
    }
    if (isGhostFeed) {
      applyDrawingUpdate({
        ghostAvgHl: undefined,
        ghostVariance: undefined,
        ghostUpColor: '#089981',
        ghostDownColor: '#f23645',
        ghostShowWicks: true,
        ghostShowBorders: true,
        ghostTransparency: 55,
        ghostShowGuideLine: true,
      });
      return;
    }
    if (isBarsPattern) {
      applyDrawingUpdate({
        lineColor: '#2962ff',
        lineWidth: 1,
        lineStyle: 'solid',
        lineOpacity: 1,
        barsMirrored: false,
        barsFlipped: false,
        barsMode: 'bars',
        barsShowWicks: true,
        barsShowBorders: true,
        barsTransparency: 55,
        barsVisibility: {
          seconds: true,
          minutes: true,
          hours: true,
          days: true,
          weeks: true,
          months: true,
        },
      });
      return;
    }
    if (isDatePriceRange || isForecastTool) {
      applyDrawingUpdate({
        lineColor: 'auto',
        lineOpacity: 1,
        lineWidth: 1,
        lineStyle: 'solid',
        fillColor: 'auto',
        filled: true,
        fillOpacity: isForecastTool ? 0.1 : 0.22,
        toolShowLabels: true,
        toolShowPrices: true,
        toolShowPercentage: true,
        toolShowBars: isDateRange || isDatePriceRange || isBarsPattern,
        toolShowDays: true,
      });
      return;
    }
    if (isPatternTool) {
      const patDefaultColor =
        lowerToolName === 'abcd-pattern' || lowerToolName === 'abcdpattern'
          ? '#ab47bc'
          : lowerToolName === 'triangle-pattern' || lowerToolName === 'trianglepattern'
          ? '#ff9800'
          : lowerToolName === 'three-drives-pattern' || lowerToolName === 'threedrivespattern'
          ? '#26a69a'
          : '#2962ff';
      applyDrawingUpdate({
        lineColor: patDefaultColor,
        lineWidth: 1,
        lineStyle: 'solid',
        lineOpacity: 1,
        fillColor: 'rgba(41, 98, 255, 0.2)',
        fillOpacity: 0.2,
        filled: true,
        patternShowLabels: true,
        patternShowRatios: true,
        patternLabelColor: '#ffffff',
        patternFontSize: 11,
        patternBold: true,
        patternItalic: false,
      });
      return;
    }
    const defaultLineClr =
      lowerToolName === 'arrow-mark-up' || lowerToolName === 'arrowmarkup'
        ? '#089981'
        : lowerToolName === 'arrow-mark-down' || lowerToolName === 'arrowmarkdown'
        ? '#f23645'
        : '#2962ff';
    const defaultLineWidth = isHighlighter ? 20 : isBrushTool ? 2 : 1;
    const defaultLineOp = isHighlighter ? 0.4 : 1;
    const defaultFilled =
      lowerToolName === 'path' || isGannBox
        ? false
        : true;
    const isNonTimeCycle =
      lowerToolName === 'cyclic-lines' || lowerToolName === 'cycliclines' ||
      lowerToolName === 'sine-line' || lowerToolName === 'sineline';
    applyDrawingUpdate({
      lineColor: defaultLineClr,
      lineWidth: defaultLineWidth,
      lineStyle: 'solid',
      lineOpacity: defaultLineOp,
      fillColor: isChannel ? 'rgba(41, 98, 255, 0.15)' : 'rgba(41, 98, 255, 0.2)',
      fillOpacity: isDateRange ? 0.18 : isTimeCycles ? 0.12 : 0.2,
      filled: defaultFilled,
      toolShowLabels: isNonTimeCycle ? false : true,
      toolShowPrices: true,
      toolShowPercentage: true,
      toolShowRange: true,
      toolShowBars: isDateRange || isDatePriceRange || isBarsPattern,
      toolShowDays: true,
      gannShowDiagonals: true,
      gannShowCardinalCross: true,
      gannShowSpiral: false,
      gannExtendLines: true,
      gannDivisions: 8,
      vwapCalcMode: 'stdDev',
      vwapSource: 'hlc3',
      vwapShowBand1: true,
      vwapBandMult1: 1,
      vwapShowBand2: false,
      vwapBandMult2: 2,
      vwapShowBand3: false,
      vwapBandMult3: 3,
      vwapShowBands: true,
      vwapShowLabel: true,
      vwapBandsOpacity: 0.08,
      vwapShowLowerBand1: true,
      vwapLowerBand1Color: '#4caf50',
      vwapLowerBand1Style: 'solid',
      vwapLowerBand1Opacity: 1,
      vwapShowUpperBand1: true,
      vwapUpperBand1Color: '#4caf50',
      vwapUpperBand1Style: 'solid',
      vwapUpperBand1Opacity: 1,
      vwapShowBg1: true,
      vwapBg1Color: 'rgba(76, 175, 80, 0.08)',
      vwapShowLowerBand2: true,
      vwapLowerBand2Color: '#808000',
      vwapLowerBand2Style: 'solid',
      vwapLowerBand2Opacity: 1,
      vwapShowUpperBand2: true,
      vwapUpperBand2Color: '#808000',
      vwapUpperBand2Style: 'solid',
      vwapUpperBand2Opacity: 1,
      vwapShowLowerBand3: true,
      vwapLowerBand3Color: '#00897b',
      vwapLowerBand3Style: 'solid',
      vwapLowerBand3Opacity: 1,
      vwapShowUpperBand3: true,
      vwapUpperBand3Color: '#00897b',
      vwapUpperBand3Style: 'solid',
      vwapUpperBand3Opacity: 1,
      vwapVisibility: {
        seconds: true,
        minutes: true,
        hours: true,
        days: true,
        weeks: true,
        months: true,
      },
      channelShowMiddleLine: true,
      channelExtendLines: false,
      regUseUpperDeviation: true,
      regUseLowerDeviation: true,
      regUpperDeviation: 2,
      regLowerDeviation: 2,
      lineExtendLeft: false,
      lineExtendRight: false,
      lineShowAngle: isInfoLineTool,
      lineShowDistance: isInfoLineTool,
      lineShowPriceChange: isInfoLineTool,
      lineShowPercentChange: isInfoLineTool,
      lineShowBars: isInfoLineTool,
      lineShowTime: isVerticalLineTool || isCrossLineTool,
      lineShowPrice: true,
      lineShowArc: true,
      lineShowDegrees: true,
      arrowSize: 12,
      arrowShowBothEnds: false,
      lineShowMiddlePoint: false,
      lineShowLabel: true,
      lineLabelText: '',
      lineLabelAlign: 'center',
      lineLabelVAlign: undefined,
      labelShowBox: true,
      labelShowFill: true,
      labelShowBorder: true,
      labelBgColor: undefined,
      labelBorderColor: undefined,
      labelTextColor: '#ffffff',
      labelFontSize: 11,
      labelBold: true,
      labelItalic: false,
      dimensionSymbol: lowerToolName === 'circle' ? 'R:' : 'Δ',
      lineLeftArrow: false,
      lineRightArrow: false,
      horizRayDirection: 'right',
      shapeShowDimensions: false,
      shapeShowMiddleLine: false,
      shapeExtendLeft: false,
      shapeExtendRight: false,
      shapeShowCenterPoint: lowerToolName === 'circle',
      polyShowVertices: true,
      polyVertexRadius: 4,
      polyClosed: false,
      pathClosed: false,
      pathShowEndArrow: true,
      curveShowControlLines: false,
      curveResolution: 50,
      brushSmoothing: 0.5,
      markerSize: 16,
      cycleShowCenterLine: true,
      gannShowFanLines: false,
      gannEnabledAngles: undefined,
      gannBoxLevelsPreset: 'standard',
      gannPriceLevels: [0, 0.25, 0.333, 0.5, 0.667, 0.75, 1],
      gannTimeLevels: [0, 0.25, 0.333, 0.5, 0.667, 0.75, 1],
      flatPosition: 'top',
      regShowPearsonR: false,
      regSource: 'close',
      toolVisibility: { ...DEFAULT_VISIBILITY_MAP },
    });
  };

  if (isSettingsModalOpen) {
    return (
      <DrawingSettingsModal
        drawing={activeDrawing}
        onApply={applyDrawingUpdate}
        onConfirm={closeSettingsModal}
        onCancel={handleCancelSettingsModal}
        onDefaults={handleDefaultsSettingsModal}
      />
    );
  }

  return (
    <div
      className="custom-drawing-drag-toolbar"
      style={{
        position: 'fixed',
        left: `${toolbarPos.x}px`,
        top: `${toolbarPos.y}px`,
        backgroundColor: isLight ? '#ffffff' : '#1e222d',
        border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
        borderRadius: '6px',
        boxShadow: isLight ? '0 4px 16px rgba(19, 23, 34, 0.14)' : '0 4px 16px rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'center',
        padding: '4px 8px',
        zIndex: 10000,
        userSelect: 'none',
        pointerEvents: 'auto',
        color: isLight ? '#131722' : '#d1d4dc',
        fontFamily: "'Rubik', sans-serif",
        boxSizing: 'border-box',
        gap: '5px',
        height: '44px'
      }}
      onClick={e => e.stopPropagation()}
    >
      {/* Drag Handle */}
      <div
        onMouseDown={handleToolbarDragStart}
        title="Drag Toolbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: isToolbarDragging ? 'grabbing' : 'grab',
          padding: '4px 2px',
          color: isLight ? '#5d606b' : '#787b86',
          borderRadius: '4px',
          transition: 'color 0.12s'
        }}
        onMouseEnter={e => e.currentTarget.style.color = isLight ? '#131722' : '#d1d4dc'}
        onMouseLeave={e => e.currentTarget.style.color = isLight ? '#5d606b' : '#787b86'}
      >
        <GripVertical size={20} />
      </div>

      {!isSimpleTool && !isVolumeProfile && !isGhostFeed && (
        <>
          {/* Main Color Picker */}
          <ColorStylePicker
            color={activeDrawing.lineColor}
            opacity={activeDrawing.lineOpacity}
            style={activeDrawing.lineStyle}
            hideStyleSelector={true}
            onChange={(newColor, newOpacity, newStyle) => {
              const finalColor = newOpacity === 0 || newColor === 'transparent' ? 'transparent' : (newOpacity < 1 ? `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})` : newColor);
              applyDrawingUpdate({
                lineColor: finalColor,
                lineOpacity: newOpacity,
                lineStyle: newStyle
              });
            }}
          />

          {/* Fill Color Picker for Standard Shapes / Channels */}
          {(isShape || isChannel) && !isRegression && !isNoShadeTool && (
            <ColorStylePicker
              color={fillPickerDisplayColor}
              opacity={activeDrawing.fillOpacity ?? (activeDrawing.filled ? 0.2 : 0)}
              style="solid"
              isFillColorPicker={true}
              hideStyleSelector={true}
              onChange={(newColor, newOpacity) => {
                const finalColor = newOpacity === 0 || newColor === 'transparent' ? 'transparent' : `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`;
                applyDrawingUpdate({
                  fillColor: finalColor,
                  fillOpacity: newOpacity,
                  filled: newOpacity > 0 && finalColor !== 'transparent'
                });
              }}
            />
          )}

          {/* Two Shades for Regression Trend */}
          {isRegression && (
            <>
              {/* Upper Shade Color Picker */}
              <div title="Upper Shade">
                <ColorStylePicker
                  color={activeDrawing.upFillColor || '#009688'}
                  opacity={activeDrawing.upFillOpacity ?? 0.18}
                  style="solid"
                  isFillColorPicker={true}
                  hideStyleSelector={true}
                  onChange={(newColor, newOpacity) => {
                    const finalColor = newOpacity === 0 || newColor === 'transparent' ? 'transparent' : `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`;
                    applyDrawingUpdate({
                      upFillColor: finalColor,
                      upFillOpacity: newOpacity,
                      filled: true
                    });
                  }}
                />
              </div>

              {/* Lower Shade Color Picker */}
              <div title="Lower Shade">
                <ColorStylePicker
                  color={activeDrawing.downFillColor || '#ef5350'}
                  opacity={activeDrawing.downFillOpacity ?? 0.16}
                  style="solid"
                  isFillColorPicker={true}
                  hideStyleSelector={true}
                  onChange={(newColor, newOpacity) => {
                    const finalColor = newOpacity === 0 || newColor === 'transparent' ? 'transparent' : `rgba(${hexToRgb(newColor).r}, ${hexToRgb(newColor).g}, ${hexToRgb(newColor).b}, ${newOpacity})`;
                    applyDrawingUpdate({
                      downFillColor: finalColor,
                      downFillOpacity: newOpacity,
                      filled: true
                    });
                  }}
                />
              </div>
            </>
          )}

          {/* Line Width Dropdown */}
          {!isArrowMark && (
            <div style={{ position: 'relative' }}>
              <button
                ref={widthBtnRef}
                onClick={() => {
                  const next = !isWidthDropdownOpen;
                  if (next) announcePanelOpen(`drawing-toolbar-menu-${toolbarSubmenuId}`, 'subdropdown');
                  setIsWidthDropdownOpen(next);
                  setIsStyleDropdownOpen(false);
                  setIsLayersDropdownOpen(false);
                  setIsPatternSettingsOpen(false);
                  setIsToolSettingsOpen(false);
                }}
                title="Line Width"
                style={{
                  background: isWidthDropdownOpen ? (isLight ? 'rgba(41, 98, 255, 0.14)' : 'rgba(255, 255, 255, 0.08)') : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  color: isWidthDropdownOpen ? '#2962ff' : (isLight ? '#131722' : '#d1d4dc'),
                  padding: '0 7px',
                  cursor: 'pointer',
                  outline: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  height: '32px',
                  boxSizing: 'border-box'
                }}
              >
                <span style={{ fontSize: '13px', fontWeight: '500', minWidth: '16px', textAlign: 'center' }}>
                  {activeDrawing.lineWidth}px
                </span>
                <ChevronDown size={14} color={isLight ? '#5d606b' : '#787b86'} />
              </button>

              {isWidthDropdownOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: isNearBottom ? 'auto' : '38px',
                    bottom: isNearBottom ? '40px' : 'auto',
                    left: isNearRight ? 'auto' : '0',
                    right: isNearRight ? '0' : 'auto',
                    backgroundColor: isLight ? '#ffffff' : '#1e222d',
                    border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
                    borderRadius: '6px',
                    boxShadow: isLight ? '0 8px 24px rgba(19, 23, 34, 0.12)' : '0 6px 18px rgba(0,0,0,0.7)',
                    padding: '4px 0',
                    minWidth: '85px',
                    zIndex: 50
                  }}
                  onClick={e => e.stopPropagation()}
                >
                  {widthOptions.map(w => (
                    <div
                      key={w}
                      onClick={() => {
                        applyDrawingUpdate({ lineWidth: w });
                        setIsWidthDropdownOpen(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        color: activeDrawing.lineWidth === w ? '#2962ff' : (isLight ? '#131722' : '#d1d4dc'),
                        backgroundColor: activeDrawing.lineWidth === w ? 'rgba(41, 98, 255, 0.12)' : 'transparent'
                      }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = isLight ? '#f0f3fa' : 'rgba(255, 255, 255, 0.08)'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = activeDrawing.lineWidth === w ? 'rgba(41, 98, 255, 0.12)' : 'transparent'}
                    >
                      <span>{w}px</span>
                      {activeDrawing.lineWidth === w && <Check size={12} color="#2962ff" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Line Style Dropdown (Solid, Dashed, Dotted) */}
          {!isBrushTool && !isArrowMark && (
            <div style={{ position: 'relative' }}>
              <button
                ref={styleBtnRef}
                onClick={() => {
                  const next = !isStyleDropdownOpen;
                  if (next) announcePanelOpen(`drawing-toolbar-menu-${toolbarSubmenuId}`, 'subdropdown');
                  setIsStyleDropdownOpen(next);
                  setIsWidthDropdownOpen(false);
                  setIsLayersDropdownOpen(false);
                  setIsPatternSettingsOpen(false);
                  setIsToolSettingsOpen(false);
                }}
                title="Line Style"
                style={{
                  background: isStyleDropdownOpen ? (isLight ? 'rgba(41, 98, 255, 0.14)' : 'rgba(255, 255, 255, 0.08)') : 'transparent',
                  border: 'none',
                  borderRadius: '4px',
                  color: isStyleDropdownOpen ? '#2962ff' : (isLight ? '#131722' : '#d1d4dc'),
                  padding: '0 7px',
                  cursor: 'pointer',
                  outline: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  height: '32px',
                  boxSizing: 'border-box'
                }}
              >
                <svg width="28" height="14" viewBox="0 0 24 12" style={{ display: 'block' }}>
                  {activeDrawing.lineStyle === 'dashed' ? (
                    <line x1="0" y1="6" x2="24" y2="6" stroke="currentColor" strokeWidth="2" strokeDasharray="5, 3" />
                  ) : activeDrawing.lineStyle === 'dotted' ? (
                    <line x1="2" y1="6" x2="22" y2="6" stroke="currentColor" strokeWidth="2.5" strokeDasharray="0, 5" strokeLinecap="round" />
                  ) : (
                    <line x1="0" y1="6" x2="24" y2="6" stroke="currentColor" strokeWidth="2" />
                  )}
                </svg>
                <ChevronDown size={14} color={isLight ? '#5d606b' : '#787b86'} />
              </button>

              {isStyleDropdownOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: isNearBottom ? 'auto' : '38px',
                    bottom: isNearBottom ? '40px' : 'auto',
                    left: isNearRight ? 'auto' : '0',
                    right: isNearRight ? '0' : 'auto',
                    backgroundColor: isLight ? '#ffffff' : '#1e222d',
                    border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
                    borderRadius: '6px',
                    boxShadow: isLight ? '0 8px 24px rgba(19, 23, 34, 0.12)' : '0 6px 18px rgba(0,0,0,0.7)',
                    padding: '4px 0',
                    minWidth: '100px',
                    zIndex: 50
                  }}
                  onClick={e => e.stopPropagation()}
                >
                  {(['solid', 'dashed', 'dotted'] as const).map(st => (
                    <div
                      key={st}
                      onClick={() => {
                        applyDrawingUpdate({ lineStyle: st });
                        setIsStyleDropdownOpen(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        color: activeDrawing.lineStyle === st ? '#2962ff' : (isLight ? '#131722' : '#d1d4dc'),
                        backgroundColor: activeDrawing.lineStyle === st ? 'rgba(41, 98, 255, 0.12)' : 'transparent'
                      }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = isLight ? '#f0f3fa' : 'rgba(255, 255, 255, 0.08)'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = activeDrawing.lineStyle === st ? 'rgba(41, 98, 255, 0.12)' : 'transparent'}
                    >
                      <svg width="40" height="10" viewBox="0 0 40 10" style={{ display: 'block' }}>
                        {st === 'dashed' ? (
                          <line x1="0" y1="5" x2="40" y2="5" stroke="currentColor" strokeWidth="2" strokeDasharray="6, 3" />
                        ) : st === 'dotted' ? (
                          <line x1="2" y1="5" x2="38" y2="5" stroke="currentColor" strokeWidth="2.5" strokeDasharray="0, 5" strokeLinecap="round" />
                        ) : (
                          <line x1="0" y1="5" x2="40" y2="5" stroke="currentColor" strokeWidth="2" />
                        )}
                      </svg>
                      {activeDrawing.lineStyle === st && <Check size={12} color="#2962ff" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Divider */}
          <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />
        </>
      )}

      {isPatternTool && (
        <>
          <button
            data-testid="pattern-settings-btn"
            onClick={(e) => {
              e.stopPropagation();
              openDrawingSettingsModal('pattern');
            }}
            title="Settings"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid transparent',
              color: isLight ? '#434651' : '#868993',
              cursor: 'pointer',
              height: '32px',
              width: '32px',
              padding: 0,
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              outline: 'none',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = isLight ? '#000000' : '#ffffff';
              e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255, 255, 255, 0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = isLight ? '#434651' : '#868993';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <HexagonSettingIcon width={20} height={20} />
          </button>

          <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />
        </>
      )}

      {isVolumeProfile && (
        <>
          {/* Placement: Left / Right */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }} title="Histogram Placement (Left / Right)">
            {(['left', 'right'] as const).map((side) => {
              const active = (activeDrawing.vpPlacement ?? 'left') === side;
              return (
                <button
                  key={side}
                  data-testid={`vp-placement-${side}`}
                  onClick={() => applyDrawingUpdate({ vpPlacement: side })}
                  style={{
                    height: '28px',
                    padding: '0 8px',
                    borderRadius: '4px',
                    border: active ? '1px solid #2962ff' : '1px solid transparent',
                    background: active ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
                    color: active ? '#2979ff' : (isLight ? '#434651' : '#b2b5be'),
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {side === 'left' ? 'Left' : 'Right'}
                </button>
              );
            })}
          </div>

          <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />

          {/* Volume Breakdown Mode */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }} title="Volume Mode (Up/Down, Total, Delta)">
            {([
              { id: 'up-down', label: 'Up/Dn' },
              { id: 'total', label: 'Total' },
              { id: 'delta', label: 'Delta' }
            ] as const).map((mode) => {
              const active = (activeDrawing.vpVolumeMode ?? 'up-down') === mode.id;
              return (
                <button
                  key={mode.id}
                  data-testid={`vp-mode-${mode.id}`}
                  onClick={() => applyDrawingUpdate({ vpVolumeMode: mode.id })}
                  style={{
                    height: '28px',
                    padding: '0 7px',
                    borderRadius: '4px',
                    border: active ? '1px solid #2962ff' : '1px solid transparent',
                    background: active ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
                    color: active ? '#2979ff' : (isLight ? '#434651' : '#b2b5be'),
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />
        </>
      )}

      {hasToolSettingsPanel && (
        <>
          <button
            data-testid="tool-settings-btn"
            onClick={(e) => {
              e.stopPropagation();
              openDrawingSettingsModal('tool');
            }}
            title="Settings"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid transparent',
              color: isLight ? '#434651' : '#868993',
              cursor: 'pointer',
              height: '32px',
              width: '32px',
              padding: 0,
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              outline: 'none',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = isLight ? '#000000' : '#ffffff';
              e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255, 255, 255, 0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = isLight ? '#434651' : '#868993';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <HexagonSettingIcon width={20} height={20} />
          </button>

          <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />
        </>
      )}

      {isGhostFeed && (
        <>
          <div title="Up Candle Color" data-testid="ghost-up-color-picker">
            <ColorStylePicker
              color={activeDrawing.ghostUpColor || '#089981'}
              opacity={Math.max(0.05, (100 - (activeDrawing.ghostTransparency ?? 55)) / 100)}
              style="solid"
              hideStyleSelector={true}
              onChange={(newColor, newOpacity) => {
                const currentAlpha = Math.max(0.05, (100 - (activeDrawing.ghostTransparency ?? 55)) / 100);
                const updates: Partial<DrawingOverlayData> = {
                  ghostUpColor: newColor,
                };
                if (newColor !== 'transparent' && Math.abs(newOpacity - currentAlpha) > 0.02) {
                  updates.ghostTransparency = Math.max(0, Math.min(95, Math.round((1 - newOpacity) * 100)));
                }
                applyDrawingUpdate(updates);
              }}
            />
          </div>

          <div title="Down Candle Color" data-testid="ghost-down-color-picker">
            <ColorStylePicker
              color={activeDrawing.ghostDownColor || '#f23645'}
              opacity={Math.max(0.05, (100 - (activeDrawing.ghostTransparency ?? 55)) / 100)}
              style="solid"
              hideStyleSelector={true}
              onChange={(newColor, newOpacity) => {
                const currentAlpha = Math.max(0.05, (100 - (activeDrawing.ghostTransparency ?? 55)) / 100);
                const updates: Partial<DrawingOverlayData> = {
                  ghostDownColor: newColor,
                };
                if (newColor !== 'transparent' && Math.abs(newOpacity - currentAlpha) > 0.02) {
                  updates.ghostTransparency = Math.max(0, Math.min(95, Math.round((1 - newOpacity) * 100)));
                }
                applyDrawingUpdate(updates);
              }}
            />
          </div>

          <button
            data-testid="ghost-feed-settings-btn"
            onClick={(e) => {
              e.stopPropagation();
              openDrawingSettingsModal('ghost');
            }}
            title="Settings"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid transparent',
              color: isLight ? '#434651' : '#868993',
              cursor: 'pointer',
              height: '32px',
              width: '32px',
              padding: 0,
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              outline: 'none',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = isLight ? '#000000' : '#ffffff';
              e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255, 255, 255, 0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = isLight ? '#434651' : '#868993';
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            <HexagonSettingIcon width={20} height={20} />
          </button>

          <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />
        </>
      )}

      {/* Add Alert Button (TradingView Parity across every tool) */}
      <ToolbarAlertButton
        overlayId={activeDrawing.overlayId}
        overlayName={activeDrawing.overlayName}
        points={activeDrawing.points}
        isLight={isLight}
      />

      {/* Lock Button */}
      <button
        onClick={handleToggleLock}
        title={activeDrawing.locked ? 'Unlock Drawing' : 'Lock Drawing'}
        style={{
          background: activeDrawing.locked ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
          border: activeDrawing.locked ? '1px solid #2962ff' : 'none',
          color: activeDrawing.locked ? '#2962ff' : (isLight ? '#434651' : '#787b86'),
          cursor: 'pointer',
          padding: '4px',
          borderRadius: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '32px',
          width: '32px',
          boxSizing: 'border-box'
        }}
        onMouseEnter={e => { if (!activeDrawing.locked) { e.currentTarget.style.color = isLight ? '#000000' : '#ffffff'; e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255,255,255,0.08)'; } }}
        onMouseLeave={e => { if (!activeDrawing.locked) { e.currentTarget.style.color = isLight ? '#434651' : '#787b86'; e.currentTarget.style.backgroundColor = 'transparent'; } }}
      >
        {activeDrawing.locked ? <LockbtnIcon width={20} height={20} /> : <UnlockbtnIcon width={20} height={20} />}
      </button>

      {/* Hide / Visibility (Eye) Button */}
      <button
        onClick={handleHideDrawing}
        title="Hide"
        style={{
          background: 'transparent',
          border: 'none',
          color: isLight ? '#434651' : '#787b86',
          cursor: 'pointer',
          padding: '4px',
          borderRadius: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '32px',
          width: '32px',
          boxSizing: 'border-box'
        }}
        onMouseEnter={e => { e.currentTarget.style.color = isLight ? '#000000' : '#ffffff'; e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255,255,255,0.08)'; }}
        onMouseLeave={e => { e.currentTarget.style.color = isLight ? '#434651' : '#787b86'; e.currentTarget.style.backgroundColor = 'transparent'; }}
      >
        <Eye size={19} />
      </button>

      {/* Clone / Duplicate Button */}
      <button
        onClick={handleCloneDrawing}
        title="Duplicate"
        style={{
          background: 'transparent',
          border: 'none',
          color: isLight ? '#434651' : '#787b86',
          cursor: 'pointer',
          padding: '4px',
          borderRadius: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '32px',
          width: '32px',
          boxSizing: 'border-box'
        }}
        onMouseEnter={e => { e.currentTarget.style.color = isLight ? '#000000' : '#ffffff'; e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255,255,255,0.08)'; }}
        onMouseLeave={e => { e.currentTarget.style.color = isLight ? '#434651' : '#787b86'; e.currentTarget.style.backgroundColor = 'transparent'; }}
      >
        <Copy size={19} />
      </button>

      {/* Visual Order / Layers Dropdown Button */}
      <div style={{ position: 'relative' }}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            const next = !isLayersDropdownOpen;
            if (next) announcePanelOpen(`drawing-toolbar-menu-${toolbarSubmenuId}`, 'subdropdown');
            setIsLayersDropdownOpen(next);
            setIsWidthDropdownOpen(false);
            setIsStyleDropdownOpen(false);
            setIsPatternSettingsOpen(false);
            setIsGhostFeedSettingsOpen(false);
            setIsToolSettingsOpen(false);
          }}
          title="Visual Order (Layers)"
          style={{
            background: isLayersDropdownOpen ? 'rgba(41, 98, 255, 0.18)' : 'transparent',
            border: isLayersDropdownOpen ? '1px solid #2962ff' : 'none',
            color: isLayersDropdownOpen ? '#2962ff' : (isLight ? '#434651' : '#787b86'),
            cursor: 'pointer',
            padding: '4px',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '32px',
            width: '32px',
            boxSizing: 'border-box'
          }}
          onMouseEnter={e => { if (!isLayersDropdownOpen) { e.currentTarget.style.color = isLight ? '#000000' : '#ffffff'; e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255,255,255,0.08)'; } }}
          onMouseLeave={e => { if (!isLayersDropdownOpen) { e.currentTarget.style.color = isLight ? '#434651' : '#787b86'; e.currentTarget.style.backgroundColor = 'transparent'; } }}
        >
          <Layers size={19} />
        </button>

        {isLayersDropdownOpen && (
          <div
            style={{
              position: 'absolute',
              top: isNearBottom ? 'auto' : '38px',
              bottom: isNearBottom ? '40px' : 'auto',
              left: isNearRight ? 'auto' : '0',
              right: isNearRight ? '0' : 'auto',
              backgroundColor: isLight ? '#ffffff' : '#1e222d',
              border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
              borderRadius: '6px',
              boxShadow: isLight ? '0 8px 24px rgba(19, 23, 34, 0.12)' : '0 6px 18px rgba(0,0,0,0.7)',
              padding: '4px 0',
              minWidth: '150px',
              zIndex: 50
            }}
            onClick={e => e.stopPropagation()}
          >
            {[
              { action: 'front', label: 'Bring to Front', icon: ChevronsUp },
              { action: 'forward', label: 'Bring Forward', icon: ChevronUp },
              { action: 'backward', label: 'Send Backward', icon: ChevronDown },
              { action: 'back', label: 'Send to Back', icon: ChevronsDown }
            ].map(item => {
              const IconComponent = item.icon;
              return (
                <div
                  key={item.action}
                  onClick={() => {
                    reorderActiveDrawing(item.action as any);
                    setIsLayersDropdownOpen(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '7px 12px',
                    cursor: 'pointer',
                    fontSize: '12px',
                    color: isLight ? '#131722' : '#d1d4dc'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.backgroundColor = isLight ? '#f0f3fa' : 'rgba(255, 255, 255, 0.08)';
                    e.currentTarget.style.color = isLight ? '#000000' : '#ffffff';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = isLight ? '#131722' : '#d1d4dc';
                  }}
                >
                  <IconComponent size={14} color={isLight ? '#5d606b' : '#787b86'} />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Divider */}
      <div style={{ width: '1px', height: '24px', backgroundColor: isLight ? '#e0e3eb' : '#2a2e39', margin: '0 1px' }} />

      {/* Delete Button */}
      <button
        onClick={handleDeleteDrawing}
        title="Delete (Del)"
        style={{
          background: 'transparent',
          border: 'none',
          color: isLight ? '#434651' : '#787b86',
          cursor: 'pointer',
          padding: '4px',
          borderRadius: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '32px',
          width: '32px',
          boxSizing: 'border-box'
        }}
        onMouseEnter={e => { e.currentTarget.style.color = isLight ? '#000000' : '#ffffff'; e.currentTarget.style.backgroundColor = isLight ? '#ebedf2' : 'rgba(255, 255, 255, 0.08)'; }}
        onMouseLeave={e => { e.currentTarget.style.color = isLight ? '#434651' : '#787b86'; e.currentTarget.style.backgroundColor = 'transparent'; }}
      >
        <DeletebtnIcon width={20} height={20} />
      </button>
    </div>
  );
};

export default DrawingDragToolbar;
