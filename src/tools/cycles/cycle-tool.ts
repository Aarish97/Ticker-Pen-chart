import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing, ControlPoint } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import { CycleToolPaneView } from './cycle-tool-pane-view';

export type CycleToolVariant = 'cyclic-lines' | 'time-cycles' | 'sine-line';

export interface CycleToolOptions extends DrawingOptions {
  showLabels?: boolean;
  showCenterLine?: boolean;
  filled?: boolean;
  fillOpacity?: number;
}

export function getTimeCyclesBaselineY(p0Y: number, radius: number, viewportHeight: number): number {
  const height = viewportHeight > 0 ? viewportHeight : 600;
  return Math.min(Math.max(p0Y, radius + 8), Math.max(p0Y, height - 2));
}

/**
 * TradingView Cycle drawing tools: Cyclic Lines, Time Cycles, and Sine Line.
 */
export class CycleTool extends Drawing {
  readonly type: CycleToolVariant;

  protected static readonly REQUIRED_ANCHORS = 2;
  protected static readonly HIT_THRESHOLD = 7;

  private _cycleOptions: CycleToolOptions;

  constructor(
    variant: CycleToolVariant,
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<CycleToolOptions> = {}
  ) {
    const { showLabels, showCenterLine, filled, fillOpacity, ...baseOptions } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#2962FF' }, baseOptions);
    this.type = variant;
    this._cycleOptions = {
      ...this._options,
      showLabels: showLabels ?? (variant === 'time-cycles'),
      showCenterLine: showCenterLine ?? true,
      filled: filled ?? true,
      fillOpacity: typeof fillOpacity === 'number' && Number.isFinite(fillOpacity)
        ? Math.max(0, Math.min(1, fillOpacity))
        : 0.12,
    };
  }

  get cycleOptions(): CycleToolOptions {
    return this._cycleOptions;
  }

  isValid(): boolean {
    return this._anchors.length >= CycleTool.REQUIRED_ANCHORS;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new CycleToolPaneView(this)];
  }

  override getControlPoints(viewport: Viewport): (Point | ControlPoint)[] {
    if (!this.isValid()) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return super.getControlPoints(viewport);

    if (this.type === 'time-cycles') {
      const safeStep = Math.max(8, Math.abs(p1.x - p0.x));
      const baselineY = getTimeCyclesBaselineY(p0.y, safeStep / 2, viewport.height);
      return [
        { index: 0, x: p0.x, y: baselineY, radius: 6 },
        { index: 1, x: p1.x, y: baselineY, radius: 6 },
      ];
    }

    return [
      { index: 0, x: p0.x, y: p0.y, radius: 6 },
      { index: 1, x: p1.x, y: p1.y, radius: 6 },
    ];
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    if (!this.isValid()) return [];
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return [];
    return [{ type: 'line', start: p0, end: p1 } as LineGeometry];
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return false;

    const rawDx = p1.x - p0.x;
    const stepX = Math.abs(rawDx);

    if (this.type === 'cyclic-lines') {
      if (stepX < 2) {
        return Math.abs(point.x - p0.x) <= CycleTool.HIT_THRESHOLD;
      }
      const startX = Math.min(p0.x, p1.x);
      const kMax = Math.min(1000, Math.ceil((viewport.width - startX) / stepX) + 1);
      for (let k = 0; k <= kMax; k++) {
        if (Math.abs(point.x - (startX + k * stepX)) <= CycleTool.HIT_THRESHOLD) {
          return true;
        }
      }
      return false;
    }

    if (distanceToLineSegment(point, p0, p1) <= CycleTool.HIT_THRESHOLD) return true;

    if (stepX < 4) {
      return Math.abs(point.x - p0.x) <= CycleTool.HIT_THRESHOLD;
    }

    if (this.type === 'time-cycles') {
      const safeStep = Math.max(8, stepX);
      const radius = safeStep / 2;
      const archCenterY = getTimeCyclesBaselineY(p0.y, radius, viewport.height);
      const kMin = Math.floor((0 - p0.x) / stepX);
      const kMax = Math.ceil((viewport.width - p0.x) / stepX);
      for (let k = kMin; k <= kMax; k++) {
        const cx = p0.x + (k + 0.5) * stepX;
        const d = Math.hypot(point.x - cx, point.y - archCenterY);
        if (Math.abs(d - radius) <= CycleTool.HIT_THRESHOLD && point.y <= archCenterY + 6) {
          return true;
        }
      }
      return Math.abs(point.y - archCenterY) <= CycleTool.HIT_THRESHOLD;
    }

    // Sine line curve hit test
    const midY = (p0.y + p1.y) / 2;
    const ampY = (p0.y - p1.y) / 2;
    const halfPeriod = rawDx >= 0 ? Math.max(4, rawDx) : Math.min(-4, rawDx);
    const curveY = midY + ampY * Math.cos((Math.PI * (point.x - p0.x)) / halfPeriod);
    return Math.abs(point.y - curveY) <= CycleTool.HIT_THRESHOLD + 2;
  }

  clone(newId: string): IDrawing {
    return new CycleTool(
      this.type,
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._cycleOptions }
    );
  }
}
