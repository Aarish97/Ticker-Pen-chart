import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Projection } from './projection';
import { applyStyle, drawLine, drawControlPoints, drawCrispPillLabel, resolveLabelBadgeStyle, formatPrice } from '../../rendering/canvas-utils';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

export class ProjectionPaneView implements IPrimitivePaneView {
  private _renderer: ProjectionPaneRenderer;

  constructor(drawing: Projection) {
    this._renderer = new ProjectionPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class ProjectionPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Projection;

  constructor(drawing: Projection) {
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
    if (!viewport) return;
    if (!this._drawing.options.visible) return;
    if (!this._drawing.isValid()) return;

    const style = this._drawing.style;
    const lineColor = style.lineColor || '#2962FF';
    const state = this._drawing.state;
    const isActiveState = state === 'selected' || state === 'editing' || state === 'hovered';

    // Progressive 2-point preview while placing P1 (before P2 is placed)
    const wedge = this._drawing.getWedgeMetrics(viewport);
    if (!wedge) {
      const radiusLine = this._drawing.getRadiusLine(viewport);
      if (!radiusLine) return;
      ctx.save();
      if (lineColor !== 'transparent') {
        applyStyle(ctx, { ...style, lineColor }, pixelRatio);
        drawLine(ctx, radiusLine.p0, radiusLine.p1, pixelRatio);
      }
      ctx.restore();
      if (isActiveState) {
        const controlPoints = this._drawing.getControlPoints(viewport);
        drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
      }
      return;
    }

    const { p0, p1, radius, angle1, deltaAngle, arcEnd } = wedge;
    const options = this._drawing.projectionOptions;
    const info = this._drawing.getProjectionInfo();
    const rawFill = style.fillColor;
    const isTransparentFill =
      options.filled === false ||
      rawFill === 'transparent' ||
      (typeof rawFill === 'string' && /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0+)?\s*\)$/i.test(rawFill.trim()));

    const anticlockwise = deltaAngle < 0;
    const hasSweep = Math.abs(deltaAngle) > 0.005;
    const fillAlpha = typeof options.fillOpacity === 'number'
      ? Math.max(0, Math.min(1, options.fillOpacity))
      : 0.2;

    ctx.save();

    // 1. Shaded circular sector (wedge) Background per TradingView Sector Spec (43000516995)
    if (!isTransparentFill && radius > 1 && hasSweep) {
      const isStubFill = !rawFill || rawFill === 'rgba(41, 98, 255, 0.1)';
      ctx.fillStyle = resolveColorWithOpacity(isStubFill ? lineColor : rawFill, lineColor, fillAlpha);
      ctx.beginPath();
      ctx.moveTo(p0.x * pixelRatio, p0.y * pixelRatio);
      ctx.arc(
        p0.x * pixelRatio,
        p0.y * pixelRatio,
        radius * pixelRatio,
        angle1,
        angle1 + deltaAngle,
        anticlockwise
      );
      ctx.closePath();
      ctx.fill();
    }

    // 2. Crisp Sector Border (outer arc + both bounding radii meeting at P0)
    if (lineColor !== 'transparent') {
      applyStyle(ctx, { ...style, lineColor }, pixelRatio);

      if (radius > 1 && hasSweep) {
        ctx.beginPath();
        ctx.arc(
          p0.x * pixelRatio,
          p0.y * pixelRatio,
          radius * pixelRatio,
          angle1,
          angle1 + deltaAngle,
          anticlockwise
        );
        ctx.stroke();
      }

      drawLine(ctx, p0, p1, pixelRatio);
      drawLine(ctx, p0, arcEnd, pixelRatio);
      ctx.setLineDash([]);
    }

    // 3. Optional values & text label anchored at arcEnd
    const labelParts: string[] = [];
    const customLabel = (options.labelText || '').trim();
    if (customLabel && options.showLabel !== false) {
      labelParts.push(customLabel);
    }
    if (options.showLabels) {
      labelParts.push(`${(Math.abs(deltaAngle) * 180 / Math.PI).toFixed(1)}°`);
    }
    if (options.showPrices) {
      labelParts.push(formatPrice(info.targetPrice));
    }
    if (options.showPercentage) {
      const sign = info.movePercent >= 0 ? '+' : '';
      labelParts.push(`(${sign}${info.movePercent.toFixed(2)}%)`);
    }

    if (labelParts.length > 0 && radius > 12 && hasSweep) {
      const labelText = labelParts.join(' · ');

      if (labelText) {
        const badgeStyle = resolveLabelBadgeStyle(options, lineColor, 'rgba(30, 34, 45, 0.92)', true);
        if (options.labelTextColor === undefined) {
          badgeStyle.textColor = '#d1d4dc';
        }
        const fontSz = badgeStyle.fontSize ?? 11;
        ctx.font = `${badgeStyle.fontStyle === 'italic' ? 'italic ' : ''}${badgeStyle.fontWeight} ${fontSz * pixelRatio}px 'Rubik', sans-serif`;
        const textWidth = ctx.measureText(labelText).width / pixelRatio;
        const boxW = textWidth + (badgeStyle.showBox ? 14 : 4);
        const placeLeft = arcEnd.x + 12 + boxW > viewport.width - 6;
        const labelX = placeLeft ? Math.max(6, arcEnd.x - 12) : arcEnd.x + 12;
        const labelY = Math.max(14, Math.min(viewport.height - 14, arcEnd.y));
        drawCrispPillLabel(
          ctx,
          labelText,
          { x: labelX, y: labelY },
          {
            ...badgeStyle,
            padX: 7,
            padY: 4,
            align: placeLeft ? 'right' : 'left',
          },
          pixelRatio
        );
      }
    }

    ctx.restore();

    if (isActiveState) {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio, lineColor, this._drawing.id);
    }
  }
}
