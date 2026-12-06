import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import { type CycleTool, getTimeCyclesBaselineY } from './cycle-tool';
import { applyStyle, drawControlPoints, drawDashedLine, drawCrispPillLabel, resolveLabelBadgeStyle } from '../../rendering/canvas-utils';
import { resolveColorWithOpacity } from '../patterns/harmonic-pattern-pane-view';

export class CycleToolPaneView implements IPrimitivePaneView {
  private _renderer: CycleToolPaneRenderer;

  constructor(drawing: CycleTool) {
    this._renderer = new CycleToolPaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class CycleToolPaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: CycleTool;

  constructor(drawing: CycleTool) {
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

    const p0 = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);
    const p1 = this._drawing.anchorToPixel(this._drawing.anchors[1], viewport);
    if (!p0 || !p1) return;

    const lineColor = this._drawing.style.lineColor || '#2962FF';
    const width = viewport.width || 1200;
    const height = viewport.height || 600;
    const rawDx = p1.x - p0.x;
    const stepX = Math.abs(rawDx);

    ctx.save();
    applyStyle(ctx, { ...this._drawing.style, lineColor }, pixelRatio);

    if (this._drawing.type === 'cyclic-lines') {
      // TradingView Cyclic Lines (43000518161): start at leftmost anchor and repeat equidistantly
      // indefinitely into the future (+x) with uniform line style (solid/dashed/dotted, color, width).
      const safeStep = stepX >= 2 ? stepX : 0;
      const showLbl = this._drawing.cycleOptions.showLabels === true;
      if (safeStep > 0) {
        const startX = Math.min(p0.x, p1.x);
        const kMax = Math.min(1000, Math.ceil((width - startX) / safeStep) + 1);
        for (let k = 0; k <= kMax; k++) {
          const x = startX + k * safeStep;
          if (x < -10 || x > width + 10) continue;
          ctx.beginPath();
          ctx.moveTo(x * pixelRatio, 0);
          ctx.lineTo(x * pixelRatio, height * pixelRatio);
          ctx.stroke();
          if (showLbl && k <= 25) {
            const badgeStyle = resolveLabelBadgeStyle(this._drawing.options, lineColor, 'rgba(19, 23, 34, 0.85)', false);
            drawCrispPillLabel(
              ctx,
              `C${k + 1}`,
              { x, y: 20 },
              { ...badgeStyle, fontSize: this._drawing.options.labelFontSize ?? 10 },
              pixelRatio
            );
          }
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(p0.x * pixelRatio, 0);
        ctx.lineTo(p0.x * pixelRatio, height * pixelRatio);
        ctx.stroke();
      }
    } else if (this._drawing.type === 'time-cycles') {
      const safeStep = Math.max(8, stepX);
      const radius = safeStep / 2;
      const archCenterY = getTimeCyclesBaselineY(p0.y, radius, height);
      const kMin = Math.max(-100, Math.floor((0 - p0.x) / safeStep) - 1);
      const kMax = Math.min(100, Math.ceil((width - p0.x) / safeStep) + 1);
      const showLbl = this._drawing.cycleOptions.showLabels !== false;

      for (let k = kMin; k <= kMax; k++) {
        const cx = p0.x + (k + 0.5) * safeStep;
        if (cx + radius < -10 || cx - radius > width + 10) continue;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx * pixelRatio, archCenterY * pixelRatio, radius * pixelRatio, Math.PI, 0, false);
        if (this._drawing.cycleOptions.filled) {
          const baseAlpha = this._drawing.cycleOptions.fillOpacity ?? 0.12;
          const fillBase = this._drawing.style.fillColor && this._drawing.style.fillColor !== 'transparent'
            ? this._drawing.style.fillColor
            : lineColor;
          ctx.fillStyle = resolveColorWithOpacity(fillBase, lineColor, k % 2 === 0 ? baseAlpha : baseAlpha * 0.45);
          ctx.fill();
        }
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = (this._drawing.style.lineWidth || 1.5) * pixelRatio;
        ctx.stroke();
        ctx.restore();

        if (showLbl && k >= 0 && k < 20) {
          const badgeStyle = resolveLabelBadgeStyle(this._drawing.options, lineColor, 'rgba(19, 23, 34, 0.85)', false);
          drawCrispPillLabel(
            ctx,
            `${k + 1}`,
            { x: cx, y: Math.max(16, archCenterY - radius - 10) },
            { ...badgeStyle, fontSize: this._drawing.options.labelFontSize ?? 10 },
            pixelRatio
          );
        }
      }

      ctx.save();
      ctx.strokeStyle = lineColor;
      ctx.globalAlpha = 0.45;
      drawDashedLine(ctx, { x: 0, y: archCenterY }, { x: width, y: archCenterY }, [4, 4], pixelRatio);
      ctx.restore();
    } else {
      // Sine Line passing mathematically through p0 and p1
      const halfPeriod = rawDx >= 0 ? Math.max(4, rawDx) : Math.min(-4, rawDx);
      const midY = (p0.y + p1.y) / 2;
      const ampY = (p0.y - p1.y) / 2;

      if (this._drawing.cycleOptions.showCenterLine !== false) {
        ctx.save();
        ctx.strokeStyle = lineColor;
        ctx.globalAlpha = 0.35;
        drawDashedLine(ctx, { x: 0, y: midY }, { x: width, y: midY }, [4, 4], pixelRatio);
        ctx.restore();
      }

      ctx.beginPath();
      const stepPx = 2;
      for (let x = 0; x <= width; x += stepPx) {
        const y = midY + ampY * Math.cos((Math.PI * (x - p0.x)) / halfPeriod);
        if (x === 0) ctx.moveTo(x * pixelRatio, y * pixelRatio);
        else ctx.lineTo(x * pixelRatio, y * pixelRatio);
      }
      ctx.stroke();

      const customLbl = this._drawing.options.showLabel !== false ? (this._drawing.options.labelText || '').trim() : '';
      let periodText = '';
      if (this._drawing.cycleOptions.showLabels === true) {
        const idx0 = Number((this._drawing.anchors[0] as any)?.dataIndex ?? 0);
        const idx1 = Number((this._drawing.anchors[1] as any)?.dataIndex ?? 0);
        const halfBars = Math.round(Math.abs(idx1 - idx0));
        periodText = halfBars > 0 ? `T=${halfBars * 2} bars` : 'Sine';
      }
      const sineCombined = [customLbl, periodText].filter(Boolean).join(' · ');
      if (sineCombined) {
        const badgeStyle = resolveLabelBadgeStyle(this._drawing.options, lineColor, 'rgba(19, 23, 34, 0.85)', Boolean(customLbl));
        const fontSz = this._drawing.options.labelFontSize ?? (customLbl ? 11 : 10);
        const offsetDist = Math.max(14, Math.round((fontSz + 6) / 2 + 8));
        const hAlign = this._drawing.options.labelAlign ?? 'center';
        const vAlign = this._drawing.options.labelVAlign ?? 'top';
        const minX = Math.min(p0.x, p1.x);
        const maxX = Math.max(p0.x, p1.x);
        const padX = Math.min(Math.max(0, (maxX - minX) * 0.12), 12);
        const labelX = hAlign === 'left' ? minX + padX : hAlign === 'right' ? maxX - padX : (minX + maxX) / 2;
        const labelY = vAlign === 'bottom' ? midY + offsetDist : vAlign === 'middle' ? midY : midY - offsetDist;
        drawCrispPillLabel(
          ctx,
          sineCombined,
          { x: labelX, y: labelY },
          { ...badgeStyle, fontSize: fontSz, align: hAlign },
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
