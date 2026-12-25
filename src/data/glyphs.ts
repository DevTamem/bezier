export interface Point {
  x: number;
  y: number;
}

export interface CubicSegment {
  cp1: Point;
  cp2: Point;
  end: Point;
}

export interface ClosedSubpath {
  start: Point;
  segments: CubicSegment[];
}

export interface HandleTarget {
  subpathIndex: number;
  segmentIndex: number;
  kind: "cp1" | "cp2" | "end";
}

export interface GlyphDefinition {
  id: string;
  char: string;
  code: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  center: Point;
  raw: ClosedSubpath[];
  refined: ClosedSubpath[];
  /**
   * Maps each segment [subpathIndex][segmentIndex] to a sculptural group index (0..groupCount-1)
   * so individual curves stagger independently within a letter.
   */
  segmentGroups: number[][];
  /** Primary handle target dragged by a relay cursor for each sculptural group */
  groupHandles: HandleTarget[];
}

export const ARTBOARD_WIDTH = 1440;
export const ARTBOARD_HEIGHT = 800;

function lineSeg(from: Point, to: Point): CubicSegment {
  return {
    cp1: { x: from.x, y: from.y },
    cp2: { x: to.x, y: to.y },
    end: { x: to.x, y: to.y },
  };
}

function polygonSubpath(pts: Point[]): ClosedSubpath {
  const start = pts[0];
  const segments: CubicSegment[] = [];
  for (let i = 0; i < pts.length; i++) {
    const from = pts[i];
    const to = pts[(i + 1) % pts.length];
    segments.push(lineSeg(from, to));
  }
  return { start, segments };
}

function createEGlyph(offsetX: number, id: string, code: string): GlyphDefinition {
  const p = (x: number, y: number): Point => ({ x: offsetX + x, y });

  const rawOuter = polygonSubpath([
    p(0, 280),
    p(140, 280),
    p(140, 318),
    p(40, 318),
    p(40, 381),
    p(126, 381),
    p(126, 419),
    p(40, 419),
    p(40, 482),
    p(140, 482),
    p(140, 520),
    p(0, 520),
  ]);

  const refinedOuter: ClosedSubpath = {
    start: p(0, 280),
    segments: [
      { cp1: p(52, 280), cp2: p(106, 280), end: p(142, 280) },
      { cp1: p(142, 294), cp2: p(138, 312), end: p(134, 322) },
      { cp1: p(104, 314), cp2: p(68, 312), end: p(46, 328) },
      { cp1: p(34, 342), cp2: p(34, 368), end: p(48, 378) },
      { cp1: p(68, 386), cp2: p(98, 384), end: p(128, 378) },
      { cp1: p(128, 392), cp2: p(128, 408), end: p(128, 422) },
      { cp1: p(98, 416), cp2: p(68, 414), end: p(48, 422) },
      { cp1: p(34, 432), cp2: p(34, 458), end: p(46, 472) },
      { cp1: p(68, 488), cp2: p(104, 486), end: p(134, 478) },
      { cp1: p(138, 488), cp2: p(142, 506), end: p(142, 520) },
      { cp1: p(106, 520), cp2: p(52, 520), end: p(0, 520) },
      { cp1: p(8, 444), cp2: p(8, 356), end: p(0, 280) },
    ],
  };

  return {
    id,
    char: "E",
    code,
    bounds: { x: offsetX, y: 280, width: 140, height: 240 },
    center: { x: offsetX + 70, y: 400 },
    raw: [rawOuter],
    refined: [refinedOuter],
    // Group 0: top arm + upper fillet | Group 1: middle arm + spine | Group 2: bottom arm + lower fillet
    segmentGroups: [[0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 1]],
    groupHandles: [
      { subpathIndex: 0, segmentIndex: 2, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 11, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 8, kind: "cp2" },
    ],
  };
}

export const GLYPHS: GlyphDefinition[] = [
  // 1. B (x: 200..360)
  {
    id: "B",
    char: "B",
    code: "GLYPH_01 [B]",
    bounds: { x: 200, y: 280, width: 160, height: 240 },
    center: { x: 280, y: 400 },
    raw: [
      polygonSubpath([
        { x: 200, y: 280 },
        { x: 350, y: 280 },
        { x: 350, y: 392 },
        { x: 330, y: 398 },
        { x: 360, y: 406 },
        { x: 360, y: 520 },
        { x: 200, y: 520 },
      ]),
      polygonSubpath([
        { x: 240, y: 316 },
        { x: 310, y: 316 },
        { x: 310, y: 378 },
        { x: 240, y: 378 },
      ]),
      polygonSubpath([
        { x: 240, y: 422 },
        { x: 318, y: 422 },
        { x: 318, y: 484 },
        { x: 240, y: 484 },
      ]),
    ],
    refined: [
      {
        start: { x: 200, y: 280 },
        segments: [
          {
            cp1: { x: 286, y: 280 },
            cp2: { x: 346, y: 288 },
            end: { x: 346, y: 334 },
          },
          {
            cp1: { x: 346, y: 374 },
            cp2: { x: 328, y: 390 },
            end: { x: 304, y: 396 },
          },
          {
            cp1: { x: 300, y: 398 },
            cp2: { x: 300, y: 402 },
            end: { x: 306, y: 404 },
          },
          {
            cp1: { x: 344, y: 408 },
            cp2: { x: 364, y: 428 },
            end: { x: 364, y: 464 },
          },
          {
            cp1: { x: 364, y: 506 },
            cp2: { x: 332, y: 520 },
            end: { x: 284, y: 520 },
          },
          {
            cp1: { x: 248, y: 520 },
            cp2: { x: 218, y: 520 },
            end: { x: 200, y: 520 },
          },
          {
            cp1: { x: 207, y: 444 },
            cp2: { x: 207, y: 356 },
            end: { x: 200, y: 280 },
          },
        ],
      },
      {
        start: { x: 242, y: 314 },
        segments: [
          {
            cp1: { x: 284, y: 314 },
            cp2: { x: 304, y: 324 },
            end: { x: 304, y: 346 },
          },
          {
            cp1: { x: 304, y: 368 },
            cp2: { x: 288, y: 380 },
            end: { x: 266, y: 380 },
          },
          {
            cp1: { x: 252, y: 380 },
            cp2: { x: 242, y: 378 },
            end: { x: 242, y: 374 },
          },
          {
            cp1: { x: 242, y: 354 },
            cp2: { x: 242, y: 334 },
            end: { x: 242, y: 314 },
          },
        ],
      },
      {
        start: { x: 242, y: 418 },
        segments: [
          {
            cp1: { x: 294, y: 418 },
            cp2: { x: 318, y: 430 },
            end: { x: 318, y: 454 },
          },
          {
            cp1: { x: 318, y: 478 },
            cp2: { x: 300, y: 488 },
            end: { x: 274, y: 488 },
          },
          {
            cp1: { x: 254, y: 488 },
            cp2: { x: 242, y: 486 },
            end: { x: 242, y: 482 },
          },
          {
            cp1: { x: 242, y: 460 },
            cp2: { x: 242, y: 438 },
            end: { x: 242, y: 418 },
          },
        ],
      },
    ],
    // Group 0: upper bowl + upper counter | Group 1: waist pinch + spine | Group 2: lower bowl + lower counter
    segmentGroups: [
      [0, 0, 1, 1, 2, 2, 1],
      [0, 0, 0, 0],
      [2, 2, 2, 2],
    ],
    groupHandles: [
      { subpathIndex: 0, segmentIndex: 0, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 3, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 4, kind: "cp1" },
    ],
  },

  // 2. First E (x: 400..540)
  createEGlyph(400, "E1", "GLYPH_02 [E]"),

  // 3. Z (x: 580..740)
  {
    id: "Z",
    char: "Z",
    code: "GLYPH_03 [Z]",
    bounds: { x: 580, y: 280, width: 160, height: 240 },
    center: { x: 660, y: 400 },
    raw: [
      polygonSubpath([
        { x: 580, y: 280 },
        { x: 740, y: 280 },
        { x: 740, y: 318 },
        { x: 634, y: 482 },
        { x: 740, y: 482 },
        { x: 740, y: 520 },
        { x: 580, y: 520 },
        { x: 580, y: 482 },
        { x: 686, y: 318 },
        { x: 580, y: 318 },
      ]),
    ],
    refined: [
      {
        start: { x: 580, y: 280 },
        segments: [
          {
            cp1: { x: 634, y: 280 },
            cp2: { x: 696, y: 280 },
            end: { x: 740, y: 280 },
          },
          {
            cp1: { x: 740, y: 294 },
            cp2: { x: 740, y: 306 },
            end: { x: 740, y: 316 },
          },
          {
            cp1: { x: 740, y: 402 },
            cp2: { x: 632, y: 398 },
            end: { x: 632, y: 482 },
          },
          {
            cp1: { x: 668, y: 486 },
            cp2: { x: 708, y: 484 },
            end: { x: 740, y: 476 },
          },
          {
            cp1: { x: 740, y: 492 },
            cp2: { x: 740, y: 508 },
            end: { x: 740, y: 520 },
          },
          {
            cp1: { x: 686, y: 520 },
            cp2: { x: 624, y: 520 },
            end: { x: 580, y: 520 },
          },
          {
            cp1: { x: 580, y: 506 },
            cp2: { x: 580, y: 494 },
            end: { x: 580, y: 484 },
          },
          {
            cp1: { x: 580, y: 398 },
            cp2: { x: 688, y: 402 },
            end: { x: 688, y: 318 },
          },
          {
            cp1: { x: 652, y: 314 },
            cp2: { x: 612, y: 316 },
            end: { x: 580, y: 324 },
          },
          {
            cp1: { x: 580, y: 308 },
            cp2: { x: 580, y: 292 },
            end: { x: 580, y: 280 },
          },
        ],
      },
    ],
    // Group 0: right S-ribbon | Group 1: left S-ribbon | Group 2: horizontal fillets
    segmentGroups: [[0, 0, 0, 2, 2, 2, 1, 1, 2, 2]],
    groupHandles: [
      { subpathIndex: 0, segmentIndex: 2, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 7, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 8, kind: "cp1" },
    ],
  },

  // 4. I (x: 780..850)
  {
    id: "I",
    char: "I",
    code: "GLYPH_04 [I]",
    bounds: { x: 780, y: 280, width: 70, height: 240 },
    center: { x: 815, y: 400 },
    raw: [
      polygonSubpath([
        { x: 794, y: 280 },
        { x: 836, y: 280 },
        { x: 836, y: 316 },
        { x: 836, y: 484 },
        { x: 836, y: 520 },
        { x: 794, y: 520 },
        { x: 794, y: 484 },
        { x: 794, y: 316 },
      ]),
    ],
    refined: [
      {
        start: { x: 782, y: 280 },
        segments: [
          {
            cp1: { x: 804, y: 280 },
            cp2: { x: 826, y: 280 },
            end: { x: 848, y: 280 },
          },
          {
            cp1: { x: 848, y: 298 },
            cp2: { x: 835, y: 306 },
            end: { x: 833, y: 328 },
          },
          {
            cp1: { x: 825, y: 374 },
            cp2: { x: 825, y: 426 },
            end: { x: 833, y: 472 },
          },
          {
            cp1: { x: 835, y: 494 },
            cp2: { x: 848, y: 502 },
            end: { x: 848, y: 520 },
          },
          {
            cp1: { x: 826, y: 520 },
            cp2: { x: 804, y: 520 },
            end: { x: 782, y: 520 },
          },
          {
            cp1: { x: 782, y: 502 },
            cp2: { x: 795, y: 494 },
            end: { x: 797, y: 472 },
          },
          {
            cp1: { x: 805, y: 426 },
            cp2: { x: 805, y: 374 },
            end: { x: 797, y: 328 },
          },
          {
            cp1: { x: 795, y: 306 },
            cp2: { x: 782, y: 298 },
            end: { x: 782, y: 280 },
          },
        ],
      },
    ],
    // Group 0: right waist & flares | Group 1: left waist & flares
    segmentGroups: [[0, 0, 0, 0, 1, 1, 1, 1]],
    groupHandles: [
      { subpathIndex: 0, segmentIndex: 2, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 6, kind: "cp1" },
    ],
  },

  // 5. Second E (x: 890..1030)
  createEGlyph(890, "E2", "GLYPH_05 [E]"),

  // 6. R (x: 1070..1240)
  {
    id: "R",
    char: "R",
    code: "GLYPH_06 [R]",
    bounds: { x: 1070, y: 280, width: 170, height: 240 },
    center: { x: 1155, y: 400 },
    raw: [
      polygonSubpath([
        { x: 1070, y: 280 },
        { x: 1222, y: 280 },
        { x: 1222, y: 412 },
        { x: 1174, y: 412 },
        { x: 1236, y: 520 },
        { x: 1190, y: 520 },
        { x: 1132, y: 414 },
        { x: 1110, y: 414 },
        { x: 1110, y: 520 },
        { x: 1070, y: 520 },
      ]),
      polygonSubpath([
        { x: 1110, y: 316 },
        { x: 1182, y: 316 },
        { x: 1182, y: 378 },
        { x: 1110, y: 378 },
      ]),
    ],
    refined: [
      {
        start: { x: 1070, y: 280 },
        segments: [
          {
            cp1: { x: 1166, y: 280 },
            cp2: { x: 1228, y: 294 },
            end: { x: 1228, y: 346 },
          },
          {
            cp1: { x: 1228, y: 394 },
            cp2: { x: 1202, y: 412 },
            end: { x: 1172, y: 414 },
          },
          {
            cp1: { x: 1168, y: 414 },
            cp2: { x: 1166, y: 416 },
            end: { x: 1170, y: 418 },
          },
          {
            cp1: { x: 1212, y: 438 },
            cp2: { x: 1216, y: 498 },
            end: { x: 1244, y: 520 },
          },
          {
            cp1: { x: 1226, y: 520 },
            cp2: { x: 1210, y: 520 },
            end: { x: 1196, y: 520 },
          },
          {
            cp1: { x: 1176, y: 492 },
            cp2: { x: 1162, y: 434 },
            end: { x: 1126, y: 418 },
          },
          {
            cp1: { x: 1118, y: 416 },
            cp2: { x: 1110, y: 418 },
            end: { x: 1110, y: 426 },
          },
          {
            cp1: { x: 1110, y: 458 },
            cp2: { x: 1110, y: 492 },
            end: { x: 1110, y: 520 },
          },
          {
            cp1: { x: 1094, y: 520 },
            cp2: { x: 1082, y: 520 },
            end: { x: 1070, y: 520 },
          },
          {
            cp1: { x: 1077, y: 444 },
            cp2: { x: 1077, y: 356 },
            end: { x: 1070, y: 280 },
          },
        ],
      },
      {
        start: { x: 1112, y: 314 },
        segments: [
          {
            cp1: { x: 1158, y: 314 },
            cp2: { x: 1184, y: 326 },
            end: { x: 1184, y: 348 },
          },
          {
            cp1: { x: 1184, y: 372 },
            cp2: { x: 1164, y: 384 },
            end: { x: 1138, y: 384 },
          },
          {
            cp1: { x: 1122, y: 384 },
            cp2: { x: 1112, y: 382 },
            end: { x: 1112, y: 376 },
          },
          {
            cp1: { x: 1112, y: 356 },
            cp2: { x: 1112, y: 334 },
            end: { x: 1112, y: 314 },
          },
        ],
      },
    ],
    // Group 0: swollen bowl + counter | Group 1: outer kick leg | Group 2: inner kick leg + spine
    segmentGroups: [
      [0, 0, 1, 1, 1, 2, 2, 2, 2, 2],
      [0, 0, 0, 0],
    ],
    groupHandles: [
      { subpathIndex: 0, segmentIndex: 0, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 3, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 5, kind: "cp2" },
    ],
  },
];

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpPoint(a: Point, b: Point, t: number): Point {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
  };
}

/**
 * Staggered per-group cubic Bézier interpolation.
 * Accepts either a uniform scalar `t` or an array `groupProgress` (one `t ∈ [0, 1]` per group).
 * Handle offsets are interpolated relative to their live owning anchors so adjacent segments
 * with different `t` values remain 100% watertight and zero-handle until their own group starts.
 */
export function interpolateGlyph(
  glyph: GlyphDefinition,
  groupProgress: number | number[]
): ClosedSubpath[] {
  const getGroupT = (sIdx: number, segIdx: number): number => {
    if (typeof groupProgress === "number") {
      return Math.max(0, Math.min(1, groupProgress));
    }
    const groupIdx = glyph.segmentGroups[sIdx]?.[segIdx] ?? 0;
    return Math.max(0, Math.min(1, groupProgress[groupIdx] ?? 0));
  };

  return glyph.raw.map((rawSub, sIdx) => {
    const refSub = glyph.refined[sIdx];
    const segCount = rawSub.segments.length;

    // 1. Interpolate each segment's end anchor with its own group's t
    const interpEnds: Point[] = rawSub.segments.map((rawSeg, segIdx) =>
      lerpPoint(rawSeg.end, refSub.segments[segIdx].end, getGroupT(sIdx, segIdx))
    );

    // Closed subpath start === last segment's end anchor
    const start = interpEnds[segCount - 1];

    // 2. Interpolate handle offset vectors relative to their live owning anchors
    const segments: CubicSegment[] = rawSub.segments.map((rawSeg, segIdx) => {
      const refSeg = refSub.segments[segIdx];
      const tSeg = getGroupT(sIdx, segIdx);

      const rawPrevAnchor =
        segIdx === 0 ? rawSub.start : rawSub.segments[segIdx - 1].end;
      const refPrevAnchor =
        segIdx === 0 ? refSub.start : refSub.segments[segIdx - 1].end;
      const livePrevAnchor = segIdx === 0 ? start : interpEnds[segIdx - 1];
      const liveEnd = interpEnds[segIdx];

      const cp1: Point = {
        x:
          livePrevAnchor.x +
          lerp(rawSeg.cp1.x - rawPrevAnchor.x, refSeg.cp1.x - refPrevAnchor.x, tSeg),
        y:
          livePrevAnchor.y +
          lerp(rawSeg.cp1.y - rawPrevAnchor.y, refSeg.cp1.y - refPrevAnchor.y, tSeg),
      };

      const cp2: Point = {
        x:
          liveEnd.x +
          lerp(rawSeg.cp2.x - rawSeg.end.x, refSeg.cp2.x - refSeg.end.x, tSeg),
        y:
          liveEnd.y +
          lerp(rawSeg.cp2.y - rawSeg.end.y, refSeg.cp2.y - refSeg.end.y, tSeg),
      };

      return { cp1, cp2, end: liveEnd };
    });

    return { start, segments };
  });
}

/** Serializes interpolated subpaths into an SVG path `d` attribute string */
export function subpathsToSvgD(subpaths: ClosedSubpath[]): string {
  return subpaths
    .map((sub) => {
      const parts: string[] = [
        `M ${sub.start.x.toFixed(2)} ${sub.start.y.toFixed(2)}`,
      ];
      for (const seg of sub.segments) {
        parts.push(
          `C ${seg.cp1.x.toFixed(2)} ${seg.cp1.y.toFixed(2)} ${seg.cp2.x.toFixed(2)} ${seg.cp2.y.toFixed(2)} ${seg.end.x.toFixed(2)} ${seg.end.y.toFixed(2)}`
        );
      }
      parts.push("Z");
      return parts.join(" ");
    })
    .join(" ");
}

/** Resolves the exact interpolated artboard coordinate of a handle/anchor target */
export function getHandlePoint(
  subpaths: ClosedSubpath[],
  target: HandleTarget
): { point: Point; anchor: Point; segment: CubicSegment } {
  const sub = subpaths[target.subpathIndex];
  const seg = sub.segments[target.segmentIndex];
  const prevAnchor =
    target.segmentIndex === 0
      ? sub.start
      : sub.segments[target.segmentIndex - 1].end;

  if (target.kind === "cp1") {
    return { point: seg.cp1, anchor: prevAnchor, segment: seg };
  }
  if (target.kind === "cp2") {
    return { point: seg.cp2, anchor: seg.end, segment: seg };
  }
  return { point: seg.end, anchor: seg.end, segment: seg };
}
