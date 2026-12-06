import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing, ControlPoint } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import { ProjectionPaneView } from './projection-pane-view';

/**
 * Sector (formerly Projection) options per TradingView Spec (43000516995)
 */
export interface ProjectionOptions extends DrawingOptions {
  showPrices?: boolean;
  showPercentage?: boolean;
  showLabels?: boolean;
  filled?: boolean;
  fillOpacity?: number;
}

/**
 * Compute shortest signed angular sweep from angle a1 to a2 within [-PI, PI].
 */
export function normalizeAngleDelta(a1: number, a2: number): number {
  return Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
}

/**
 * Test if angle theta lies within the shortest arc sweeping from a1 by delta.
 */
export function isAngleInArcSweep(theta: number, a1: number, delta: number): boolean {
  const offset = normalizeAngleDelta(a1, theta);
  if (delta >= 0) {
    return offset >= -0.05 && offset <= delta + 0.05;
  }
  return offset <= 0.05 && offset >= delta - 0.05;
}

/**
 * Sector (formerly Projection) - TradingView-style 3-point circular sector tool.
 *
 * Anchors:
 * - P0 (anchors[0]): Origin / Apex pivot (arc center & vertex of both bounding radii)
 * - P1 (anchors[1]): First boundary point (defines outer arc radius & start angle)
 * - P2 (anchors[2]): Second boundary direction point (defines sweep angle)
 */
export class Projection extends Drawing {
  readonly type = 'sector';

  protected static readonly REQUIRED_ANCHORS = 3;
  protected static readonly HIT_THRESHOLD = 7;

  private _projectionOptions: ProjectionOptions;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<ProjectionOptions> = {}
  ) {
    const { showPrices, showPercentage, showLabels, filled, fillOpacity, ...baseOptions } = options;
    super(id, anchors, style, baseOptions);

    this._projectionOptions = {
      ...this._options,
      showPrices: showPrices ?? true,
      showPercentage: showPercentage ?? true,
      showLabels: showLabels ?? true,
      filled: filled ?? true,
      fillOpacity: fillOpacity ?? 0.2,
    };
  }

  get projectionOptions(): ProjectionOptions {
    return this._projectionOptions;
  }

  setProjectionOptions(options: Partial<ProjectionOptions>): void {
    this._projectionOptions = { ...this._projectionOptions, ...options };
    this.requestUpdate();
  }

  isValid(): boolean {
    return this._anchors.length >= 2;
  }

  hasCompleteWedge(): boolean {
    return this._anchors.length >= Projection.REQUIRED_ANCHORS;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new ProjectionPaneView(this)];
  }

  /**
   * Get price metrics between P0 and P2
   */
  getProjectionInfo(): {
    priceA: number;
    priceB: number;
    priceC: number;
    targetPrice: number;
    moveSize: number;
    movePercent: number;
    isUp: boolean;
  } {
    if (!this.hasCompleteWedge()) {
      return {
        priceA: 0,
        priceB: 0,
        priceC: 0,
        targetPrice: 0,
        moveSize: 0,
        movePercent: 0,
        isUp: true,
      };
    }

    const priceA = this._anchors[0].price;
    const priceB = this._anchors[1].price;
    const priceC = this._anchors[2].price;
    const moveSize = priceC - priceA;
    const movePercent = priceA !== 0 ? (moveSize / priceA) * 100 : 0;

    return {
      priceA,
      priceB,
      priceC,
      targetPrice: priceC,
      moveSize,
      movePercent,
      isUp: moveSize >= 0,
    };
  }

  getRadiusLine(viewport: Viewport): { p0: Point; p1: Point } | null {
    if (this._anchors.length < 2) return null;
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    if (!p0 || !p1) return null;
    return { p0, p1 };
  }

  getWedgeMetrics(viewport: Viewport): {
    p0: Point;
    p1: Point;
    p2: Point;
    radius: number;
    angle1: number;
    angle2: number;
    deltaAngle: number;
    arcEnd: Point;
    ray2End: Point;
  } | null {
    if (!this.hasCompleteWedge()) return null;
    const p0 = this.anchorToPixel(this._anchors[0], viewport);
    const p1 = this.anchorToPixel(this._anchors[1], viewport);
    const p2 = this.anchorToPixel(this._anchors[2], viewport);
    if (!p0 || !p1 || !p2) return null;

    const radius = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const angle1 = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const angle2 = Math.atan2(p2.y - p0.y, p2.x - p0.x);
    const deltaAngle = normalizeAngleDelta(angle1, angle2);
    const arcEnd: Point = {
      x: p0.x + radius * Math.cos(angle2),
      y: p0.y + radius * Math.sin(angle2),
    };
    const ray2Len = Math.max(radius, Math.hypot(p2.x - p0.x, p2.y - p0.y));
    const ray2End: Point = {
      x: p0.x + ray2Len * Math.cos(angle2),
      y: p0.y + ray2Len * Math.sin(angle2),
    };

    return {
      p0,
      p1,
      p2,
      radius,
      angle1,
      angle2,
      deltaAngle,
      arcEnd,
      ray2End,
    };
  }

  override getControlPoints(viewport: Viewport): (Point | ControlPoint)[] {
    const wedge = this.getWedgeMetrics(viewport);
    if (wedge) {
      return [
        { index: 0, x: wedge.p0.x, y: wedge.p0.y, radius: 6 },
        { index: 1, x: wedge.p1.x, y: wedge.p1.y, radius: 6 },
        { index: 2, x: wedge.arcEnd.x, y: wedge.arcEnd.y, radius: 6 },
      ];
    }
    const line = this.getRadiusLine(viewport);
    if (line) {
      return [
        { index: 0, x: line.p0.x, y: line.p0.y, radius: 6 },
        { index: 1, x: line.p1.x, y: line.p1.y, radius: 6 },
      ];
    }
    return super.getControlPoints(viewport);
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    const wedge = this.getWedgeMetrics(viewport);
    if (!wedge) {
      const line = this.getRadiusLine(viewport);
      return line ? [{ type: 'line', start: line.p0, end: line.p1 } as LineGeometry] : [];
    }

    return [
      { type: 'line', start: wedge.p0, end: wedge.p1 } as LineGeometry,
      { type: 'line', start: wedge.p0, end: wedge.arcEnd } as LineGeometry,
    ];
  }

  testHit(point: Point, viewport: Viewport): boolean {
    if (!this.isValid()) return false;

    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const wedge = this.getWedgeMetrics(viewport);
    if (!wedge) {
      const line = this.getRadiusLine(viewport);
      return line ? distanceToLineSegment(point, line.p0, line.p1) <= Projection.HIT_THRESHOLD : false;
    }

    const { p0, p1, arcEnd, radius, angle1, deltaAngle } = wedge;

    if (distanceToLineSegment(point, p0, p1) <= Projection.HIT_THRESHOLD) return true;
    if (distanceToLineSegment(point, p0, arcEnd) <= Projection.HIT_THRESHOLD) return true;

    if (radius > 2) {
      const dist = Math.hypot(point.x - p0.x, point.y - p0.y);
      const theta = Math.atan2(point.y - p0.y, point.x - p0.x);
      const inSweep = Math.abs(deltaAngle) > 0.005 && isAngleInArcSweep(theta, angle1, deltaAngle);
      if (inSweep && Math.abs(dist - radius) <= Projection.HIT_THRESHOLD + 2) {
        return true;
      }
      if (inSweep && this._projectionOptions.filled !== false && dist <= radius) {
        return true;
      }
    }

    return false;
  }

  clone(newId: string): IDrawing {
    return new Projection(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._projectionOptions }
    );
  }

  static create(
    id: string,
    pointA: Anchor,
    pointB: Anchor,
    pointC: Anchor,
    style?: Partial<DrawingStyle>,
    options?: Partial<ProjectionOptions>
  ): Projection {
    return new Projection(id, [pointA, pointB, pointC], style, options);
  }
}

export { Projection as Sector, type ProjectionOptions as SectorOptions };
