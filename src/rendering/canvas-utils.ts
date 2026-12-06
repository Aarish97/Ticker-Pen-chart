import type { Point, DrawingStyle, ControlPoint, DrawingOptions } from '../core/types';
import { getLineAngleDegrees, midpoint } from '../core/geometry';
import { resolveColorWithOpacity } from '../tools/patterns/harmonic-pattern-pane-view';

function isTransparentCssColor(color: string | undefined): boolean {
  if (!color) return true;
  const cleaned = String(color).replace(/\s+/g, '').toLowerCase();
  if (cleaned === 'transparent' || cleaned === 'none' || cleaned === 'rgba(0,0,0,0)' || cleaned === '#00000000' || cleaned === '#0000') {
    return true;
  }
  if (cleaned.startsWith('rgba(')) {
    const parts = cleaned.match(/[\d.]+/g);
    if (parts && parts.length >= 4) return parseFloat(parts[3]) <= 0;
  }
  return false;
}

/**
 * Helper to compute dynamic dash pattern scaling with line width (px)
 */
export function getDashPattern(lineWidth: number = 1, pixelRatio: number = 1): number[] {
  const len = Math.max(6, lineWidth * 3.5);
  const gap = Math.max(5, lineWidth * 3.0);
  return [len * pixelRatio, gap * pixelRatio];
}

/**
 * Helper to compute dynamic dot pattern scaling with line width (px)
 * With ctx.lineCap = 'round', [0, gap] produces 100% mathematically perfect circular dots.
 */
export function getDotPattern(lineWidth: number = 1, pixelRatio: number = 1): number[] {
  const gap = Math.max(4, lineWidth * 2.5);
  return [0, gap * pixelRatio];
}

/**
 * Set up canvas context with drawing style
 */
export function applyStyle(
  ctx: CanvasRenderingContext2D,
  style: DrawingStyle,
  pixelRatio: number = 1
): void {
  const lw = style.lineWidth || 1;
  ctx.strokeStyle = style.lineColor;
  ctx.lineWidth = lw * pixelRatio;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if ((style as any).lineStyle === 'dotted' || (style as any).lineStyle === 2) {
    ctx.setLineDash(getDotPattern(lw, pixelRatio));
  } else if ((style as any).lineStyle === 'dashed' || (style as any).lineStyle === 1) {
    ctx.setLineDash(getDashPattern(lw, pixelRatio));
  } else if (style.lineDash && style.lineDash.length > 0) {
    if (style.lineDash[0] <= 2 && style.lineDash[1] <= 4) {
      ctx.setLineDash(getDotPattern(lw, pixelRatio));
    } else {
      const scale = lw > 1 ? (lw * 0.8) : 1;
      ctx.setLineDash(style.lineDash.map((d: number) => d * scale * pixelRatio));
    }
  } else {
    ctx.setLineDash([]);
  }

  if (style.fillColor) {
    ctx.fillStyle = style.fillColor;
  }
}

/**
 * Draw a line between two points
 */
export function drawLine(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  pixelRatio: number = 1
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(start.x * pixelRatio, start.y * pixelRatio);
  ctx.lineTo(end.x * pixelRatio, end.y * pixelRatio);
  ctx.stroke();
}

/**
 * Draw a dashed line between two points
 */
export function drawDashedLine(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  dashPattern: number[] = [5, 5],
  pixelRatio: number = 1
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(dashPattern.map((d) => d * pixelRatio));
  drawLine(ctx, start, end, pixelRatio);
  ctx.restore();
}

/**
 * Draw a control point (anchor handle) in TradingView style:
 * dark filled center with a colored ring.
 */
export function drawControlPoint(
  ctx: CanvasRenderingContext2D,
  point: ControlPoint,
  isActive: boolean = false,
  pixelRatio: number = 1,
  _lineColor: string = '#2962FF'
): void {
  const x = point.x * pixelRatio;
  const y = point.y * pixelRatio;
  const radius = 5 * pixelRatio;
  const ringWidth = 1.5 * pixelRatio;

  ctx.save();
  ctx.setLineDash([]);

  if (point.shape === 'rect') {
    const size = 10 * pixelRatio; // larger than circle anchors for center handles
    const rx = x - size / 2;
    const ry = y - size / 2;
    const cornerRadius = 2 * pixelRatio; // soft edges

    // Dark filled center
    ctx.beginPath();
    ctx.roundRect(rx, ry, size, size, cornerRadius);
    ctx.fillStyle = '#131722';
    ctx.fill();

    // Colored ring
    ctx.beginPath();
    ctx.roundRect(rx + ringWidth / 2, ry + ringWidth / 2, size - ringWidth, size - ringWidth, Math.max(0, cornerRadius - ringWidth / 2));
    ctx.strokeStyle = '#2962FF';
    ctx.lineWidth = ringWidth;
    ctx.stroke();
  } else {
    // Dark filled center
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#131722';
    ctx.fill();

    // Colored ring
    ctx.beginPath();
    ctx.arc(x, y, radius - ringWidth / 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#2962FF';
    ctx.lineWidth = ringWidth;
    ctx.stroke();
  }

  ctx.restore();
}

export let globalActiveDragAnchorInfo: { overlayId?: string; index: number | null } = { index: null };

export function setGlobalActiveDragAnchor(index: number | null, overlayId?: string) {
  globalActiveDragAnchorInfo = { overlayId, index };
}

export function getGlobalActiveDragAnchor(): { overlayId?: string; index: number | null } {
  return globalActiveDragAnchorInfo;
}

export let globalDrawingPlacedCount: number | null = null;

export function setGlobalDrawingPlacedCount(count: number | null) {
  globalDrawingPlacedCount = count;
}

export function getGlobalDrawingPlacedCount(): number | null {
  return globalDrawingPlacedCount;
}

/**
 * Draw all control points for a drawing
 */
export function drawControlPoints(
  ctx: CanvasRenderingContext2D,
  points: (Point | ControlPoint)[],
  activeIndex: number | null = null,
  pixelRatio: number = 1,
  lineColor: string = '#2962FF',
  _drawingId?: string
): void {
  const hiddenIdx = activeIndex ?? (
    globalActiveDragAnchorInfo.index !== null ? globalActiveDragAnchorInfo.index : null
  );

  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const pointIndex = ('index' in point) ? (point as ControlPoint).index : i;
    if (hiddenIdx !== null && pointIndex === hiddenIdx) {
      continue; // Hide clicked/dragged anchor handle until released!
    }
    if ((point as any).hidden) continue;

    // During drawing placement, only show anchor points that have already been placed on the chart.
    // The anchor point currently being positioned by the cursor (index >= globalDrawingPlacedCount) must NOT show!
    if (globalDrawingPlacedCount !== null && typeof pointIndex === 'number' && pointIndex >= globalDrawingPlacedCount) {
      continue;
    }

    const cp: ControlPoint = ('index' in point)
      ? point as ControlPoint
      : { x: point.x, y: point.y, index: i, radius: 6 };
    drawControlPoint(ctx, cp, pointIndex === activeIndex, pixelRatio, lineColor);
  }
}

/**
 * Draw a filled arrow head
 */

export function drawFilledArrowHead(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  size: number = 10,
  pixelRatio: number = 1
): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const arrowSize = size * pixelRatio;

  const x = to.x * pixelRatio;
  const y = to.y * pixelRatio;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(
    x - arrowSize * Math.cos(angle - Math.PI / 6),
    y - arrowSize * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x - arrowSize * Math.cos(angle + Math.PI / 6),
    y - arrowSize * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw a circle
 */
export function drawCircle(
  ctx: CanvasRenderingContext2D,
  center: Point,
  radius: number,
  fill: boolean = false,
  pixelRatio: number = 1
): void {
  ctx.beginPath();
  ctx.arc(
    center.x * pixelRatio,
    center.y * pixelRatio,
    radius * pixelRatio,
    0,
    Math.PI * 2
  );

  if (fill) {
    ctx.fill();
  }
  ctx.stroke();
}

/**
 * Draw a rectangle
 */
export function drawRect(
  ctx: CanvasRenderingContext2D,
  topLeft: Point,
  width: number,
  height: number,
  fill: boolean = false,
  pixelRatio: number = 1
): void {
  const x = topLeft.x * pixelRatio;
  const y = topLeft.y * pixelRatio;
  const w = width * pixelRatio;
  const h = height * pixelRatio;

  if (fill) {
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeRect(x, y, w, h);
}

/**
 * Draw text at a position
 */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  position: Point,
  font: string = "12px 'Rubik', sans-serif",
  color: string = '#000000',
  align: CanvasTextAlign = 'left',
  baseline: CanvasTextBaseline = 'middle',
  pixelRatio: number = 1
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(text, position.x * pixelRatio, position.y * pixelRatio);
  ctx.restore();
}

/**
 * Draw a label with background
 */
export function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  position: Point,
  style: {
    font?: string;
    textColor?: string;
    backgroundColor?: string;
    padding?: number;
    borderRadius?: number;
    textAlign?: CanvasTextAlign;
  } = {},
  pixelRatio: number = 1
): void {
  const {
    font = "12px 'Rubik', sans-serif",
    textColor = '#ffffff',
    backgroundColor = 'rgba(0, 0, 0, 0.7)',
    padding = 4,
    borderRadius = 3,
    textAlign = 'left',
  } = style;

  ctx.save();
  ctx.font = font;

  const metrics = ctx.measureText(text);
  const textWidth = metrics.width;
  const textHeight = parseInt(font.match(/(\d+)px/)?.[1] ?? '12');
  const pad = padding * pixelRatio;
  const radius = borderRadius * pixelRatio;
  const boxWidth = textWidth + pad * 2;

  const rawX = position.x * pixelRatio;
  const y = position.y * pixelRatio;

  let x = rawX;
  let boxX = 0;

  if (textAlign === 'center') {
    const minBoxX = pad;
    const maxBoxX = ctx.canvas.width - boxWidth - pad;
    boxX = Math.max(minBoxX, Math.min(rawX - boxWidth / 2, maxBoxX));
    x = boxX + pad + textWidth / 2;
  } else {
    const minX = pad + pixelRatio;
    const maxX = ctx.canvas.width - textWidth - pad * 2 - 2 * pixelRatio;
    x = Math.max(minX, Math.min(rawX, maxX));
    boxX = x - pad;
  }

  // Draw background
  ctx.fillStyle = backgroundColor;
  ctx.beginPath();
  ctx.roundRect(
    boxX,
    y - textHeight / 2 - pad,
    boxWidth,
    textHeight + pad * 2,
    radius
  );
  ctx.fill();

  // Draw text
  ctx.fillStyle = textColor;
  ctx.textAlign = textAlign;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);

  ctx.restore();
}

export interface CandlestickBarRenderOptions {
  x: number;
  yHigh: number;
  yLow: number;
  yOpen: number;
  yClose: number;
  candleWidth: number;
  fillColor: string;
  strokeColor: string;
  wickColor?: string;
  borderColor?: string;
  showWicks?: boolean;
  showBorders?: boolean;
  lineWidth?: number;
  minBodyHeight?: number;
  pixelRatio?: number;
}

/**
 * Draw a candlestick with wicks rendered only outside the body bounds.
 */
export function drawCandlestickBar(
  ctx: CanvasRenderingContext2D,
  bar: CandlestickBarRenderOptions
): void {
  const pr = bar.pixelRatio ?? 1;
  const minBodyH = bar.minBodyHeight ?? 1.5;
  const bodyTop = Math.min(bar.yOpen, bar.yClose);
  const bodyH = Math.max(minBodyH, Math.abs(bar.yClose - bar.yOpen));
  const bodyBottom = bodyTop + bodyH;
  const wickTop = Math.min(bar.yHigh, bar.yLow);
  const wickBottom = Math.max(bar.yHigh, bar.yLow);

  const pxX = bar.x * pr;
  const rectX = (bar.x - bar.candleWidth / 2) * pr;
  const rectY = bodyTop * pr;
  const rectW = bar.candleWidth * pr;
  const rectH = bodyH * pr;

  ctx.lineWidth = (bar.lineWidth ?? 1) * pr;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.setLineDash([]);

  // Render upper and lower wicks outside [bodyTop, bodyBottom] so no line cuts inside translucent bodies.
  if (bar.showWicks !== false && (wickTop < bodyTop || wickBottom > bodyBottom)) {
    ctx.strokeStyle = bar.wickColor ?? bar.strokeColor;
    ctx.beginPath();
    if (wickTop < bodyTop) {
      ctx.moveTo(pxX, wickTop * pr);
      ctx.lineTo(pxX, bodyTop * pr);
    }
    if (wickBottom > bodyBottom) {
      ctx.moveTo(pxX, bodyBottom * pr);
      ctx.lineTo(pxX, wickBottom * pr);
    }
    ctx.stroke();
  }

  ctx.fillStyle = bar.fillColor;
  ctx.fillRect(rectX, rectY, rectW, rectH);
  if (bar.showBorders !== false) {
    ctx.strokeStyle = bar.borderColor ?? bar.strokeColor;
    ctx.strokeRect(rectX, rectY, rectW, rectH);
  }
}

/**
 * Format price for display. When precision is omitted, picks decimals based on
 * the price magnitude so sub-cent values don't render as "0.00".
 */
export function formatPrice(price: number, precision?: number): string {
  let prec = precision;
  if (prec === undefined && typeof window !== 'undefined' && typeof (window as any).__active_price_precision__ === 'number') {
    prec = (window as any).__active_price_precision__;
  }
  if (prec !== undefined) return price.toFixed(prec);
  const abs = Math.abs(price);
  if (abs === 0 || abs >= 1) return price.toFixed(2);
  if (abs >= 0.01) return price.toFixed(4);
  if (abs >= 0.0001) return price.toFixed(6);
  return price.toFixed(8);
}

/**
 * Shared style options for text and value pill labels across drawing tools.
 */
export type LabelStyleOptions = Pick<
  DrawingOptions,
  | 'labelAlign'
  | 'labelVAlign'
  | 'labelShowBox'
  | 'labelShowFill'
  | 'labelShowBorder'
  | 'labelBgColor'
  | 'labelBorderColor'
  | 'labelTextColor'
  | 'labelFontSize'
  | 'labelBold'
  | 'labelItalic'
>;

export interface CrispPillLabelOptions {
  fontSize?: number;
  fontWeight?: string | number;
  fontStyle?: 'normal' | 'italic';
  textColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  showBox?: boolean;
  padX?: number;
  padY?: number;
  borderRadius?: number;
  align?: 'left' | 'center' | 'right';
}

/**
 * Resolve uniform badge styling (no outer box, fill, outline, text, typography) from drawing options.
 */
export function resolveLabelBadgeStyle(
  opts: LabelStyleOptions | undefined,
  defaultBorderColor?: string,
  defaultBg: string = 'rgba(19, 23, 34, 0.88)',
  defaultBold: boolean = true
): CrispPillLabelOptions {
  const safeOpts = opts || {};
  const showBox = safeOpts.labelShowBox !== false;
  const showFill = showBox && safeOpts.labelShowFill !== false;
  const showBorder = showBox && safeOpts.labelShowBorder !== false;
  const fontSize =
    typeof safeOpts.labelFontSize === 'number' && Number.isFinite(safeOpts.labelFontSize)
      ? Math.max(8, Math.min(32, safeOpts.labelFontSize))
      : 11;
  const fontWeight =
    safeOpts.labelBold !== undefined ? (safeOpts.labelBold ? 700 : 400) : defaultBold ? 600 : 500;
  const fontStyle: 'normal' | 'italic' = safeOpts.labelItalic ? 'italic' : 'normal';
  return {
    showBox,
    fontSize,
    fontWeight,
    fontStyle,
    textColor: safeOpts.labelTextColor || '#ffffff',
    backgroundColor: showFill ? (safeOpts.labelBgColor ?? defaultBg) : 'transparent',
    borderColor: showBorder
      ? (safeOpts.labelBorderColor !== undefined ? safeOpts.labelBorderColor : defaultBorderColor)
      : 'transparent',
    align: safeOpts.labelAlign,
  };
}

/**
 * Format geometric / price dimension text with a configurable symbol instead of a hardcoded '$'.
 */
export function formatShapeDimensionsLabel(
  priceSpan: number,
  options: {
    showDimensions?: boolean;
    dimensionSymbol?: string;
    showPercentChange?: boolean;
    basePrice?: number;
    showBars?: boolean;
    anchors?: Array<{ time?: any; dataIndex?: number }>;
  } = {},
  defaultSymbol: string = 'Δ'
): string {
  const showPrice = Boolean(options.showDimensions);
  const showPct = Boolean(options.showPercentChange);
  const showBars = Boolean(options.showBars);
  if (!showPrice && !showPct && !showBars) return '';

  const parts: string[] = [];
  if (showPrice) {
    const symRaw = options.dimensionSymbol !== undefined ? options.dimensionSymbol : defaultSymbol;
    let sym = '';
    if (symRaw && symRaw !== 'none') {
      sym = ['Δ', '↕', '↔', 'R', 'R:'].includes(symRaw) ? `${symRaw === 'R' ? 'R:' : symRaw} ` : symRaw;
    }
    parts.push(`${sym}${formatPrice(priceSpan)}`);
  }
  if (showPct && typeof options.basePrice === 'number' && options.basePrice > 0) {
    const pct = (priceSpan / options.basePrice) * 100;
    parts.push(`(${pct.toFixed(2)}%)`);
  }
  if (showBars && options.anchors && options.anchors.length >= 2) {
    const indices: number[] = [];
    for (const a of options.anchors as Array<{ time?: any; dataIndex?: number }>) {
      if (typeof a?.dataIndex === 'number' && Number.isFinite(a.dataIndex)) {
        indices.push(Math.round(a.dataIndex));
      }
    }
    if (indices.length < options.anchors.length) {
      try {
        const g = globalThis as any;
        const chart = g.__active_chart_instance__ || (typeof window !== 'undefined' && (window as any).__active_chart_instance__);
        const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : null;
        if (Array.isArray(dataList) && dataList.length > 0) {
          indices.length = 0;
          for (const a of options.anchors as Array<{ time?: any; dataIndex?: number }>) {
            if (typeof a?.dataIndex === 'number' && Number.isFinite(a.dataIndex)) {
              indices.push(Math.round(a.dataIndex));
            } else if (a?.time !== undefined) {
              const tNum = Number(a.time);
              const foundIdx = dataList.findIndex((d: any) => d && Number(d.timestamp) === tNum);
              if (foundIdx !== -1) indices.push(foundIdx);
            }
          }
        }
      } catch {}
    }
    if (indices.length >= 2) {
      const spanBars = Math.max(...indices) - Math.min(...indices) + 1;
      parts.push(`${spanBars} ${spanBars === 1 ? 'bar' : 'bars'}`);
    }
  }
  return parts.join(' ');
}

/**
 * Draw a crisp pill text badge (or plain text when showBox === false) scaled for pixelRatio and clamped inside canvas bounds.
 */
export function drawCrispPillLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  position: Point,
  options: CrispPillLabelOptions = {},
  pixelRatio: number = 1
): void {
  if (!text) return;
  const {
    fontSize = 11,
    fontWeight = 500,
    fontStyle = 'normal',
    textColor = '#ffffff',
    backgroundColor = 'rgba(30, 34, 45, 0.9)',
    borderColor,
    showBox = true,
    padX = 6,
    padY = 3,
    borderRadius = 4,
    align = 'center',
  } = options;

  ctx.save();
  ctx.font = `${fontStyle === 'italic' ? 'italic ' : ''}${fontWeight} ${fontSize * pixelRatio}px 'Rubik', sans-serif`;
  const textW = ctx.measureText(text).width / pixelRatio;
  const effectivePadX = showBox ? padX : 2;
  const effectivePadY = showBox ? padY : 1;
  const boxW = textW + effectivePadX * 2;
  const boxH = fontSize + effectivePadY * 2;
  const maxW = ctx.canvas.width / pixelRatio;
  const maxH = ctx.canvas.height / pixelRatio;

  let rawX = position.x;
  if (align === 'center') rawX -= boxW / 2;
  else if (align === 'right') rawX -= boxW;

  const boxX = Math.max(4, Math.min(maxW - boxW - 4, rawX));
  const boxY = Math.max(4, Math.min(maxH - boxH - 4, position.y - boxH / 2));

  const hasFill = showBox && !isTransparentCssColor(backgroundColor);
  const hasBorder = showBox && !isTransparentCssColor(borderColor);

  if (hasFill || hasBorder) {
    ctx.beginPath();
    ctx.roundRect(boxX * pixelRatio, boxY * pixelRatio, boxW * pixelRatio, boxH * pixelRatio, borderRadius * pixelRatio);
    if (hasFill && backgroundColor) {
      ctx.fillStyle = backgroundColor;
      ctx.fill();
    }
    if (hasBorder && borderColor) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1 * pixelRatio;
      ctx.stroke();
    }
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 3 * pixelRatio;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1 * pixelRatio;
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, (boxX + effectivePadX) * pixelRatio, (boxY + boxH / 2) * pixelRatio);
  ctx.restore();
}

/**
 * Draw a multi-line value/text card obeying no-outer-box, fill, outline, text color & typography options.
 */
export function drawCrispMultiLineCard(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  anchorPos: Point,
  styleOpts: LabelStyleOptions | undefined,
  defaults: {
    bg?: string;
    border?: string;
    text?: string;
    fontSize?: number;
    boldFirstLine?: boolean;
    padX?: number;
    padY?: number;
    radius?: number;
    align?: 'left' | 'center';
  } = {},
  pixelRatio: number = 1
): void {
  const cleanLines = lines.filter((l) => l && l.trim().length > 0);
  if (cleanLines.length === 0) return;

  const badge = resolveLabelBadgeStyle(
    styleOpts,
    defaults.border,
    defaults.bg ?? '#1e222d',
    true
  );
  const baseFont = styleOpts?.labelFontSize !== undefined ? (badge.fontSize ?? 11) : (defaults.fontSize ?? 12);
  const textColor = styleOpts?.labelTextColor || defaults.text || '#ffffff';
  const showBox = badge.showBox !== false;
  const padX = showBox ? (defaults.padX ?? 12) : 4;
  const padY = showBox ? (defaults.padY ?? 6) : 2;
  const radius = defaults.radius ?? 5;
  const lineHeight = baseFont + 4;

  ctx.save();
  let maxTextW = 0;
  const getFontForLine = (idx: number) => {
    const sz = idx === 0 ? baseFont : Math.max(8, baseFont - 1);
    const weight =
      styleOpts?.labelBold !== undefined
        ? styleOpts.labelBold
          ? 700
          : 400
        : idx === 0 && defaults.boldFirstLine !== false
        ? 600
        : 400;
    const style = badge.fontStyle === 'italic' ? 'italic ' : '';
    return `${style}${weight} ${sz * pixelRatio}px 'Rubik', sans-serif`;
  };

  for (let i = 0; i < cleanLines.length; i++) {
    ctx.font = getFontForLine(i);
    const w = ctx.measureText(cleanLines[i]).width / pixelRatio;
    if (w > maxTextW) maxTextW = w;
  }

  const cardW = maxTextW + padX * 2;
  const cardH = cleanLines.length * lineHeight + padY * 2;
  const maxW = ctx.canvas.width / pixelRatio;
  const maxH = ctx.canvas.height / pixelRatio;
  const rawX = defaults.align === 'left' ? anchorPos.x : anchorPos.x - cardW / 2;
  const cardX = Math.max(4, Math.min(maxW - cardW - 4, rawX));
  const cardY = Math.max(4, Math.min(maxH - cardH - 4, anchorPos.y - cardH / 2));

  const hasFill = showBox && !isTransparentCssColor(badge.backgroundColor);
  const hasBorder = showBox && !isTransparentCssColor(badge.borderColor);
  if (hasFill || hasBorder) {
    ctx.beginPath();
    ctx.roundRect(cardX * pixelRatio, cardY * pixelRatio, cardW * pixelRatio, cardH * pixelRatio, radius * pixelRatio);
    if (hasFill && badge.backgroundColor) {
      ctx.fillStyle = badge.backgroundColor;
      ctx.fill();
    }
    if (hasBorder && badge.borderColor) {
      ctx.strokeStyle = badge.borderColor;
      ctx.lineWidth = 1 * pixelRatio;
      ctx.stroke();
    }
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 3 * pixelRatio;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1 * pixelRatio;
  }

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  if (defaults.align === 'left') {
    ctx.textAlign = 'left';
  } else {
    ctx.textAlign = 'center';
  }
  const drawTextX = defaults.align === 'left' ? cardX + padX : cardX + cardW / 2;
  for (let i = 0; i < cleanLines.length; i++) {
    ctx.font = getFontForLine(i);
    const ty = cardY + padY + (i + 0.5) * lineHeight;
    ctx.fillText(cleanLines[i], drawTextX * pixelRatio, ty * pixelRatio);
  }
  ctx.restore();
}

export interface TwoPointDecorationOptions extends LabelStyleOptions {
  showMiddlePoint?: boolean;
  showDistance?: boolean;
  showAngle?: boolean;
  showPriceChange?: boolean;
  showPercentChange?: boolean;
  showBars?: boolean;
  showTime?: boolean;
  showLabel?: boolean;
  labelText?: string;
  leftArrow?: boolean;
  rightArrow?: boolean;
  arrowSize?: number;
}

/**
 * Resolve effective fill color/opacity for closed or fillable shape drawings.
 */
export function resolveShapeFillStyle(
  fillColor: string | undefined,
  lineColor: string | undefined,
  fillOpacity: number | undefined,
  defaultOpacity: number = 0.2
): string {
  const alpha = typeof fillOpacity === 'number' && Number.isFinite(fillOpacity)
    ? Math.max(0, Math.min(1, fillOpacity))
    : defaultOpacity;
  const base = fillColor && fillColor !== 'transparent' ? fillColor : (lineColor || '#2962FF');
  if (typeof fillOpacity === 'number' && Number.isFinite(fillOpacity)) {
    return resolveColorWithOpacity(base, lineColor || '#2962FF', alpha);
  }
  return base;
}

/**
 * Resolve anchor coordinates along a sloped 2-point segment at the visual pill center so
 * Left/Center/Right aligned pills track the actual line height cleanly.
 */
export function resolveLineLabelAnchor(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  text: string,
  style: CrispPillLabelOptions,
  align: 'left' | 'center' | 'right',
  pixelRatio: number = 1,
  sideMargin: number = 0.16
): { anchorX: number; anchorY: number; mid: Point; leftEnd: Point; rightEnd: Point; pillHeight: number } {
  const mid = midpoint(start, end);
  const hasHorizontalSpan = Math.abs(end.x - start.x) >= 1;
  const leftEnd = hasHorizontalSpan && end.x < start.x ? end : start;
  const rightEnd = hasHorizontalSpan && end.x < start.x ? start : end;
  const tPos = align === 'left' ? sideMargin : align === 'right' ? 1 - sideMargin : 0.5;
  const anchorX = leftEnd.x + (rightEnd.x - leftEnd.x) * tPos;

  const fontSz = style.fontSize ?? 11;
  const fontWt = style.fontWeight ?? 600;
  const fontSt = style.fontStyle === 'italic' ? 'italic ' : '';
  const showBox = style.showBox !== false;
  const padX = showBox ? (style.padX ?? 6) : 2;
  const padY = showBox ? (style.padY ?? 3) : 1;
  const pillHeight = fontSz + padY * 2;

  let pillCenterX = anchorX;
  if (hasHorizontalSpan && align !== 'center' && text) {
    ctx.save();
    ctx.font = `${fontSt}${fontWt} ${fontSz * pixelRatio}px 'Rubik', sans-serif`;
    const boxW = ctx.measureText(text).width / pixelRatio + padX * 2;
    ctx.restore();
    const rawCenterX = align === 'left' ? anchorX + boxW / 2 : anchorX - boxW / 2;
    pillCenterX = Math.max(leftEnd.x, Math.min(rightEnd.x, rawCenterX));
  }

  const spanX = rightEnd.x - leftEnd.x;
  const tLineY = hasHorizontalSpan && Math.abs(spanX) >= 1
    ? Math.max(0, Math.min(1, (pillCenterX - leftEnd.x) / spanX))
    : tPos;
  const anchorY = leftEnd.y + (rightEnd.y - leftEnd.y) * tLineY;

  return { anchorX, anchorY, mid, leftEnd, rightEnd, pillHeight };
}

/**
 * Draw custom label along a channel defined by left-to-right top/bottom edge segment pairs.
 */
export function drawChannelCustomLabel(
  ctx: CanvasRenderingContext2D,
  lineA: [Point, Point],
  lineB: [Point, Point],
  options: LabelStyleOptions & { showLabel?: boolean; labelText?: string },
  lineColor: string,
  pixelRatio: number = 1
): void {
  const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
  if (!customLabel) return;

  const sortEdge = (p0: Point, p1: Point): [Point, Point] =>
    Math.abs(p1.x - p0.x) >= 1 && p1.x < p0.x ? [p1, p0] : [p0, p1];
  const [aL, aR] = sortEdge(lineA[0], lineA[1]);
  const [bL, bR] = sortEdge(lineB[0], lineB[1]);

  const midY_A = (aL.y + aR.y) / 2;
  const midY_B = (bL.y + bR.y) / 2;
  const [topL, topR] = midY_A <= midY_B ? [aL, aR] : [bL, bR];
  const [botL, botR] = midY_A <= midY_B ? [bL, bR] : [aL, aR];

  const align = options.labelAlign ?? 'center';
  const vAlign = options.labelVAlign ?? 'middle';

  const targetL =
    vAlign === 'top'
      ? topL
      : vAlign === 'bottom'
      ? botL
      : { x: (topL.x + botL.x) / 2, y: (topL.y + botL.y) / 2 };
  const targetR =
    vAlign === 'top'
      ? topR
      : vAlign === 'bottom'
      ? botR
      : { x: (topR.x + botR.x) / 2, y: (topR.y + botR.y) / 2 };

  const badgeStyle = resolveLabelBadgeStyle(options, lineColor || '#2962FF', 'rgba(19, 23, 34, 0.86)', true);
  const { anchorX, anchorY, pillHeight } = resolveLineLabelAnchor(
    ctx,
    targetL,
    targetR,
    customLabel,
    badgeStyle,
    align,
    pixelRatio,
    0.12
  );
  const clearance = Math.max(14, Math.round(pillHeight / 2 + 6));
  const labelY =
    vAlign === 'top'
      ? anchorY - clearance
      : vAlign === 'bottom'
      ? anchorY + clearance
      : anchorY;

  drawCrispPillLabel(
    ctx,
    customLabel,
    { x: anchorX, y: labelY },
    { ...badgeStyle, align },
    pixelRatio
  );
}

/**
 * Shared renderer for two-point line decorations: arrowheads, midpoint handle dot,
 * measurement stats pill, and optional custom text label.
 */
export function drawTwoPointLineDecorations(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  metricsSource: {
    style: DrawingStyle;
    getPriceChange: () => { absolute: number; percentage: number };
    getBarCount: () => number;
    getTimeSpan?: () => number;
  },
  options: TwoPointDecorationOptions,
  pixelRatio: number = 1
): void {
  const lineColor = metricsSource.style.lineColor || '#2962FF';
  const arrowSz = options.arrowSize ?? 12;

  if (options.rightArrow) {
    ctx.save();
    ctx.fillStyle = lineColor;
    drawFilledArrowHead(ctx, start, end, arrowSz, pixelRatio);
    ctx.restore();
  }
  if (options.leftArrow) {
    ctx.save();
    ctx.fillStyle = lineColor;
    drawFilledArrowHead(ctx, end, start, arrowSz, pixelRatio);
    ctx.restore();
  }

  const mid = midpoint(start, end);
  if (options.showMiddlePoint) {
    ctx.save();
    ctx.fillStyle = '#131722';
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.5 * pixelRatio;
    ctx.beginPath();
    ctx.arc(mid.x * pixelRatio, mid.y * pixelRatio, 4 * pixelRatio, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const statParts: string[] = [];
  if (options.showDistance) {
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    statParts.push(`${dist.toFixed(0)}px`);
  }
  if (options.showAngle) {
    statParts.push(`${getLineAngleDegrees(start, end).toFixed(1)}°`);
  }
  if (options.showPriceChange) {
    const { absolute } = metricsSource.getPriceChange();
    const sign = absolute >= 0 ? '+' : '';
    statParts.push(`${sign}${formatPrice(absolute)}`);
  }
  if (options.showPercentChange) {
    const { percentage } = metricsSource.getPriceChange();
    const sign = percentage >= 0 ? '+' : '';
    statParts.push(`${sign}${percentage.toFixed(2)}%`);
  }
  if (options.showBars) {
    const bars = metricsSource.getBarCount();
    statParts.push(`${bars} ${bars === 1 ? 'bar' : 'bars'}`);
  }
  if (options.showTime && typeof metricsSource.getTimeSpan === 'function') {
    const days = metricsSource.getTimeSpan();
    statParts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  }

  const align = options.labelAlign ?? 'center';
  const goesUp = end.y < start.y;
  const customText = options.showLabel !== false ? (options.labelText || '').trim() : '';
  const vAlign = options.labelVAlign ?? 'top';
  const textStyle = resolveLabelBadgeStyle(options, lineColor, 'rgba(19, 23, 34, 0.88)', true);
  const { anchorX: textAnchorX, anchorY: textAnchorY, pillHeight } = resolveLineLabelAnchor(
    ctx,
    start,
    end,
    customText,
    textStyle,
    align,
    pixelRatio
  );
  const lineOffsetDist = Math.max(16, Math.round(pillHeight / 2 + 8));
  const middleStatClearance = Math.max(25, Math.round(pillHeight + 9));

  if (statParts.length > 0) {
    const statY = customText
      ? vAlign === 'bottom'
        ? mid.y - lineOffsetDist
        : vAlign === 'middle'
        ? mid.y + (goesUp ? -middleStatClearance : middleStatClearance)
        : mid.y + lineOffsetDist
      : mid.y + (goesUp ? -lineOffsetDist : lineOffsetDist);
    const statStyle = resolveLabelBadgeStyle(options, 'rgba(255, 255, 255, 0.12)', '#1e222d', false);
    drawCrispPillLabel(
      ctx,
      statParts.join(' | '),
      { x: mid.x, y: statY },
      { ...statStyle, align: 'center' },
      pixelRatio
    );
  }

  if (customText) {
    const textY =
      vAlign === 'middle'
        ? textAnchorY
        : vAlign === 'bottom'
        ? textAnchorY + lineOffsetDist
        : textAnchorY - lineOffsetDist;
    drawCrispPillLabel(
      ctx,
      customText,
      { x: textAnchorX, y: textY },
      { ...textStyle, align: align === 'center' ? 'center' : align },
      pixelRatio
    );
  }
}
