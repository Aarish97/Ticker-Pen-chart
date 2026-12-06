import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import { isPointInPolygon } from './harmonic-pattern';
import { HeadAndShouldersPaneView } from './head-and-shoulders-pane-view';

export interface HeadAndShouldersOptions extends DrawingOptions {
  showLabels?: boolean;
  filled?: boolean;
  fillOpacity?: number;
  labelColor?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
}

export interface HeadAndShouldersGeometry {
  necklineStart: Point;
  necklineEnd: Point;
  shadedPolygons: Array<[Point, Point, Point]>;
}

/**
 * Compute where a ray starting at `origin` in direction `(dx, dy)` exits the viewport bounds.
 */
function extendRayToViewport(origin: Point, dx: number, dy: number, viewport: Viewport): Point {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return origin;
  const w = Math.max(100, viewport.width || 1400);
  const h = Math.max(100, viewport.height || 900);
  const ux = dx / len;
  const uy = dy / len;

  let bestT = 0;
  const candidates: number[] = [];
  if (Math.abs(ux) > 1e-7) {
    candidates.push((0 - origin.x) / ux);
    candidates.push((w - origin.x) / ux);
  }
  if (Math.abs(uy) > 1e-7) {
    candidates.push((0 - origin.y) / uy);
    candidates.push((h - origin.y) / uy);
  }

  for (const t of candidates) {
    if (t <= 0 || !Number.isFinite(t)) continue;
    const x = origin.x + t * ux;
    const y = origin.y + t * uy;
    if (x >= -2 && x <= w + 2 && y >= -2 && y <= h + 2) {
      if (bestT === 0 || t > bestT) bestT = t;
    }
  }

  if (bestT <= 0) {
    const fallbackDist = Math.max(w, h) * 1.5;
    return { x: origin.x + ux * fallbackDist, y: origin.y + uy * fallbackDist };
  }
  return { x: origin.x + bestT * ux, y: origin.y + bestT * uy };
}

/**
 * Test if shoulder leg `[peak -> outer]` crosses the infinite neckline through `(vLeft, vRight)`.
 * Returns the exact crossing point on `[peak, outer]` when crossed by >= 0.25px, or `null` otherwise.
 */
function findNecklineCrossing(peak: Point, outer: Point, vLeft: Point, vRight: Point): Point | null {
  let dx = vRight.x - vLeft.x;
  let dy = vRight.y - vLeft.y;
  let len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    dx = 1;
    dy = 0;
    len = 1;
  }

  // Signed perpendicular distance from line (vLeft -> vRight)
  const perp = (p: Point) => (dx * (p.y - vLeft.y) - dy * (p.x - vLeft.x)) / len;
  const dPeak = perp(peak);
  const dOuter = perp(outer);

  if (Math.abs(dPeak) < 0.25) return null;
  const crossed = (dPeak > 0 && dOuter < -0.25) || (dPeak < 0 && dOuter > 0.25);
  if (!crossed) return null;

  const t = dPeak / (dPeak - dOuter);
  return {
    x: peak.x + t * (outer.x - peak.x),
    y: peak.y + t * (outer.y - peak.y),
  };
}

/**
 * Compute TradingView Head and Shoulders neckline and shaded wing triangles.
 * Per TradingView behavior:
 * - Neckline is a single straight line passing through armpits P2 and P4.
 * - Head triangle [P2, P3, P4] is shaded once formed.
 * - Left Shoulder is shaded [I_left, P1, P2] iff leg P0->P1 crosses the neckline; otherwise
 *   left neckline travels continuously to the viewport edge with no left shoulder shade.
 * - Right Shoulder is shaded [P4, P5, I_right] iff leg P5->P6 crosses the neckline; otherwise
 *   right neckline travels continuously to the viewport edge with no right shoulder shade.
 */
export function computeHeadAndShouldersGeometry(pts: Point[], viewport: Viewport): HeadAndShouldersGeometry | null {
  if (pts.length < 5) return null;

  const vLeft = pts[2];
  const head = pts[3];
  const vRight = pts[4];

  let dx = vRight.x - vLeft.x;
  let dy = vRight.y - vLeft.y;
  if (Math.hypot(dx, dy) < 1e-6) {
    dx = 1;
    dy = 0;
  }

  const shadedPolygons: Array<[Point, Point, Point]> = [[vLeft, head, vRight]];

  const leftCross = findNecklineCrossing(pts[1], pts[0], vLeft, vRight);
  if (leftCross) {
    shadedPolygons.push([leftCross, pts[1], vLeft]);
  }
  const necklineStart = leftCross ?? extendRayToViewport(vLeft, -dx, -dy, viewport);

  const rightCross = pts.length >= 7 ? findNecklineCrossing(pts[5], pts[6], vLeft, vRight) : null;
  if (rightCross) {
    shadedPolygons.push([vRight, pts[5], rightCross]);
  }
  const necklineEnd = rightCross ?? extendRayToViewport(vRight, dx, dy, viewport);

  return {
    necklineStart,
    necklineEnd,
    shadedPolygons,
  };
}

/**
 * 7-point Head and Shoulders pattern drawing (NeckStart, LS, NeckLeft, Head, NeckRight, RS, NeckEnd).
 */
export class HeadAndShoulders extends Drawing {
  readonly type = 'head-and-shoulders';

  protected static readonly REQUIRED_ANCHORS = 7;
  protected static readonly HIT_THRESHOLD = 7;

  private _hsOptions: HeadAndShouldersOptions;

  constructor(
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<HeadAndShouldersOptions> = {}
  ) {
    const { showLabels, filled, fillOpacity, labelColor, fontSize, bold, italic, ...baseOptions } = options;
    super(id, anchors, { ...style, lineColor: style.lineColor || '#2962FF' }, baseOptions);
    this._hsOptions = {
      ...this._options,
      showLabels: showLabels ?? true,
      filled: filled ?? true,
      fillOpacity: fillOpacity ?? 0.16,
      labelColor: labelColor ?? '#ffffff',
      fontSize: fontSize ?? 11,
      bold: bold ?? true,
      italic: italic ?? false,
    };
  }

  get hsOptions(): HeadAndShouldersOptions {
    return this._hsOptions;
  }

  isValid(): boolean {
    return this._anchors.length >= 2;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new HeadAndShouldersPaneView(this)];
  }

  resolvePixelAnchors(viewport: Viewport): Point[] {
    const pts: Point[] = [];
    for (const anchor of this._anchors) {
      const px = this.anchorToPixel(anchor, viewport);
      if (px) pts.push(px);
    }
    return pts;
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    const pts = this.resolvePixelAnchors(viewport);
    const geometries: Geometry[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      geometries.push({ type: 'line', start: pts[i], end: pts[i + 1] } as LineGeometry);
    }
    return geometries;
  }

  testHit(point: Point, viewport: Viewport): boolean {
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const pts = this.resolvePixelAnchors(viewport);
    if (pts.length < 2) return false;

    for (let i = 0; i < pts.length - 1; i++) {
      if (distanceToLineSegment(point, pts[i], pts[i + 1]) <= HeadAndShoulders.HIT_THRESHOLD) {
        return true;
      }
    }

    const geom = computeHeadAndShouldersGeometry(pts, viewport);
    if (geom) {
      if (distanceToLineSegment(point, geom.necklineStart, geom.necklineEnd) <= HeadAndShoulders.HIT_THRESHOLD) {
        return true;
      }
      if (this._hsOptions.filled) {
        for (const poly of geom.shadedPolygons) {
          if (isPointInPolygon(point, poly)) return true;
        }
      }
    }

    return false;
  }

  clone(newId: string): IDrawing {
    return new HeadAndShoulders(
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._hsOptions }
    );
  }
}
