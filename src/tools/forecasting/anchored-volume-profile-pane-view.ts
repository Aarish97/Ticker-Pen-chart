import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { AnchoredVolumeProfile } from './anchored-volume-profile';
import { renderVolumeProfileHistogram } from './fixed-range-volume-profile-pane-view';
import { isPeriodVisible } from './anchored-vwap-pane-view';
import { drawControlPoints, drawDashedLine } from '../../rendering/canvas-utils';

export class AnchoredVolumeProfilePaneView implements IPrimitivePaneView {
  private _renderer: AnchoredVolumeProfilePaneRenderer;

  constructor(drawing: AnchoredVolumeProfile) {
    this._renderer = new AnchoredVolumeProfilePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class AnchoredVolumeProfilePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: AnchoredVolumeProfile;

  constructor(drawing: AnchoredVolumeProfile) {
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
    if (!isPeriodVisible(opts.visibility)) return;

    const p0 = this._drawing.anchorToPixel(this._drawing.anchors[0], viewport);
    if (!p0) return;

    const lineColor = this._drawing.style.lineColor || '#26a69a';
    const { boxRightX, histRightX, maxBarW } = this._drawing.getLayoutBounds(p0.x, viewport);
    const state = this._drawing.state;
    const isHighlighted = state === 'selected' || state === 'editing' || state === 'hovered';
    const profile = this._drawing.computeProfile();

    ctx.save();

    if (profile) {
      renderVolumeProfileHistogram(ctx, viewport, profile, {
        leftX: p0.x,
        rightX: boxRightX,
        histogramRightX: histRightX,
        maxHistogramWidth: maxBarW,
        pixelRatio,
        placement: opts.placement ?? 'right',
        volumeMode: opts.volumeMode ?? 'up-down',
        widthPercent: opts.widthPercent ?? 45,
        showVolumeProfile: opts.showVolumeProfile ?? true,
        showValues: opts.showValues ?? false,
        valuesColor: opts.valuesColor ?? '#787b86',
        upVolumeColor: opts.upVolumeColor ?? 'rgba(8, 153, 129, 0.5)',
        downVolumeColor: opts.downVolumeColor ?? 'rgba(218, 52, 102, 0.5)',
        vaUpColor: opts.vaUpColor ?? 'rgba(26, 178, 172, 0.86)',
        vaDownColor: opts.vaDownColor ?? 'rgba(218, 52, 102, 0.86)',
        showLabels: opts.showLabels === true || isHighlighted,
        showVah: opts.showVah ?? opts.showVahVal ?? false,
        vahColor: opts.vahColor ?? '#787b86',
        vahStyle: opts.vahStyle ?? 'solid',
        vahOpacity: opts.vahOpacity ?? 1,
        showVal: opts.showVal ?? opts.showVahVal ?? false,
        valColor: opts.valColor ?? '#787b86',
        valStyle: opts.valStyle ?? 'solid',
        valOpacity: opts.valOpacity ?? 1,
        showPoc: opts.showPoc !== false,
        showVahVal: opts.showVahVal === true,
        showDevelopingPoc: opts.showDevelopingPoc === true,
        developingPocColor: opts.developingPocColor ?? '#787b86',
        developingPocStyle: opts.developingPocStyle ?? 'solid',
        developingPocOpacity: opts.developingPocOpacity ?? 1,
        showDevelopingVa: opts.showDevelopingVa === true,
        developingVaColor: opts.developingVaColor ?? '#089981',
        developingVaStyle: opts.developingVaStyle ?? 'solid',
        developingVaOpacity: opts.developingVaOpacity ?? 1,
        histogramBoxColor: opts.histogramBoxColor,
        extendPocRight: opts.extendPocRight !== false,
        extendVaRight: opts.extendVaRight === true,
        pocFullWidth: true,
        pocColor: opts.pocColor ?? '#e0e3eb',
        pocStyle: opts.pocStyle ?? 'solid',
        pocOpacity: opts.pocOpacity ?? 1,
        barToPixelX: this._drawing.chartContext?.barToPixelX,
        anchorLineColor: lineColor,
        anchorOnly: true,
        isHighlighted,
      });
    } else {
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.5 * pixelRatio;
      drawDashedLine(ctx, p0, { x: histRightX, y: p0.y }, [4, 4], pixelRatio);
    }

    ctx.restore();

    if (isHighlighted) {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, -1, pixelRatio, lineColor, this._drawing.id);
    }
  }
}
