import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Viewport } from '../../core/types';
import type {
  FixedRangeVolumeProfile,
  VolumeProfileMode,
  VolumeProfilePlacement,
  VolumeProfileResult,
} from './fixed-range-volume-profile';
import { applyStyle, drawControlPoints, drawDashedLine, drawLabel, drawLine, formatPrice } from '../../rendering/canvas-utils';
import { drawVerticalBracketPreview } from './bars-pattern-pane-view';
import { isPeriodVisible } from './anchored-vwap-pane-view';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

function formatCompactVolume(vol: number): string {
  const abs = Math.abs(vol);
  const sign = vol < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
}

export interface RenderVolumeProfileOptions {
  leftX: number;
  rightX: number;
  /** Optional override for histogram right anchor (defaults to rightX; Anchored Volume Profile uses viewport.width) */
  histogramRightX?: number;
  /** Optional explicit max histogram width in CSS px */
  maxHistogramWidth?: number;
  pixelRatio: number;
  placement?: VolumeProfilePlacement;
  volumeMode?: VolumeProfileMode;
  widthPercent?: number;
  showVolumeProfile?: boolean;
  showValues?: boolean;
  valuesColor?: string;
  upVolumeColor?: string;
  downVolumeColor?: string;
  vaUpColor?: string;
  vaDownColor?: string;
  showLabels?: boolean;
  showVah?: boolean;
  vahColor?: string;
  vahStyle?: 'solid' | 'dashed' | 'dotted';
  vahOpacity?: number;
  showVal?: boolean;
  valColor?: string;
  valStyle?: 'solid' | 'dashed' | 'dotted';
  valOpacity?: number;
  showPoc?: boolean;
  showVahVal?: boolean;
  showDevelopingPoc?: boolean;
  developingPocColor?: string;
  developingPocStyle?: 'solid' | 'dashed' | 'dotted';
  developingPocOpacity?: number;
  showDevelopingVa?: boolean;
  developingVaColor?: string;
  developingVaStyle?: 'solid' | 'dashed' | 'dotted';
  developingVaOpacity?: number;
  histogramBoxColor?: string;
  extendPocRight?: boolean;
  extendVaRight?: boolean;
  pocFullWidth?: boolean;
  pocColor?: string;
  pocStyle?: 'solid' | 'dashed' | 'dotted';
  pocOpacity?: number;
  barToPixelX?: (idx: number) => number | null;
  anchorLineColor?: string;
  anchorOnly?: boolean;
  isHighlighted?: boolean;
}

function drawStyledHLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  color: string,
  opacity: number,
  lineStyle: 'solid' | 'dashed' | 'dotted',
  lineWidth: number,
  pixelRatio: number
): void {
  if (!color || color === 'transparent' || opacity <= 0) return;
  const resolved = resolveColorWithOpacity(color, color, opacity);
  ctx.save();
  applyStyle(ctx, { lineColor: resolved, lineStyle, lineWidth }, pixelRatio);
  drawLine(ctx, { x: x1, y }, { x: x2, y }, pixelRatio);
  ctx.restore();
}

export function renderVolumeProfileHistogram(
  ctx: CanvasRenderingContext2D,
  viewport: Viewport,
  profile: VolumeProfileResult,
  opts: RenderVolumeProfileOptions
): void {
  const {
    leftX,
    rightX,
    histogramRightX,
    maxHistogramWidth,
    pixelRatio,
    placement = 'left',
    volumeMode = 'up-down',
    widthPercent = 30,
    showVolumeProfile = true,
    showValues = false,
    valuesColor = '#b2b5be',
    upVolumeColor = 'rgba(8, 153, 129, 0.5)',
    downVolumeColor = 'rgba(218, 52, 102, 0.5)',
    vaUpColor = 'rgba(26, 178, 172, 0.86)',
    vaDownColor = 'rgba(218, 52, 102, 0.86)',
    showLabels = false,
    showVah,
    vahColor = '#787b86',
    vahStyle = 'solid',
    vahOpacity = 1,
    showVal,
    valColor = '#787b86',
    valStyle = 'solid',
    valOpacity = 1,
    showPoc = true,
    showVahVal = false,
    showDevelopingPoc = false,
    developingPocColor = '#787b86',
    developingPocStyle = 'solid',
    developingPocOpacity = 1,
    showDevelopingVa = false,
    developingVaColor = '#089981',
    developingVaStyle = 'solid',
    developingVaOpacity = 1,
    histogramBoxColor,
    extendPocRight = false,
    extendVaRight = false,
    pocFullWidth = false,
    pocColor,
    pocStyle = 'solid',
    pocOpacity = 1,
    barToPixelX,
    anchorLineColor,
    anchorOnly = false,
    isHighlighted = false,
  } = opts;

  const boxSpanW = Math.max(4, rightX - leftX);
  const histRight = histogramRightX ?? rightX;
  const yTop = viewport.priceScale.priceToCoordinate(profile.maxHigh);
  const yBot = viewport.priceScale.priceToCoordinate(profile.minLow);
  const yPoc = viewport.priceScale.priceToCoordinate(profile.pocPrice);
  const yVah = viewport.priceScale.priceToCoordinate(profile.vahPrice);
  const yVal = viewport.priceScale.priceToCoordinate(profile.valPrice);

  if (yTop === null || yBot === null) return;

  const boxTop = Math.min(yTop, yBot);
  const boxBot = Math.max(yTop, yBot);
  const boxH = Math.max(8, boxBot - boxTop);

  // 1. Histogram Box fill over the anchored/selected candles [leftX .. rightX]
  const resolvedBoxColor =
    histogramBoxColor ?? (anchorOnly ? 'rgba(26, 178, 172, 0.065)' : 'rgba(33, 150, 243, 0.08)');
  if (resolvedBoxColor && resolvedBoxColor !== 'transparent') {
    ctx.fillStyle = resolvedBoxColor;
    ctx.fillRect(leftX * pixelRatio, boxTop * pixelRatio, boxSpanW * pixelRatio, boxH * pixelRatio);
  }

  if (anchorOnly && isHighlighted) {
    ctx.save();
    ctx.strokeStyle = anchorLineColor || 'rgba(33, 150, 243, 0.78)';
    ctx.lineWidth = 1.25 * pixelRatio;
    drawDashedLine(ctx, { x: leftX, y: boxTop }, { x: leftX, y: boxBot }, [4, 3], pixelRatio);
    ctx.restore();
  }

  // 2. Horizontal volume histogram bars
  const clampedPct = Math.max(10, Math.min(100, widthPercent));
  const defaultBasisW = anchorOnly
    ? Math.max(120, (histRight - leftX) * 0.82)
    : Math.max(24, boxSpanW);
  const maxBarW = maxHistogramWidth ?? Math.max(18, defaultBasisW * (clampedPct / 100));

  if (showVolumeProfile) {
    for (const row of profile.rows) {
      const rY1 = viewport.priceScale.priceToCoordinate(row.priceHigh);
      const rY2 = viewport.priceScale.priceToCoordinate(row.priceLow);
      if (rY1 === null || rY2 === null) continue;
      const rawRowH = Math.abs(rY2 - rY1);
      const gapPx = rawRowH > 4 ? 1.2 : 0.6;
      const rowTop = Math.min(rY1, rY2);
      const rowH = Math.max(1.5, rawRowH - gapPx);

      let barEndLeft = leftX;
      let barEndRight = leftX;
      const rowUpColor = row.inValueArea ? vaUpColor : upVolumeColor;
      const rowDownColor = row.inValueArea ? vaDownColor : downVolumeColor;

      if (volumeMode === 'delta') {
        const deltaW = (Math.abs(row.deltaVolume) / profile.maxRowDelta) * maxBarW;
        if (deltaW >= 1) {
          const isPos = row.deltaVolume >= 0;
          ctx.fillStyle = isPos ? rowUpColor : rowDownColor;
          const xStart = placement === 'right' ? histRight - deltaW : leftX;
          ctx.fillRect(xStart * pixelRatio, rowTop * pixelRatio, deltaW * pixelRatio, rowH * pixelRatio);
          barEndLeft = xStart;
          barEndRight = xStart + deltaW;
        }
      } else if (volumeMode === 'total') {
        const totalW = (row.totalVolume / profile.maxRowVolume) * maxBarW;
        if (totalW >= 1) {
          ctx.fillStyle = rowUpColor;
          const xStart = placement === 'right' ? histRight - totalW : leftX;
          ctx.fillRect(xStart * pixelRatio, rowTop * pixelRatio, totalW * pixelRatio, rowH * pixelRatio);
          barEndLeft = xStart;
          barEndRight = xStart + totalW;
        }
      } else {
        const totalW = (row.totalVolume / profile.maxRowVolume) * maxBarW;
        if (totalW >= 1) {
          const upFrac = row.totalVolume > 0 ? row.upVolume / row.totalVolume : 0.5;
          const upW = totalW * upFrac;
          const downW = totalW - upW;

          if (placement === 'right') {
            const totalStart = histRight - totalW;
            if (downW > 0 && rowDownColor !== 'transparent') {
              ctx.fillStyle = rowDownColor;
              ctx.fillRect(totalStart * pixelRatio, rowTop * pixelRatio, downW * pixelRatio, rowH * pixelRatio);
            }
            if (upW > 0 && rowUpColor !== 'transparent') {
              ctx.fillStyle = rowUpColor;
              ctx.fillRect((totalStart + downW) * pixelRatio, rowTop * pixelRatio, upW * pixelRatio, rowH * pixelRatio);
            }
            barEndLeft = totalStart;
            barEndRight = histRight;
          } else {
            if (upW > 0 && rowUpColor !== 'transparent') {
              ctx.fillStyle = rowUpColor;
              ctx.fillRect(leftX * pixelRatio, rowTop * pixelRatio, upW * pixelRatio, rowH * pixelRatio);
            }
            if (downW > 0 && rowDownColor !== 'transparent') {
              ctx.fillStyle = rowDownColor;
              ctx.fillRect((leftX + upW) * pixelRatio, rowTop * pixelRatio, downW * pixelRatio, rowH * pixelRatio);
            }
            barEndLeft = leftX;
            barEndRight = leftX + totalW;
          }
        }
      }

      if (showValues && rowH >= 10 && barEndRight - barEndLeft >= 14) {
        const textVal = volumeMode === 'delta'
          ? formatCompactVolume(row.deltaVolume)
          : formatCompactVolume(row.totalVolume);
        ctx.font = `500 ${Math.round(9 * pixelRatio)}px 'Rubik', sans-serif`;
        ctx.fillStyle = valuesColor === 'transparent' ? '#e0e3eb' : valuesColor;
        ctx.textBaseline = 'middle';
        const midY = (rowTop + rowH / 2) * pixelRatio;
        if (placement === 'right') {
          ctx.textAlign = 'right';
          ctx.fillText(textVal, (histRight - 4) * pixelRatio, midY);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(textVal, (leftX + 4) * pixelRatio, midY);
        }
      }
    }
  }

  // 3. Developing POC & Developing VA stepped lines
  if ((showDevelopingPoc || showDevelopingVa) && Array.isArray(profile.developing) && profile.developing.length >= 2 && barToPixelX) {
    const drawSteppedSeries = (
      getPrice: (d: NonNullable<VolumeProfileResult['developing']>[number]) => number,
      color: string,
      opacity: number,
      lineStyle: 'solid' | 'dashed' | 'dotted'
    ) => {
      if (!color || color === 'transparent' || opacity <= 0) return;
      const resolved = resolveColorWithOpacity(color, color, opacity);
      ctx.save();
      applyStyle(ctx, { lineColor: resolved, lineStyle, lineWidth: 1.3 }, pixelRatio);
      ctx.beginPath();
      let started = false;
      let prevX = 0;
      let prevY = 0;
      for (const sample of profile.developing!) {
        const sx = barToPixelX(sample.barIndex);
        const sy = viewport.priceScale.priceToCoordinate(getPrice(sample));
        if (sx === null || sy === null || !Number.isFinite(sx) || !Number.isFinite(sy)) continue;
        if (!started) {
          ctx.moveTo(sx * pixelRatio, sy * pixelRatio);
          started = true;
        } else {
          ctx.lineTo(sx * pixelRatio, prevY * pixelRatio);
          ctx.lineTo(sx * pixelRatio, sy * pixelRatio);
        }
        prevX = sx;
        prevY = sy;
      }
      if (started && prevX < rightX) {
        ctx.lineTo(rightX * pixelRatio, prevY * pixelRatio);
      }
      if (started) ctx.stroke();
      ctx.restore();
    };

    if (showDevelopingPoc) {
      drawSteppedSeries((d) => d.pocPrice, developingPocColor, developingPocOpacity, developingPocStyle);
    }
    if (showDevelopingVa) {
      drawSteppedSeries((d) => d.vahPrice, developingVaColor, developingVaOpacity, developingVaStyle);
      drawSteppedSeries((d) => d.valPrice, developingVaColor, developingVaOpacity, developingVaStyle);
    }
  }

  // 4. VAH / VAL horizontal lines
  const vaLineEnd = extendVaRight ? viewport.width : rightX;
  const renderVah = showVah ?? showVahVal;
  const renderVal = showVal ?? showVahVal;
  if (renderVah && yVah !== null) {
    drawStyledHLine(ctx, leftX, vaLineEnd, yVah, vahColor, vahOpacity, vahStyle, 1.25, pixelRatio);
  }
  if (renderVal && yVal !== null) {
    drawStyledHLine(ctx, leftX, vaLineEnd, yVal, valColor, valOpacity, valStyle, 1.25, pixelRatio);
  }

  // 5. POC Line & Optional Label
  if (showPoc && yPoc !== null) {
    const pocStart = pocFullWidth ? 0 : leftX;
    const pocEnd = pocFullWidth || extendPocRight ? viewport.width : (anchorOnly ? histRight : rightX);
    const resolvedPocColor = pocColor || '#e0e3eb';
    drawStyledHLine(ctx, pocStart, pocEnd, yPoc, resolvedPocColor, pocOpacity, pocStyle, 1.5, pixelRatio);

    if (showLabels) {
      const labelTargetX = anchorOnly
        ? viewport.width - 78
        : (extendPocRight ? viewport.width - 78 : Math.min(viewport.width - 78, rightX + 4));
      drawLabel(
        ctx,
        `POC ${formatPrice(profile.pocPrice)}`,
        { x: labelTargetX, y: yPoc },
        {
          font: "600 10px 'Rubik', sans-serif",
          textColor: '#131722',
          backgroundColor: '#d1d4dc',
          padding: 3,
          borderRadius: 3,
          textAlign: 'left',
        },
        pixelRatio
      );
    }
  }
}

export class FixedRangeVolumeProfilePaneView implements IPrimitivePaneView {
  private _renderer: FixedRangeVolumeProfilePaneRenderer;

  constructor(drawing: FixedRangeVolumeProfile) {
    this._renderer = new FixedRangeVolumeProfilePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class FixedRangeVolumeProfilePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: FixedRangeVolumeProfile;

  constructor(drawing: FixedRangeVolumeProfile) {
    this._drawing = drawing;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope: BitmapCoordinatesRenderingScope) => {
      this.drawImpl(scope);
    });
  }

  private drawImpl(scope: BitmapCoordinatesRenderingScope): void {
    const { context: ctx, horizontalPixelRatio } = scope;
    const pixelRatio = horizontalPixelRatio;
    const viewport = this._drawing.getViewport();
    if (!viewport || !this._drawing.options.visible || !this._drawing.isValid()) return;

    const opts = this._drawing.profileOptions;
    const isCreating = (this._drawing as any)._isDrawing === true;
    if (!isCreating && !isPeriodVisible(opts.visibility)) return;

    const p0 = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);
    if (!p0) return;
    const p1 = this._drawing.anchors.length >= 2
      ? this._drawing.anchorToPixel(this._drawing.anchors[1], viewport)
      : null;

    const lineColor = this._drawing.style.lineColor || '#2962FF';
    const state = this._drawing.state;
    const isHighlighted = state === 'selected' || state === 'editing' || state === 'hovered';

    if (isCreating) {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawVerticalBracketPreview(
        ctx,
        viewport,
        p0,
        p1,
        this._drawing.style,
        lineColor,
        pixelRatio,
        controlPoints,
        this._drawing.id
      );
      return;
    }

    if (!p1) return;

    const leftX = Math.min(p0.x, p1.x);
    const rightX = this._drawing.getEffectiveRightX(p0.x, p1.x);
    const profile = this._drawing.computeProfile();
    ctx.save();

    if (profile) {
      renderVolumeProfileHistogram(ctx, viewport, profile, {
        leftX,
        rightX,
        pixelRatio,
        placement: opts.placement ?? 'left',
        volumeMode: opts.volumeMode ?? 'up-down',
        widthPercent: opts.widthPercent ?? 30,
        showVolumeProfile: opts.showVolumeProfile ?? true,
        showValues: opts.showValues ?? false,
        valuesColor: opts.valuesColor ?? '#787b86',
        upVolumeColor: opts.upVolumeColor ?? 'rgba(8, 153, 129, 0.5)',
        downVolumeColor: opts.downVolumeColor ?? 'rgba(218, 52, 102, 0.5)',
        vaUpColor: opts.vaUpColor ?? 'rgba(26, 178, 172, 0.86)',
        vaDownColor: opts.vaDownColor ?? 'rgba(218, 52, 102, 0.86)',
        showLabels: opts.showLabels === true,
        showVah: opts.showVah ?? opts.showVahVal ?? false,
        vahColor: opts.vahColor ?? '#787b86',
        vahStyle: opts.vahStyle ?? 'solid',
        vahOpacity: opts.vahOpacity ?? 1,
        showVal: opts.showVal ?? opts.showVahVal ?? false,
        valColor: opts.valColor ?? '#787b86',
        valStyle: opts.valStyle ?? 'solid',
        valOpacity: opts.valOpacity ?? 1,
        showPoc: opts.showPoc !== false,
        pocColor: opts.pocColor ?? '#e0e3eb',
        pocStyle: opts.pocStyle ?? 'solid',
        pocOpacity: opts.pocOpacity ?? 1,
        showVahVal: opts.showVahVal === true,
        showDevelopingPoc: opts.showDevelopingPoc === true,
        developingPocColor: opts.developingPocColor ?? '#787b86',
        developingPocStyle: opts.developingPocStyle ?? 'solid',
        developingPocOpacity: opts.developingPocOpacity ?? 1,
        showDevelopingVa: opts.showDevelopingVa === true,
        developingVaColor: opts.developingVaColor ?? '#089981',
        developingVaStyle: opts.developingVaStyle ?? 'solid',
        developingVaOpacity: opts.developingVaOpacity ?? 1,
        histogramBoxColor: opts.histogramBoxColor ?? 'rgba(33, 150, 243, 0.08)',
        extendPocRight: opts.extendPocRight === true,
        extendVaRight: opts.extendVaRight === true,
        barToPixelX: this._drawing.chartContext?.barToPixelX,
        isHighlighted,
      });
    }

    ctx.restore();

    if (isHighlighted) {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, '#2962FF', this._drawing.id);
    }
  }
}
