import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { VerticalLine } from './vertical-line';
import type { Point } from '../../core/types';
import { applyStyle, drawLine, drawControlPoints, drawLabel, drawCrispPillLabel, resolveLabelBadgeStyle } from '../../rendering/canvas-utils';

export class VerticalLinePaneView implements IPrimitivePaneView {
  private _renderer: VerticalLinePaneRenderer;

  constructor(drawing: VerticalLine) {
    this._renderer = new VerticalLinePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class VerticalLinePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: VerticalLine;

  constructor(drawing: VerticalLine) {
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

    const anchor = this._drawing.anchors[0];
    const anchorPoint = this._drawing.anchorToPixel(anchor, viewport);
    const x = anchorPoint?.x ?? null;
    if (x === null) return;

    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Draw vertical line
    const start: Point = { x, y: 0 };
    const end: Point = { x, y: viewport.height };
    drawLine(ctx, start, end, pixelRatio);

    // Draw custom text label directly on vertical line when enabled
    const options = this._drawing.verticalLineOptions;
    const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
    if (customLabel) {
      const badgeStyle = resolveLabelBadgeStyle(options, this._drawing.style.lineColor || '#2962FF', 'rgba(19, 23, 34, 0.88)', true);
      const hAlign = options.labelAlign ?? 'center';
      const vAlign = options.labelVAlign ?? 'top';
      const pillH = (badgeStyle.fontSize ?? 11) + 6;
      const topY = Math.max(20, Math.round(pillH / 2 + 12));
      const bottomY = Math.max(topY + 8, viewport.height - (options.showTime ? Math.round(pillH / 2 + 28) : Math.round(pillH / 2 + 14)));
      const labelY = vAlign === 'bottom' ? bottomY : vAlign === 'middle' ? viewport.height / 2 : topY;
      const labelX = hAlign === 'left' ? Math.max(8, x - 10) : hAlign === 'right' ? Math.min(viewport.width - 8, x + 10) : x;
      const textBoxAlign: 'left' | 'center' | 'right' =
        hAlign === 'left' ? 'right' : hAlign === 'right' ? 'left' : 'center';
      drawCrispPillLabel(
        ctx,
        customLabel,
        { x: labelX, y: labelY },
        { ...badgeStyle, align: textBoxAlign },
        pixelRatio
      );
    }

    // Draw time label
    if (options.showTime) {
      const timeText = formatTimeValue(anchor.time);
      drawLabel(
        ctx,
        timeText,
        { x, y: viewport.height - 10 },
        {
          font: this._drawing.style.labelFont || "12px 'Rubik', sans-serif",
          textColor: '#ffffff',
          backgroundColor: this._drawing.style.lineColor + 'CC',
          padding: 4,
          borderRadius: 3,
        },
        pixelRatio
      );
    }

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }
}

function formatTimeValue(value: unknown): string {
  if (typeof value !== 'number') return String(value);
  const timestamp = Math.abs(value) > 1e11 ? value : value * 1000;
  return new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
