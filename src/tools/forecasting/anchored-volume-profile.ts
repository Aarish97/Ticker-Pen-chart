import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, IDrawing, ControlPoint } from '../../core/types';
import { type Geometry, type RectangleGeometry, distanceToLineSegment } from '../../core/geometry';
import type { ChartOverlayContext } from './chart-context-types';
import {
  computeVolumeProfileForSlice,
  testVolumeProfileElementsHit,
  type VolumeProfileCommonOptions,
  type VolumeProfileResult,
} from './fixed-range-volume-profile';
import { AnchoredVolumeProfilePaneView } from './anchored-volume-profile-pane-view';

export type AnchoredVolumeProfileOptions = VolumeProfileCommonOptions;

/**
 * Anchored Volume Profile - TradingView-accurate single-anchor profile.
 *
 * - Shaded candle range box spans `[anchorX .. lastCandleX]` from `minLow` to `maxHigh`.
 * - Volume histogram defaults to right-edge placement (`viewport.width` growing leftward).
 * - Horizontal POC line extends across the full pane width.
 */
export class AnchoredVolumeProfile extends Drawing {
  readonly type = 'anchored-volume-profile';

  protected static readonly REQUIRED_ANCHORS = 1;
  protected static readonly HIT_THRESHOLD = 8;

  private _profileOptions: AnchoredVolumeProfileOptions;
  private _chartContext: ChartOverlayContext | null = null;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<AnchoredVolumeProfileOptions> = {}
  ) {
    const {
      rowsLayout,
      rowCount,
      tickSize,
      valueAreaPercent,
      volumeMode,
      placement,
      widthPercent,
      showVolumeProfile,
      showValues,
      valuesColor,
      upVolumeColor,
      downVolumeColor,
      vaUpColor,
      vaDownColor,
      showLabels,
      showVah,
      vahColor,
      vahStyle,
      vahOpacity,
      showVal,
      valColor,
      valStyle,
      valOpacity,
      showPoc,
      pocColor,
      pocStyle,
      pocOpacity,
      showVahVal,
      showDevelopingPoc,
      developingPocColor,
      developingPocStyle,
      developingPocOpacity,
      showDevelopingVa,
      developingVaColor,
      developingVaStyle,
      developingVaOpacity,
      histogramBoxColor,
      extendRight,
      extendPocRight,
      extendVaRight,
      visibility,
      ...baseOptions
    } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#26a69a' }, baseOptions);
    this._profileOptions = {
      ...this._options,
      rowsLayout: rowsLayout ?? 'number-of-rows',
      rowCount: rowCount ?? 24,
      tickSize,
      valueAreaPercent: valueAreaPercent ?? 70,
      volumeMode: volumeMode ?? 'up-down',
      placement: placement ?? 'right',
      widthPercent: widthPercent ?? 45,
      showVolumeProfile: showVolumeProfile ?? true,
      showValues: showValues ?? false,
      valuesColor: valuesColor ?? '#787b86',
      upVolumeColor: upVolumeColor ?? 'rgba(8, 153, 129, 0.5)',
      downVolumeColor: downVolumeColor ?? 'rgba(218, 52, 102, 0.5)',
      vaUpColor: vaUpColor ?? 'rgba(26, 178, 172, 0.86)',
      vaDownColor: vaDownColor ?? 'rgba(218, 52, 102, 0.86)',
      showLabels: showLabels ?? false,
      showVah: showVah ?? showVahVal ?? false,
      vahColor: vahColor ?? '#787b86',
      vahStyle: vahStyle ?? 'solid',
      vahOpacity: vahOpacity ?? 1,
      showVal: showVal ?? showVahVal ?? false,
      valColor: valColor ?? '#787b86',
      valStyle: valStyle ?? 'solid',
      valOpacity: valOpacity ?? 1,
      showPoc: showPoc ?? true,
      pocColor: pocColor ?? '#e0e3eb',
      pocStyle: pocStyle ?? 'solid',
      pocOpacity: pocOpacity ?? 1,
      showVahVal: showVahVal ?? false,
      showDevelopingPoc: showDevelopingPoc ?? false,
      developingPocColor: developingPocColor ?? '#787b86',
      developingPocStyle: developingPocStyle ?? 'solid',
      developingPocOpacity: developingPocOpacity ?? 1,
      showDevelopingVa: showDevelopingVa ?? false,
      developingVaColor: developingVaColor ?? '#089981',
      developingVaStyle: developingVaStyle ?? 'solid',
      developingVaOpacity: developingVaOpacity ?? 1,
      histogramBoxColor: histogramBoxColor ?? 'rgba(26, 178, 172, 0.065)',
      extendRight: extendRight ?? true,
      extendPocRight: extendPocRight ?? true,
      extendVaRight: extendVaRight ?? false,
      visibility: visibility ?? {
        seconds: true,
        minutes: true,
        hours: true,
        days: true,
        weeks: true,
        months: true,
      },
    };
  }

  get profileOptions(): AnchoredVolumeProfileOptions {
    return this._profileOptions;
  }

  get chartContext(): ChartOverlayContext | null {
    return this._chartContext;
  }

  setChartContext(ctx: ChartOverlayContext): void {
    this._chartContext = ctx;
  }

  isValid(): boolean {
    return this._anchors.length >= AnchoredVolumeProfile.REQUIRED_ANCHORS;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new AnchoredVolumeProfilePaneView(this)];
  }

  computeProfile(): VolumeProfileResult | null {
    const ctx = this._chartContext;
    const data = ctx?.dataList;
    if (!Array.isArray(data) || data.length === 0) return null;
    if (!ctx?.anchorIndices || ctx.anchorIndices.length < 1) return null;

    const rawStart = Math.round(ctx.anchorIndices[0]);
    if (!Number.isFinite(rawStart)) return null;

    const clampedStart = Math.max(0, Math.min(data.length - 1, rawStart));
    return computeVolumeProfileForSlice(data, clampedStart, data.length - 1, {
      rowsLayout: this._profileOptions.rowsLayout,
      rowCount: this._profileOptions.rowCount ?? 24,
      tickSize: this._profileOptions.tickSize,
      valueAreaPercent: this._profileOptions.valueAreaPercent ?? 70,
      includeDeveloping:
        this._profileOptions.showDevelopingPoc === true ||
        this._profileOptions.showDevelopingVa === true,
    });
  }

  getLayoutBounds(p0X: number, viewport: Viewport): {
    boxRightX: number;
    histRightX: number;
    maxBarW: number;
  } {
    const ctx = this._chartContext;
    const dataLen = ctx?.dataList?.length ?? 0;
    let boxRightX = Math.max(p0X + 24, viewport.width * 0.65);
    if (dataLen > 0 && ctx?.barToPixelX) {
      const endX = ctx.barToPixelX(dataLen - 1);
      if (endX !== null && Number.isFinite(endX)) {
        boxRightX = Math.max(p0X + 8, endX);
      }
    }
    const histRightX = viewport.width;
    const marginAfterLast = Math.max(0, histRightX - boxRightX);
    const pct = Math.max(10, Math.min(100, this._profileOptions.widthPercent ?? 45)) / 100;
    const maxBarW = marginAfterLast >= 90
      ? Math.max(60, Math.min(viewport.width * 0.55, marginAfterLast * 0.96 * (pct / 0.45)))
      : Math.max(60, viewport.width * pct * 0.65);

    return { boxRightX, histRightX, maxBarW };
  }

  override getControlPoints(viewport: Viewport): (Point | ControlPoint)[] {
    if (!this.isValid()) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    if (!p0) return super.getControlPoints(viewport);
    const profile = this.computeProfile();
    if (!profile) {
      return [{ index: 0, x: p0.x, y: p0.y, radius: 6 }];
    }
    const yPoc = viewport.priceScale.priceToCoordinate(profile.pocPrice);
    if (yPoc !== null && Number.isFinite(yPoc)) {
      return [{ index: 0, x: p0.x, y: yPoc, radius: 6 }];
    }
    const yTop = viewport.priceScale.priceToCoordinate(profile.maxHigh);
    const yBot = viewport.priceScale.priceToCoordinate(profile.minLow);
    if (yTop === null || yBot === null) {
      return [{ index: 0, x: p0.x, y: p0.y, radius: 6 }];
    }
    const boxTop = Math.min(yTop, yBot);
    const boxBot = Math.max(yTop, yBot);
    return [{ index: 0, x: p0.x, y: Math.max(boxTop, Math.min(boxBot, p0.y)), radius: 6 }];
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    if (!this.isValid()) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    if (!p0) return [];
    const { boxRightX } = this.getLayoutBounds(p0.x, viewport);
    return [{
      type: 'rectangle',
      topLeft: { x: p0.x, y: p0.y - 20 },
      width: Math.max(24, boxRightX - p0.x),
      height: 40,
    } as RectangleGeometry];
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    if (!p0) return false;

    const { boxRightX, histRightX, maxBarW } = this.getLayoutBounds(p0.x, viewport);
    const profile = this.computeProfile();
    if (profile) {
      return testVolumeProfileElementsHit({
        point,
        viewport,
        profile,
        leftX: p0.x,
        rightX: boxRightX,
        histogramRightX: histRightX,
        maxHistogramWidth: maxBarW,
        anchorOnly: true,
        pocFullWidth: true,
        barToPixelX: this._chartContext?.barToPixelX,
        options: this._profileOptions,
      });
    }

    return distanceToLineSegment(point, p0, { x: boxRightX, y: p0.y }) <= AnchoredVolumeProfile.HIT_THRESHOLD;
  }

  clone(newId: string): IDrawing {
    return new AnchoredVolumeProfile(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._profileOptions }
    );
  }
}
