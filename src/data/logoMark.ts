import {
  type ClosedSubpath,
  type CubicSegment,
  type Point,
  lerp,
  lerpPoint,
  subpathsToSvgD,
} from "./glyphs";

export const LOGO_ARTBOARD_SIZE = 200;

function lineSeg(from: Point, to: Point): CubicSegment {
  return {
    cp1: { x: from.x, y: from.y },
    cp2: { x: to.x, y: to.y },
    end: { x: to.x, y: to.y },
  };
}

/**
 * Shared 6-segment closed cubic Bézier topology across all 3 orders:
 *   start = LT (left-top terminal)
 *   seg 0: LT -> MT (left crest / upper-left curve)
 *   seg 1: MT -> RT (right trough / upper-right curve)
 *   seg 2: RT -> RB (right terminal)
 *   seg 3: RB -> MB (right outer trough / lower-right curve)
 *   seg 4: MB -> LB (left inner crest / lower-left curve)
 *   seg 5: LB -> LT (left terminal, closes with Z)
 */

/** Order 01 — Linear: bold rigid horizontal bar dead-center (direct nod to Line) */
export const LOGO_LINEAR: ClosedSubpath = {
  start: { x: 24, y: 88 },
  segments: [
    lineSeg({ x: 24, y: 88 }, { x: 100, y: 88 }),
    lineSeg({ x: 100, y: 88 }, { x: 176, y: 88 }),
    lineSeg({ x: 176, y: 88 }, { x: 176, y: 112 }),
    lineSeg({ x: 176, y: 112 }, { x: 100, y: 112 }),
    lineSeg({ x: 100, y: 112 }, { x: 24, y: 112 }),
    lineSeg({ x: 24, y: 112 }, { x: 24, y: 88 }),
  ],
};

/** Order 02 — Quadratic: taut symmetrical arch thickening subtly at apex */
export const LOGO_QUADRATIC: ClosedSubpath = {
  start: { x: 24, y: 126 },
  segments: [
    // seg 0: LT -> MT (left half of upper arch)
    {
      cp1: { x: 44, y: 72 },
      cp2: { x: 66, y: 42 },
      end: { x: 100, y: 42 },
    },
    // seg 1: MT -> RT (right half of upper arch)
    {
      cp1: { x: 134, y: 42 },
      cp2: { x: 156, y: 72 },
      end: { x: 176, y: 126 },
    },
    // seg 2: right terminal
    lineSeg({ x: 176, y: 126 }, { x: 176, y: 148 }),
    // seg 3: RB -> MB (right half of lower arch)
    {
      cp1: { x: 152, y: 102 },
      cp2: { x: 130, y: 72 },
      end: { x: 100, y: 72 },
    },
    // seg 4: MB -> LB (left half of lower arch)
    {
      cp1: { x: 70, y: 72 },
      cp2: { x: 48, y: 102 },
      end: { x: 24, y: 148 },
    },
    // seg 5: left terminal
    lineSeg({ x: 24, y: 148 }, { x: 24, y: 126 }),
  ],
};

/**
 * Order 03 — Cubic (Final Logo Mark: The Tension Ribbon)
 * 180-degree rotationally symmetric S-curve ribbon with bold weighted opposing bends,
 * C1-smooth pinched central inflection waist, and crisp vertical architectural terminals.
 */
export const LOGO_CUBIC: ClosedSubpath = {
  start: { x: 22, y: 114 },
  segments: [
    // seg 0: LT -> MT (outer-top of bold left crest)
    {
      cp1: { x: 22, y: 22 },
      cp2: { x: 82, y: 22 },
      end: { x: 108, y: 94 },
    },
    // seg 1: MT -> RT (inner-top of right trough)
    {
      cp1: { x: 124, y: 138 },
      cp2: { x: 156, y: 134 },
      end: { x: 178, y: 58 },
    },
    // seg 2: right vertical terminal
    lineSeg({ x: 178, y: 58 }, { x: 178, y: 86 }),
    // seg 3: RB -> MB (outer-bottom of bold right trough)
    {
      cp1: { x: 178, y: 178 },
      cp2: { x: 118, y: 178 },
      end: { x: 92, y: 106 },
    },
    // seg 4: MB -> LB (inner-bottom of left crest)
    {
      cp1: { x: 76, y: 62 },
      cp2: { x: 44, y: 66 },
      end: { x: 22, y: 142 },
    },
    // seg 5: left vertical terminal
    lineSeg({ x: 22, y: 142 }, { x: 22, y: 114 }),
  ],
};

/** Exact SVG path string for the final sculpted cubic Tension Ribbon (reused in src/app/icon.svg) */
export const CUBIC_MARK_PATH_D = subpathsToSvgD([LOGO_CUBIC]);

/**
 * Interpolates cleanly between two ClosedSubpaths with per-segment scalar weights
 * (allowing staggered AE-style pulls across left crest, center inflection, and right trough).
 */
export function interpolateLogoSubpath(
  from: ClosedSubpath,
  to: ClosedSubpath,
  segT: number | [number, number, number, number, number, number]
): ClosedSubpath {
  const getT = (idx: number) =>
    Math.max(0, Math.min(1, typeof segT === "number" ? segT : segT[idx]));

  const interpEnds: Point[] = from.segments.map((fSeg, i) =>
    lerpPoint(fSeg.end, to.segments[i].end, getT(i))
  );
  const start = interpEnds[interpEnds.length - 1];

  const segments: CubicSegment[] = from.segments.map((fSeg, i) => {
    const tSeg = to.segments[i];
    const t = getT(i);

    const fromPrev = i === 0 ? from.start : from.segments[i - 1].end;
    const toPrev = i === 0 ? to.start : to.segments[i - 1].end;
    const livePrev = i === 0 ? start : interpEnds[i - 1];
    const liveEnd = interpEnds[i];

    return {
      cp1: {
        x: livePrev.x + lerp(fSeg.cp1.x - fromPrev.x, tSeg.cp1.x - toPrev.x, t),
        y: livePrev.y + lerp(fSeg.cp1.y - fromPrev.y, tSeg.cp1.y - toPrev.y, t),
      },
      cp2: {
        x: liveEnd.x + lerp(fSeg.cp2.x - fSeg.end.x, tSeg.cp2.x - tSeg.end.x, t),
        y: liveEnd.y + lerp(fSeg.cp2.y - fSeg.end.y, tSeg.cp2.y - tSeg.end.y, t),
      },
      end: liveEnd,
    };
  });

  return { start, segments };
}

/** Horizontally scales a ClosedSubpath around x = 100 for drafting the Linear bar outward from center */
export function scaleSubpathX(sub: ClosedSubpath, scaleX: number): ClosedSubpath {
  const sx = (p: Point): Point => ({
    x: 100 + (p.x - 100) * scaleX,
    y: p.y,
  });
  return {
    start: sx(sub.start),
    segments: sub.segments.map((seg) => ({
      cp1: sx(seg.cp1),
      cp2: sx(seg.cp2),
      end: sx(seg.end),
    })),
  };
}

/** Transforms a 200x200 logo subpath into exact viewport screen-space pixel coordinates */
export function mapLogoSubpathToScreen(
  sub: ClosedSubpath,
  originX: number,
  originY: number,
  markSize: number
): ClosedSubpath {
  const mapPt = (p: Point): Point => ({
    x: originX + (p.x / LOGO_ARTBOARD_SIZE) * markSize,
    y: originY + (p.y / LOGO_ARTBOARD_SIZE) * markSize,
  });
  return {
    start: mapPt(sub.start),
    segments: sub.segments.map((seg) => ({
      cp1: mapPt(seg.cp1),
      cp2: mapPt(seg.cp2),
      end: mapPt(seg.end),
    })),
  };
}
