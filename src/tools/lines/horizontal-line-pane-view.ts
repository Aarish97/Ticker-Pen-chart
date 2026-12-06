import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { HorizontalLine } from './horizontal-line';
import type { Point } from '../../core/types';
import { applyStyle, drawLine, drawControlPoints, drawLabel, drawCrispPillLabel, resolveLabelBadgeStyle, formatPrice } from '../../rendering/canvas-utils';

export class HorizontalLinePaneView implements IPrimitivePaneView {
  private _renderer: HorizontalLinePaneRenderer;

  constructor(drawing: HorizontalLine) {
    this._renderer = new HorizontalLinePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class HorizontalLinePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: HorizontalLine;

  constructor(drawing: HorizontalLine) {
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
    const y = viewport.priceScale.priceToCoordinate(anchor.price);
    if (y === null) return;

    applyStyle(ctx, this._drawing.style, pixelRatio);

    // Draw horizontal line
    const start: Point = { x: 0, y };
    const end: Point = { x: viewport.width, y };
    drawLine(ctx, start, end, pixelRatio);

    // Draw custom text label directly on the line when enabled
    const options = this._drawing.horizontalLineOptions;
    const customLabel = options.showLabel !== false ? (options.labelText || '').trim() : '';
    if (customLabel) {
      const align = options.labelAlign ?? 'center';
      const vAlign = options.labelVAlign ?? 'top';
      const badgeStyle = resolveLabelBadgeStyle(options, this._drawing.style.lineColor || '#2962FF', 'rgba(19, 23, 34, 0.88)', true);
      const pillH = (badgeStyle.fontSize ?? 11) + 6;
      const rightEdge = options.showPrice && vAlign === 'middle' ? Math.max(24, viewport.width - 78) : Math.max(14, viewport.width - 14);
      const labelX = align === 'left' ? 14 : align === 'right' ? rightEdge : viewport.width / 2;
      const offsetY = Math.max(16, Math.round(pillH / 2 + 8));
      const labelY = vAlign === 'bottom' ? y + offsetY : vAlign === 'middle' ? y : y - offsetY;
      drawCrispPillLabel(
        ctx,
        customLabel,
        { x: labelX, y: labelY },
        { ...badgeStyle, align },
        pixelRatio
      );
    }

    // Draw price label if requested directly on pane view
    if (options.showPrice) {
      const priceText = formatPrice(anchor.price);
      drawLabel(
        ctx,
        priceText,
        { x: viewport.width - 10, y },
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
