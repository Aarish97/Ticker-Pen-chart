export interface PlacedLabelBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface HorizontalLabeledLine {
  y: number;
  x1: number;
  x2: number;
  strokeStyle: string;
  lineWidth?: number;
  labelText?: string;
  labelColor?: string;
  /** Preferred anchor coordinate for the label within [visX1, visX2]. */
  anchorX?: number;
  align?: 'left' | 'right' | 'center';
  minX?: number;
  maxX?: number;
}

/** Resolve active price precision from chart symbol metadata or indicator fallback. */
export function resolveSymbolPricePrecision(chart: any, indicator: any): number {
  return Math.max(
    0,
    Math.min(10, Number(chart?.getSymbol?.()?.pricePrecision ?? indicator?.precision ?? 2) || 2),
  );
}

/** Resolve the active canvas background color with slight alpha for crisp text halo outlines. */
export function resolveCanvasBackdropColor(alpha = 0.92): string {
  const raw =
    typeof window !== 'undefined' && typeof (window as any).__chart_styles__?.bgColor === 'string'
      ? (window as any).__chart_styles__.bgColor.trim()
      : '';
  const hexMatch = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    const h = hexMatch[1].length === 3 ? hexMatch[1].split('').map((c: string) => c + c).join('') : hexMatch[1];
    return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, ${alpha})`;
  }
  const rgbMatch = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  return `rgba(19, 23, 34, ${alpha})`;
}

const framePlacedMap = new WeakMap<CanvasRenderingContext2D, { boxes: PlacedLabelBox[]; scheduled: boolean }>();

function getFramePlacedBoxes(ctx: CanvasRenderingContext2D): PlacedLabelBox[] {
  let entry = framePlacedMap.get(ctx);
  if (!entry) {
    entry = { boxes: [], scheduled: false };
    framePlacedMap.set(ctx, entry);
  }
  if (!entry.scheduled) {
    entry.scheduled = true;
    queueMicrotask(() => {
      entry!.boxes.length = 0;
      entry!.scheduled = false;
    });
  }
  return entry.boxes;
}

function boxesOverlap(a: PlacedLabelBox, b: PlacedLabelBox, padY = 2): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom + padY <= b.top || a.top >= b.bottom + padY);
}

/**
 * Resolve a non-overlapping horizontal label position along `[boundLeft, boundRight]` on line `y`
 * so adjacent horizontal levels never pile text over each other while remaining strictly on their line.
 */
function resolveLabelBox(
  y: number,
  textWidth: number,
  anchorX: number,
  align: 'left' | 'right' | 'center',
  boundLeft: number,
  boundRight: number,
  placed: PlacedLabelBox[],
): PlacedLabelBox | null {
  const padX = 2;
  const pillH = 14;
  const boxW = textWidth + padX * 2;
  if (boundRight - boundLeft < Math.min(24, boxW)) return null;

  const minLeft = boundLeft;
  const maxLeft = Math.max(minLeft, boundRight - boxW);
  const rawLeft =
    align === 'right' ? anchorX - boxW : align === 'center' ? anchorX - boxW / 2 : anchorX;
  const baseLeft = Math.max(minLeft, Math.min(maxLeft, rawLeft));
  const halfH = pillH / 2;

  const makeBox = (left: number): PlacedLabelBox => ({
    left,
    top: y - halfH,
    right: left + boxW,
    bottom: y + halfH,
  });

  const candidateOffsets: number[] = [0];
  const step = boxW + 8;
  const dir = align === 'right' ? -1 : 1;
  for (let i = 1; i <= 5; i++) {
    candidateOffsets.push(dir * step * i);
    candidateOffsets.push(-dir * step * i);
  }

  for (const offset of candidateOffsets) {
    const left = Math.max(minLeft, Math.min(maxLeft, baseLeft + offset));
    const candidate = makeBox(left);
    if (!placed.some((existing) => boxesOverlap(candidate, existing))) {
      return candidate;
    }
  }
  return makeBox(baseLeft);
}

/** Stroke a solid (`setLineDash([])`) horizontal segment cleanly broken around all intersecting label gaps. */
function strokeSolidSegmentWithGaps(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  gaps: PlacedLabelBox[],
): void {
  const start = Math.min(x1, x2);
  const end = Math.max(x1, x2);
  if (end - start <= 0.5) return;

  const overlapping = gaps
    .filter((box) => y >= box.top - 2 && y <= box.bottom + 2 && box.right + 3 > start && box.left - 3 < end)
    .map((box) => [Math.max(start, box.left - 3), Math.min(end, box.right + 3)] as [number, number])
    .sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const [gStart, gEnd] of overlapping) {
    const prev = merged[merged.length - 1];
    if (prev && gStart <= prev[1]) prev[1] = Math.max(prev[1], gEnd);
    else merged.push([gStart, gEnd]);
  }

  ctx.setLineDash([]);
  ctx.beginPath();
  let cursor = start;
  for (let i = 0; i < merged.length; i++) {
    const [gStart, gEnd] = merged[i];
    // Suppress tiny outer left-edge dots (e.g. 1-6px stub before a left-anchored label).
    const minSeg = i === 0 && cursor === start ? 6 : 0.5;
    if (gStart > cursor + minSeg) {
      ctx.moveTo(cursor, y);
      ctx.lineTo(gStart, y);
    }
    cursor = Math.max(cursor, gEnd);
  }
  // Suppress tiny outer right-edge ticks after a right-anchored label.
  const minTail = merged.length > 0 ? 8 : 0.5;
  if (end > cursor + minTail) {
    ctx.moveTo(cursor, y);
    ctx.lineTo(end, y);
  }
  ctx.stroke();
}

/**
 * Draw multiple solid horizontal lines with on-line value labels cleanly masked so lines never cross through text.
 * Supports pre-existing `placedBoxes` across segments and optionally runs `drawBeforeLabels` (e.g. diagonal links)
 * before rendering the crisp label badges on top.
 */
export function drawHorizontalLinesWithLabels(
  ctx: CanvasRenderingContext2D,
  viewportWidth: number,
  lines: HorizontalLabeledLine[],
  options?: {
    font?: string;
    placedBoxes?: PlacedLabelBox[];
    drawUnderLabels?: () => void;
  },
): PlacedLabelBox[] {
  const placed = options?.placedBoxes ?? getFramePlacedBoxes(ctx);
  const font = options?.font ?? '12px Arial, sans-serif';

  ctx.save();
  ctx.setLineDash([]);
  ctx.font = font;

  const resolved = lines.map((line) => {
    const segStart = Math.max(0, Math.min(line.x1, line.x2));
    const segEnd = Math.min(viewportWidth, Math.max(line.x1, line.x2));
    let box: PlacedLabelBox | null = null;
    if (line.labelText && segEnd - segStart >= 18) {
      const boundLeft = Math.max(segStart + 2, line.minX ?? 4);
      const boundRight = Math.min(segEnd - 2, line.maxX ?? viewportWidth - 4);
      const textWidth = ctx.measureText(line.labelText).width;
      const align = line.align ?? 'right';
      const defaultAnchor = align === 'right' ? boundRight : align === 'center' ? (boundLeft + boundRight) / 2 : boundLeft;
      box = resolveLabelBox(
        line.y,
        textWidth,
        line.anchorX ?? defaultAnchor,
        align,
        boundLeft,
        boundRight,
        placed,
      );
      if (box) placed.push(box);
    }
    return { line, segStart, segEnd, box };
  });

  // Pass 1: stroke all solid horizontal lines with clean gaps around all frame label boxes.
  for (const item of resolved) {
    if (item.segEnd <= item.segStart) continue;
    ctx.strokeStyle = item.line.strokeStyle;
    ctx.lineWidth = Math.max(1, Number(item.line.lineWidth) || 1);
    strokeSolidSegmentWithGaps(ctx, item.segStart, item.segEnd, item.line.y, placed);
  }

  // Optional pass for secondary solid strokes (e.g., Auto Fib pivot-to-pivot line), clipped cleanly around label boxes.
  if (options?.drawUnderLabels) {
    ctx.save();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.rect(-10000, -10000, 20000, 20000);
    for (const box of placed) {
      ctx.rect(box.left - 3, box.top, box.right - box.left + 6, box.bottom - box.top);
    }
    ctx.clip('evenodd');
    options.drawUnderLabels();
    ctx.restore();
  }

  // Pass 2: draw clean on-line value labels directly with no dark background layer behind them.
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const item of resolved) {
    if (!item.box || !item.line.labelText) continue;
    const { box, line } = item;
    ctx.fillStyle = line.labelColor ?? line.strokeStyle;
    ctx.fillText(line.labelText, box.left + 2, line.y + 0.5, box.right - box.left - 4);
  }

  ctx.restore();
  return placed;
}
