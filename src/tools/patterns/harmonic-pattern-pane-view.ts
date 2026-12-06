import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import { type HarmonicPattern, computeTrianglePatternGeometry } from './harmonic-pattern';
import {
  applyStyle,
  drawControlPoints,
  drawDashedLine,
  drawLabel,
  drawLine,
  getGlobalDrawingPlacedCount,
} from '../../rendering/canvas-utils';

export class HarmonicPatternPaneView implements IPrimitivePaneView {
  private _renderer: HarmonicPatternPaneRenderer;

  constructor(drawing: HarmonicPattern) {
    this._renderer = new HarmonicPatternPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

export function getPatternLabelBackground(textColor: string, fallbackBg: string): string {
  const c = (textColor || '').trim().toLowerCase();
  if (c === '#131722' || c === '#000000' || c === '#000') {
    return '#e0e3eb';
  }
  return fallbackBg;
}

export function resolveColorWithOpacity(color: string | undefined, fallbackColor: string, opacity: number): string {
  const src = color && color !== 'transparent' ? color.trim() : fallbackColor;
  if (!src) return `rgba(41, 98, 255, ${opacity})`;
  if (src.startsWith('#')) {
    let hex = src.slice(1);
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return `rgba(${r}, ${g}, ${b}, ${opacity})`;
      }
    }
  }
  const rgbaMatch = src.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (rgbaMatch) {
    const explicitAlpha = rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : undefined;
    const effectiveAlpha = explicitAlpha !== undefined && Number.isFinite(explicitAlpha)
      ? Math.min(1, Math.max(0, explicitAlpha))
      : opacity;
    return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${effectiveAlpha})`;
  }
  return src;
}

class HarmonicPatternPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: HarmonicPattern;

  constructor(drawing: HarmonicPattern) {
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

    const allPts = this._drawing.resolvePixelAnchors(viewport);
    const placedCount = getGlobalDrawingPlacedCount();
    const visibleLen =
      placedCount !== null
        ? Math.min(allPts.length, Math.max(2, placedCount + 1))
        : allPts.length;
    const pts = allPts.slice(0, visibleLen);
    if (pts.length < 2) return;

    const { config, patternOptions, anchors, style } = this._drawing;
    const lineColor = style.lineColor || config.defaultColor;
    const fillAlpha = typeof patternOptions.fillOpacity === 'number'
      ? Math.max(0, Math.min(1, patternOptions.fillOpacity))
      : 0.16;
    const isDefaultStubFill = !style.fillColor || style.fillColor === 'rgba(41, 98, 255, 0.1)';
    const fillColor = resolveColorWithOpacity(
      isDefaultStubFill ? lineColor : style.fillColor,
      lineColor,
      fillAlpha
    );

    const fontWeight = patternOptions.bold === false ? '500' : '700';
    const fontStyle = patternOptions.italic ? 'italic ' : '';
    const fontSize = Math.max(9, Math.min(20, patternOptions.fontSize ?? 11));
    const badgeFont = `${fontStyle}${fontWeight} ${fontSize}px 'Rubik', sans-serif`;
    const badgeTextColor = patternOptions.labelColor || '#ffffff';
    const badgeBg = getPatternLabelBackground(badgeTextColor, lineColor);

    ctx.save();

    if (this._drawing.type === 'triangle-pattern') {
      const tri = computeTrianglePatternGeometry(pts, viewport.width || 1200);

      // 1. Shaded triangle/quad interior
      if (config.hasBackground && patternOptions.filled && tri.polygon.length >= 3) {
        ctx.fillStyle = fillColor;
        ctx.beginPath();
        tri.polygon.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x * pixelRatio, p.y * pixelRatio);
          else ctx.lineTo(p.x * pixelRatio, p.y * pixelRatio);
        });
        ctx.closePath();
        ctx.fill();
      }

      // 2. Dotted AC / BD converging boundaries & base closure (matches TradingView Triangle Pattern)
      ctx.save();
      ctx.strokeStyle = resolveColorWithOpacity(lineColor, lineColor, 0.85);
      ctx.lineWidth = Math.max(1, (style.lineWidth || 2) * 0.85) * pixelRatio;
      for (const [start, end] of tri.lines) {
        drawDashedLine(ctx, start, end, [2, 4], pixelRatio);
      }
      ctx.restore();

      // 3. Solid internal A -> B -> C -> D swing contour lines
      applyStyle(ctx, { ...style, lineColor }, pixelRatio);
      for (let i = 0; i < tri.contour.length - 1; i++) {
        drawLine(ctx, tri.contour[i], tri.contour[i + 1], pixelRatio);
      }
    } else {
      // 1. Shaded pattern wing polygons (when enabled for XABCD / Cypher)
      if (config.hasBackground && patternOptions.filled && config.polygons.length > 0) {
        ctx.fillStyle = fillColor;
        for (const polyIdx of config.polygons) {
          if (polyIdx.every((i) => i < pts.length)) {
            ctx.beginPath();
            polyIdx.forEach((anchorIdx, idxPos) => {
              const p = pts[anchorIdx];
              if (idxPos === 0) ctx.moveTo(p.x * pixelRatio, p.y * pixelRatio);
              else ctx.lineTo(p.x * pixelRatio, p.y * pixelRatio);
            });
            ctx.closePath();
            ctx.fill();
          }
        }
      }

      // 2. Dotted Fibonacci leg / diagonal connector lines
      ctx.save();
      ctx.strokeStyle = resolveColorWithOpacity(lineColor, lineColor, 0.8);
      ctx.lineWidth = Math.max(1, (style.lineWidth || 1) * 0.85) * pixelRatio;
      for (const [a, b] of config.extraLines) {
        if (a < pts.length && b < pts.length) {
          const start = pts[a];
          const end = pts[b];
          if (Math.hypot(end.x - start.x, end.y - start.y) > 2) {
            drawDashedLine(ctx, start, end, [2, 4], pixelRatio);
          }
        }
      }
      ctx.restore();

      // 3. Live harmonic ratio pills along connector lines
      if (patternOptions.showRatios) {
        const useBadgePill = config.hasBackground;
        for (const leg of config.ratioLegs) {
          const maxIdx = Math.max(leg.lineFrom, leg.lineTo, leg.numFrom, leg.numTo, leg.refFrom, leg.refTo);
          if (maxIdx < pts.length && maxIdx < anchors.length) {
            const start = pts[leg.lineFrom];
            const end = pts[leg.lineTo];
            if (Math.hypot(end.x - start.x, end.y - start.y) < 26) continue;
            const refSpan = Math.abs(anchors[leg.refTo].price - anchors[leg.refFrom].price);
            if (refSpan <= 1e-12) continue;
            const ratio = Math.abs(anchors[leg.numTo].price - anchors[leg.numFrom].price) / refSpan;
            drawLabel(
              ctx,
              ratio.toFixed(3),
              { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
              {
                font: `${fontStyle}${fontWeight} ${Math.max(9, fontSize - (useBadgePill ? 0 : 1))}px 'Rubik', sans-serif`,
                textColor: useBadgePill ? badgeTextColor : '#d1d4dc',
                backgroundColor: useBadgePill ? badgeBg : 'rgba(19, 23, 34, 0.82)',
                padding: 3,
                borderRadius: useBadgePill ? 4 : 3,
                textAlign: 'center',
              },
              pixelRatio
            );
          }
        }
      }

      // 4. Main solid leg path connecting vertices in sequence
      applyStyle(ctx, { ...style, lineColor }, pixelRatio);
      for (let i = 0; i < pts.length - 1; i++) {
        drawLine(ctx, pts[i], pts[i + 1], pixelRatio);
      }
    }

    // 5. Vertex badge labels
    if (patternOptions.showLabels) {
      for (let i = 0; i < pts.length; i++) {
        const lbl = config.labels[i];
        if (!lbl) continue;
        const prevY = i > 0 ? pts[i - 1].y : pts[i].y + 10;
        const nextY = i < pts.length - 1 ? pts[i + 1].y : pts[i].y + 10;
        const isPeak = pts[i].y <= prevY && pts[i].y <= nextY;
        drawLabel(
          ctx,
          lbl,
          { x: pts[i].x, y: pts[i].y + (isPeak ? -15 : 15) },
          {
            font: badgeFont,
            textColor: badgeTextColor,
            backgroundColor: badgeBg,
            padding: 3,
            borderRadius: 4,
            textAlign: 'center',
          },
          pixelRatio
        );
      }
    }

    ctx.restore();

    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
    }
  }
}
