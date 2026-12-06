import type { IPrimitivePaneView } from 'lightweight-charts';

import { Drawing } from '../../core/drawing';
import type { Anchor, Point, Viewport, DrawingStyle, DrawingOptions, IDrawing } from '../../core/types';
import { type Geometry, type LineGeometry, distanceToLineSegment } from '../../core/geometry';
import { HarmonicPatternPaneView } from './harmonic-pattern-pane-view';

export type HarmonicPatternVariant =
  | 'xabcd-pattern'
  | 'cypher-pattern'
  | 'abcd-pattern'
  | 'triangle-pattern'
  | 'three-drives-pattern';

export interface PatternRatioPair {
  /** Dashed connector anchor indices where the ratio label sits */
  lineFrom: number;
  lineTo: number;
  /** Numerator swing price anchor indices */
  numFrom: number;
  numTo: number;
  /** Denominator reference swing price anchor indices */
  refFrom: number;
  refTo: number;
}

export interface HarmonicPatternConfig {
  requiredAnchors: number;
  labels: string[];
  polygons: number[][];
  ratioLegs: PatternRatioPair[];
  extraLines: Array<[number, number]>;
  hasBackground: boolean;
  defaultColor: string;
}

export interface TriangleGeometry {
  lines: Array<[Point, Point]>;
  polygon: Point[];
  contour: Point[];
}

export const HARMONIC_PATTERN_CONFIGS: Record<HarmonicPatternVariant, HarmonicPatternConfig> = {
  // TradingView XABCD (43000569909): X(0), A(1), B(2), C(3), D(4)
  // XB displays AB/XA, AC displays BC/AB, BD displays CD/BC, XD displays AD/XA
  'xabcd-pattern': {
    requiredAnchors: 5,
    labels: ['X', 'A', 'B', 'C', 'D'],
    polygons: [
      [0, 1, 2],
      [2, 3, 4],
    ],
    ratioLegs: [
      { lineFrom: 0, lineTo: 2, numFrom: 1, numTo: 2, refFrom: 0, refTo: 1 }, // AB / XA along XB
      { lineFrom: 1, lineTo: 3, numFrom: 2, numTo: 3, refFrom: 1, refTo: 2 }, // BC / AB along AC
      { lineFrom: 2, lineTo: 4, numFrom: 3, numTo: 4, refFrom: 2, refTo: 3 }, // CD / BC along BD
      { lineFrom: 0, lineTo: 4, numFrom: 1, numTo: 4, refFrom: 0, refTo: 1 }, // AD / XA along XD
    ],
    extraLines: [
      [0, 2],
      [1, 3],
      [2, 4],
      [0, 4],
    ],
    hasBackground: true,
    defaultColor: '#2962FF',
  },
  // TradingView Cypher (43000791680): X(0), A(1), B(2), C(3), D(4)
  // Dotted connectors XB, AC, BD, XD (no diagonal XC), shaded XAB & BCD wings:
  // XB displays AB/XA (0.382-0.618), AC displays XC/XA (1.13-1.414), BD displays CD/BC, XD displays CD/XC (0.786)
  'cypher-pattern': {
    requiredAnchors: 5,
    labels: ['X', 'A', 'B', 'C', 'D'],
    polygons: [
      [0, 1, 2],
      [2, 3, 4],
    ],
    ratioLegs: [
      { lineFrom: 0, lineTo: 2, numFrom: 1, numTo: 2, refFrom: 0, refTo: 1 }, // AB / XA along XB
      { lineFrom: 1, lineTo: 3, numFrom: 0, numTo: 3, refFrom: 0, refTo: 1 }, // XC / XA along AC
      { lineFrom: 2, lineTo: 4, numFrom: 3, numTo: 4, refFrom: 2, refTo: 3 }, // CD / BC along BD
      { lineFrom: 0, lineTo: 4, numFrom: 3, numTo: 4, refFrom: 0, refTo: 3 }, // CD / XC along XD
    ],
    extraLines: [
      [0, 2],
      [1, 3],
      [2, 4],
      [0, 4],
    ],
    hasBackground: true,
    defaultColor: '#2962FF',
  },
  // TradingView ABCD (43000570202): A(0), B(1), C(2), D(3)
  // Label + Border only (no background fill), AC displays BC/AB, BD displays CD/BC
  'abcd-pattern': {
    requiredAnchors: 4,
    labels: ['A', 'B', 'C', 'D'],
    polygons: [],
    ratioLegs: [
      { lineFrom: 0, lineTo: 2, numFrom: 1, numTo: 2, refFrom: 0, refTo: 1 }, // BC / AB along AC
      { lineFrom: 1, lineTo: 3, numFrom: 2, numTo: 3, refFrom: 1, refTo: 2 }, // CD / BC along BD
    ],
    extraLines: [
      [0, 2],
      [1, 3],
    ],
    hasBackground: false,
    defaultColor: '#AB47BC',
  },
  // TradingView Triangle Pattern (43000570208): A(0), B(1), C(2), D(3)
  // Upper/Lower lines AC & BD converge to apex with shaded interior and A-B-C-D waves inside
  'triangle-pattern': {
    requiredAnchors: 4,
    labels: ['A', 'B', 'C', 'D'],
    polygons: [],
    ratioLegs: [],
    extraLines: [],
    hasBackground: true,
    defaultColor: '#FF9800',
  },
  // TradingView Three Drives Pattern (43000570172): 7 points (Price 1..7)
  // Drives 1, 2, 3 and Retracements A, C (plus Origin 0 and terminal handle)
  'three-drives-pattern': {
    requiredAnchors: 7,
    labels: ['0', '1', 'A', '2', 'C', '3', ''],
    polygons: [],
    ratioLegs: [
      { lineFrom: 0, lineTo: 2, numFrom: 1, numTo: 2, refFrom: 0, refTo: 1 }, // Retrace A / Drive 1
      { lineFrom: 1, lineTo: 3, numFrom: 2, numTo: 3, refFrom: 1, refTo: 2 }, // Drive 2 / Retrace A
      { lineFrom: 2, lineTo: 4, numFrom: 3, numTo: 4, refFrom: 2, refTo: 3 }, // Retrace C / Drive 2
      { lineFrom: 3, lineTo: 5, numFrom: 4, numTo: 5, refFrom: 3, refTo: 4 }, // Drive 3 / Retrace C
    ],
    extraLines: [
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 5],
    ],
    hasBackground: false,
    defaultColor: '#26A69A',
  },
};

export interface HarmonicPatternOptions extends DrawingOptions {
  showLabels?: boolean;
  showRatios?: boolean;
  filled?: boolean;
  fillOpacity?: number;
  labelColor?: string;
  textColor?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
}

/**
 * Evaluate y on the infinite line through p1 and p2 at coordinate x.
 */
function evalLineYAtX(p1: Point, p2: Point, x: number): number {
  const dx = p2.x - p1.x;
  if (Math.abs(dx) < 1e-6) return (p1.y + p2.y) / 2;
  return p1.y + ((p2.y - p1.y) / dx) * (x - p1.x);
}

/**
 * Compute TradingView Triangle Pattern AC / BD boundary rays, shaded enclosure, and solid zigzag contour.
 * Supports both right-converging (symmetrical/ascending/descending) and left-converging (expanding) triangles:
 * - When AC and BD intersect at or past the rightmost anchor (`apex.x >= maxX`), closes base at `minX`.
 * - When AC and BD intersect at or before the leftmost anchor (`apex.x <= minX`), closes base at `maxX`.
 */
export function computeTrianglePatternGeometry(pts: Point[], viewportWidth: number): TriangleGeometry {
  if (pts.length < 2) {
    return { lines: [], polygon: [], contour: pts };
  }
  if (pts.length < 4) {
    const lines: Array<[Point, Point]> = [];
    if (pts.length >= 3) lines.push([pts[0], pts[2]]);
    return { lines, polygon: [], contour: pts };
  }

  const [pA, pB, pC, pD] = pts;
  const minX = Math.min(pA.x, pB.x, pC.x, pD.x);
  const maxX = Math.max(pA.x, pB.x, pC.x, pD.x);

  // Find intersection of line (pA, pC) and line (pB, pD)
  const a1 = pC.y - pA.y;
  const b1 = pA.x - pC.x;
  const c1 = a1 * pA.x + b1 * pA.y;

  const a2 = pD.y - pB.y;
  const b2 = pB.x - pD.x;
  const c2 = a2 * pB.x + b2 * pB.y;

  const det = a1 * b2 - a2 * b1;
  const maxExtend = Math.max(2500, viewportWidth * 5);

  if (Math.abs(det) > 1e-5) {
    const ix = (b2 * c1 - b1 * c2) / det;
    const iy = (a1 * c2 - a2 * c1) / det;
    if (Number.isFinite(ix) && Number.isFinite(iy)) {
      const apex: Point = { x: ix, y: iy };

      // Right-converging triangle: apex on the right -> vertical base at minX
      if (ix >= maxX - 1 && ix <= maxX + maxExtend) {
        const p1Base: Point = { x: minX, y: evalLineYAtX(pA, pC, minX) };
        const p2Base: Point = { x: minX, y: evalLineYAtX(pB, pD, minX) };
        return {
          lines: [
            [p1Base, apex],
            [p2Base, apex],
            [p1Base, p2Base],
          ],
          polygon: [p1Base, apex, p2Base],
          contour: [pA, pB, pC, pD],
        };
      }

      // Left-converging (expanding) triangle: apex on the left -> vertical base at maxX
      if (ix <= minX + 1 && ix >= minX - maxExtend) {
        const p1Base: Point = { x: maxX, y: evalLineYAtX(pA, pC, maxX) };
        const p2Base: Point = { x: maxX, y: evalLineYAtX(pB, pD, maxX) };
        return {
          lines: [
            [apex, p1Base],
            [apex, p2Base],
            [p1Base, p2Base],
          ],
          polygon: [apex, p1Base, p2Base],
          contour: [pA, pB, pC, pD],
        };
      }
    }
  }

  // Parallel lines or intersection strictly between minX and maxX: draw clean span across [minX .. maxX]
  const p1Start: Point = { x: minX, y: evalLineYAtX(pA, pC, minX) };
  const p2Start: Point = { x: minX, y: evalLineYAtX(pB, pD, minX) };
  const p1End: Point = { x: maxX, y: evalLineYAtX(pA, pC, maxX) };
  const p2End: Point = { x: maxX, y: evalLineYAtX(pB, pD, maxX) };

  return {
    lines: [
      [p1Start, p1End],
      [p2Start, p2End],
      [p1Start, p2Start],
      [p1End, p2End],
    ],
    polygon: [p1Start, p1End, p2End, p2Start],
    contour: [pA, pB, pC, pD],
  };
}

/**
 * Check if a point lies inside a 2D polygon using ray-casting.
 */
export function isPointInPolygon(point: Point, polygon: Point[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersects =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Parameterized TradingView harmonic and chart pattern drawing tool.
 */
export class HarmonicPattern extends Drawing {
  readonly type: HarmonicPatternVariant;

  protected static readonly HIT_THRESHOLD = 7;

  private _patternOptions: HarmonicPatternOptions;
  readonly config: HarmonicPatternConfig;

  constructor(
    variant: HarmonicPatternVariant,
    id: string,
    anchors: Anchor[] = [],
    style: Partial<DrawingStyle> = {},
    options: Partial<HarmonicPatternOptions> = {}
  ) {
    const config = HARMONIC_PATTERN_CONFIGS[variant];
    const { showLabels, showRatios, filled, fillOpacity, labelColor, textColor, fontSize, bold, italic, ...baseOptions } = options;
    const effectiveStyle: Partial<DrawingStyle> = {
      ...style,
      lineColor: style.lineColor || config.defaultColor,
    };
    super(id, anchors, effectiveStyle, baseOptions);
    this.type = variant;
    this.config = config;
    this._patternOptions = {
      ...this._options,
      showLabels: showLabels ?? true,
      showRatios: showRatios ?? true,
      filled: config.hasBackground ? (filled ?? true) : false,
      fillOpacity: fillOpacity ?? 0.16,
      labelColor: labelColor ?? textColor,
      fontSize: fontSize ?? 11,
      bold: bold ?? true,
      italic: italic ?? false,
    };
  }

  get patternOptions(): HarmonicPatternOptions {
    return this._patternOptions;
  }

  isValid(): boolean {
    return this._anchors.length >= 2;
  }

  paneViews(): IPrimitivePaneView[] {
    return [new HarmonicPatternPaneView(this)];
  }

  computeGeometry(viewport: Viewport): Geometry[] {
    const pts = this.resolvePixelAnchors(viewport);
    const geometries: Geometry[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      geometries.push({ type: 'line', start: pts[i], end: pts[i + 1] } as LineGeometry);
    }
    return geometries;
  }

  resolvePixelAnchors(viewport: Viewport): Point[] {
    const result: Point[] = [];
    for (const anchor of this._anchors) {
      const px = this.anchorToPixel(anchor, viewport);
      if (px) result.push(px);
    }
    return result;
  }

  testHit(point: Point, viewport: Viewport): boolean {
    for (const cp of this.getControlPoints(viewport)) {
      if (Math.hypot(point.x - cp.x, point.y - cp.y) <= 12) return true;
    }

    const pts = this.resolvePixelAnchors(viewport);
    if (pts.length < 2) return false;

    for (let i = 0; i < pts.length - 1; i++) {
      if (distanceToLineSegment(point, pts[i], pts[i + 1]) <= HarmonicPattern.HIT_THRESHOLD) {
        return true;
      }
    }

    if (this.type === 'triangle-pattern') {
      const tri = computeTrianglePatternGeometry(pts, viewport.width || 1200);
      for (const [s, e] of tri.lines) {
        if (distanceToLineSegment(point, s, e) <= HarmonicPattern.HIT_THRESHOLD) return true;
      }
      if (this._patternOptions.filled && tri.polygon.length >= 3 && isPointInPolygon(point, tri.polygon)) {
        return true;
      }
      return false;
    }

    for (const [a, b] of this.config.extraLines) {
      if (a < pts.length && b < pts.length) {
        if (distanceToLineSegment(point, pts[a], pts[b]) <= HarmonicPattern.HIT_THRESHOLD) {
          return true;
        }
      }
    }

    if (this._patternOptions.filled) {
      for (const polyIndices of this.config.polygons) {
        if (polyIndices.every((idx) => idx < pts.length)) {
          const poly = polyIndices.map((idx) => pts[idx]);
          if (isPointInPolygon(point, poly)) return true;
        }
      }
    }

    return false;
  }

  clone(newId: string): IDrawing {
    return new HarmonicPattern(
      this.type,
      newId,
      [...this._anchors],
      { ...this._style },
      { ...this._patternOptions }
    );
  }
}
