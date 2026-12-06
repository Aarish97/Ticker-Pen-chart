import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import { type HeadAndShoulders, computeHeadAndShouldersGeometry } from './head-and-shoulders';
import { resolveColorWithOpacity, getPatternLabelBackground } from './harmonic-pattern-pane-view';
import {
  applyStyle,
  drawControlPoints,
  drawDashedLine,
  drawLabel,
  drawLine,
  getGlobalDrawingPlacedCount,
} from '../../rendering/canvas-utils';

export class HeadAndShouldersPaneView implements IPrimitivePaneView {
  private _renderer: HeadAndShouldersPaneRenderer;

  constructor(drawing: HeadAndShoulders) {
    this._renderer = new HeadAndShouldersPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class HeadAndShouldersPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: HeadAndShoulders;

  constructor(drawing: HeadAndShoulders) {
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

    const { style, hsOptions } = this._drawing;
    const lineColor = style.lineColor || '#2962FF';
    const fillAlpha = typeof hsOptions.fillOpacity === 'number'
      ? Math.max(0, Math.min(1, hsOptions.fillOpacity))
      : 0.16;
    const isDefaultStubFill = !style.fillColor || style.fillColor === 'rgba(41, 98, 255, 0.1)';
    const fillColor = resolveColorWithOpacity(
      isDefaultStubFill ? lineColor : style.fillColor,
      lineColor,
      fillAlpha
    );

    const geom = computeHeadAndShouldersGeometry(pts, viewport);

    ctx.save();

    // 1. Fill head + whichever shoulders crossed the neckline (clipped strictly along neckline)
    if (hsOptions.filled && geom) {
      ctx.fillStyle = fillColor;
      for (const poly of geom.shadedPolygons) {
        ctx.beginPath();
        ctx.moveTo(poly[0].x * pixelRatio, poly[0].y * pixelRatio);
        ctx.lineTo(poly[1].x * pixelRatio, poly[1].y * pixelRatio);
        ctx.lineTo(poly[2].x * pixelRatio, poly[2].y * pixelRatio);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. Single continuous dotted neckline passing through P2 & P4, ending at shoulder crossings or traveling to viewport edge
    if (geom) {
      ctx.save();
      ctx.strokeStyle = resolveColorWithOpacity(lineColor, lineColor, 0.85);
      ctx.lineWidth = Math.max(1, (style.lineWidth || 2) * 0.75) * pixelRatio;
      drawDashedLine(ctx, geom.necklineStart, geom.necklineEnd, [2, 4], pixelRatio);
      ctx.restore();
    }

    // 3. Pattern contour path (solid border)
    applyStyle(ctx, { ...style, lineColor }, pixelRatio);
    for (let i = 0; i < pts.length - 1; i++) {
      drawLine(ctx, pts[i], pts[i + 1], pixelRatio);
    }

    // 4. Peak badges (Left Shoulder, Head, Right Shoulder)
    if (hsOptions.showLabels) {
      const fontWeight = hsOptions.bold === false ? '500' : '600';
      const fontStyle = hsOptions.italic ? 'italic ' : '';
      const fontSize = Math.max(9, Math.min(20, hsOptions.fontSize ?? 11));
      const fontStr = `${fontStyle}${fontWeight} ${fontSize}px 'Rubik', sans-serif`;
      const badgeTextColor = hsOptions.labelColor || '#ffffff';
      const badgeBg = getPatternLabelBackground(badgeTextColor, lineColor);
      const peakLabels: Array<[number, string]> = [
        [1, 'Left Shoulder'],
        [3, 'Head'],
        [5, 'Right Shoulder'],
      ];
      for (const [idx, label] of peakLabels) {
        if (idx >= pts.length) continue;
        const peak = pts[idx];
        const prevY = pts[idx - 1].y;
        const isTop = peak.y <= prevY;
        drawLabel(
          ctx,
          label,
          { x: peak.x, y: peak.y + (isTop ? -16 : 16) },
          {
            font: fontStr,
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
