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
  /** Key control handles / anchors gripped by cursors during this glyph's sculpt */
  featuredHandles: HandleTarget[];
}

export const ARTBOARD_WIDTH = 1440;
export const ARTBOARD_HEIGHT = 800;

/** Creates a straight cubic Bézier segment between two points (handles collapsed onto endpoints) */
function lineSeg(from: Point, to: Point): CubicSegment {
  return {
    cp1: { x: from.x, y: from.y },
    cp2: { x: to.x, y: to.y },
    end: { x: to.x, y: to.y },
  };
}

/** Creates a closed polygonal subpath from an ordered list of vertices */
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
      // 0: top bar top (slight flare at terminal)
      { cp1: p(52, 280), cp2: p(106, 280), end: p(142, 280) },
      // 1: top bar right tip (subtle sculptural curve)
      { cp1: p(142, 294), cp2: p(138, 312), end: p(134, 322) },
      // 2: top bar underside curving into upper fillet
      { cp1: p(104, 314), cp2: p(68, 312), end: p(46, 328) },
      // 3: upper inner spine with generous organic fillets
      { cp1: p(34, 342), cp2: p(34, 368), end: p(48, 378) },
      // 4: middle arm top flaring smoothly outward
      { cp1: p(68, 386), cp2: p(98, 384), end: p(128, 378) },
      // 5: middle arm right tip
      { cp1: p(128, 392), cp2: p(128, 408), end: p(128, 422) },
      // 6: middle arm underside tapering into lower fillet
      { cp1: p(98, 416), cp2: p(68, 414), end: p(48, 422) },
      // 7: lower inner spine with organic fillets
      { cp1: p(34, 432), cp2: p(34, 458), end: p(46, 472) },
      // 8: bottom bar top flaring out to terminal
      { cp1: p(68, 488), cp2: p(104, 486), end: p(134, 478) },
      // 9: bottom bar right tip
      { cp1: p(138, 488), cp2: p(142, 506), end: p(142, 520) },
      // 10: bottom bar baseline
      { cp1: p(106, 520), cp2: p(52, 520), end: p(0, 520) },
      // 11: left spine with subtle inward waist tension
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
    featuredHandles: [
      { subpathIndex: 0, segmentIndex: 2, kind: "cp2" },
      { subpathIndex: 0, segmentIndex: 8, kind: "cp2" },
      { subpathIndex: 0, segmentIndex: 11, kind: "cp1" },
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
      // Outer contour (7 segments)
      polygonSubpath([
        { x: 200, y: 280 },
        { x: 350, y: 280 },
        { x: 350, y: 392 },
        { x: 330, y: 398 },
        { x: 360, y: 406 },
        { x: 360, y: 520 },
        { x: 200, y: 520 },
      ]),
      // Upper counter (4 segments)
      polygonSubpath([
        { x: 240, y: 316 },
        { x: 310, y: 316 },
        { x: 310, y: 378 },
        { x: 240, y: 378 },
      ]),
      // Lower counter (4 segments)
      polygonSubpath([
        { x: 240, y: 422 },
        { x: 318, y: 422 },
        { x: 318, y: 484 },
        { x: 240, y: 484 },
      ]),
    ],
    refined: [
      // Outer contour: deep asymmetric teardrop bowls + pinched waist
      {
        start: { x: 200, y: 280 },
        segments: [
          // 0: top arch into upper teardrop bowl
          {
            cp1: { x: 286, y: 280 },
            cp2: { x: 346, y: 288 },
            end: { x: 346, y: 334 },
          },
          // 1: upper bowl sweeping tightly into pinched waist
          {
            cp1: { x: 346, y: 374 },
            cp2: { x: 328, y: 390 },
            end: { x: 304, y: 396 },
          },
          // 2: tight pinched waist inflection
          {
            cp1: { x: 300, y: 398 },
            cp2: { x: 300, y: 402 },
            end: { x: 306, y: 404 },
          },
          // 3: lower bowl swelling generously wider than upper bowl
          {
            cp1: { x: 344, y: 408 },
            cp2: { x: 364, y: 428 },
            end: { x: 364, y: 464 },
          },
          // 4: lower teardrop bowl sweeping smoothly onto baseline
          {
            cp1: { x: 364, y: 506 },
            cp2: { x: 332, y: 520 },
            end: { x: 284, y: 520 },
          },
          // 5: flat architectural baseline
          {
            cp1: { x: 248, y: 520 },
            cp2: { x: 218, y: 520 },
            end: { x: 200, y: 520 },
          },
          // 6: left spine with subtle organic inward tension
          {
            cp1: { x: 207, y: 444 },
            cp2: { x: 207, y: 356 },
            end: { x: 200, y: 280 },
          },
        ],
      },
      // Upper counter: organic teardrop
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
      // Lower counter: wider asymmetric teardrop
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
    featuredHandles: [
      { subpathIndex: 0, segmentIndex: 0, kind: "cp2" },
      { subpathIndex: 0, segmentIndex: 3, kind: "cp2" },
      { subpathIndex: 0, segmentIndex: 1, kind: "end" },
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
          // 0: flat architectural top bar
          {
            cp1: { x: 634, y: 280 },
            cp2: { x: 696, y: 280 },
            end: { x: 740, y: 280 },
          },
          // 1: top-right entry into S-ribbon
          {
            cp1: { x: 740, y: 294 },
            cp2: { x: 740, y: 306 },
            end: { x: 740, y: 316 },
          },
          // 2: taut sweeping S-curve ribbon (right edge)
          {
            cp1: { x: 740, y: 402 },
            cp2: { x: 632, y: 398 },
            end: { x: 632, y: 482 },
          },
          // 3: filleted sweep into bottom bar
          {
            cp1: { x: 668, y: 486 },
            cp2: { x: 708, y: 484 },
            end: { x: 740, y: 476 },
          },
          // 4: bottom-right terminal
          {
            cp1: { x: 740, y: 492 },
            cp2: { x: 740, y: 508 },
            end: { x: 740, y: 520 },
          },
          // 5: flat architectural baseline
          {
            cp1: { x: 686, y: 520 },
            cp2: { x: 624, y: 520 },
            end: { x: 580, y: 520 },
          },
          // 6: bottom-left entry into S-ribbon
          {
            cp1: { x: 580, y: 506 },
            cp2: { x: 580, y: 494 },
            end: { x: 580, y: 484 },
          },
          // 7: taut sweeping S-curve ribbon (left edge)
          {
            cp1: { x: 580, y: 398 },
            cp2: { x: 688, y: 402 },
            end: { x: 688, y: 318 },
          },
          // 8: filleted sweep into top bar
          {
            cp1: { x: 652, y: 314 },
            cp2: { x: 612, y: 316 },
            end: { x: 580, y: 324 },
          },
          // 9: top-left terminal
          {
            cp1: { x: 580, y: 308 },
            cp2: { x: 580, y: 292 },
            end: { x: 580, y: 280 },
          },
        ],
      },
    ],
    featuredHandles: [
      { subpathIndex: 0, segmentIndex: 2, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 2, kind: "cp2" },
      { subpathIndex: 0, segmentIndex: 7, kind: "cp1" },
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
          // 0: flared top terminal
          {
            cp1: { x: 804, y: 280 },
            cp2: { x: 826, y: 280 },
            end: { x: 848, y: 280 },
          },
          // 1: top-right concave flare into stem
          {
            cp1: { x: 848, y: 298 },
            cp2: { x: 835, y: 306 },
            end: { x: 833, y: 328 },
          },
          // 2: right organic waist taper
          {
            cp1: { x: 825, y: 374 },
            cp2: { x: 825, y: 426 },
            end: { x: 833, y: 472 },
          },
          // 3: bottom-right concave flare to baseline
          {
            cp1: { x: 835, y: 494 },
            cp2: { x: 848, y: 502 },
            end: { x: 848, y: 520 },
          },
          // 4: flared bottom terminal
          {
            cp1: { x: 826, y: 520 },
            cp2: { x: 804, y: 520 },
            end: { x: 782, y: 520 },
          },
          // 5: bottom-left concave flare
          {
            cp1: { x: 782, y: 502 },
            cp2: { x: 795, y: 494 },
            end: { x: 797, y: 472 },
          },
          // 6: left organic waist taper
          {
            cp1: { x: 805, y: 426 },
            cp2: { x: 805, y: 374 },
            end: { x: 797, y: 328 },
          },
          // 7: top-left concave flare
          {
            cp1: { x: 795, y: 306 },
            cp2: { x: 782, y: 298 },
            end: { x: 782, y: 280 },
          },
        ],
      },
    ],
    featuredHandles: [
      { subpathIndex: 0, segmentIndex: 2, kind: "cp1" },
      { subpathIndex: 0, segmentIndex: 6, kind: "cp2" },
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
      // Outer contour (10 segments)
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
      // Bowl counter (4 segments)
      polygonSubpath([
        { x: 1110, y: 316 },
        { x: 1182, y: 316 },
        { x: 1182, y: 378 },
        { x: 1110, y: 378 },
      ]),
    ],
    refined: [
      // Outer contour: swollen organic bowl + graceful tapered kick leg
      {
        start: { x: 1070, y: 280 },
        segments: [
          // 0: swollen bowl top arch
          {
            cp1: { x: 1166, y: 280 },
            cp2: { x: 1228, y: 294 },
            end: { x: 1228, y: 346 },
          },
          // 1: swollen bowl lower arch sweeping into leg junction
          {
            cp1: { x: 1228, y: 394 },
            cp2: { x: 1202, y: 412 },
            end: { x: 1172, y: 414 },
          },
          // 2: tight inflection into kick leg
          {
            cp1: { x: 1168, y: 414 },
            cp2: { x: 1166, y: 416 },
            end: { x: 1170, y: 418 },
          },
          // 3: weighted sweeping outer kick leg tapering to baseline
          {
            cp1: { x: 1212, y: 438 },
            cp2: { x: 1216, y: 498 },
            end: { x: 1244, y: 520 },
          },
          // 4: clean tapered baseline foot
          {
            cp1: { x: 1226, y: 520 },
            cp2: { x: 1210, y: 520 },
            end: { x: 1196, y: 520 },
          },
          // 5: graceful concave inner kick leg
          {
            cp1: { x: 1176, y: 492 },
            cp2: { x: 1162, y: 434 },
            end: { x: 1126, y: 418 },
          },
          // 6: filleted inner junction
          {
            cp1: { x: 1118, y: 416 },
            cp2: { x: 1110, y: 418 },
            end: { x: 1110, y: 426 },
          },
          // 7: left inner stem
          {
            cp1: { x: 1110, y: 458 },
            cp2: { x: 1110, y: 492 },
            end: { x: 1110, y: 520 },
          },
          // 8: left foot baseline
          {
            cp1: { x: 1094, y: 520 },
            cp2: { x: 1082, y: 520 },
            end: { x: 1070, y: 520 },
          },
          // 9: left spine with subtle inward tension
          {
            cp1: { x: 1077, y: 444 },
            cp2: { x: 1077, y: 356 },
            end: { x: 1070, y: 280 },
          },
        ],
      },
      // Bowl counter: teardrop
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
    featuredHandles: [
      { subpathIndex: 0, segmentIndex: 0, kind: "cp2" },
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

/** Numerically interpolates every anchor and cubic control handle of a glyph for t ∈ [0, 1] */
export function interpolateGlyph(
  glyph: GlyphDefinition,
  t: number
): ClosedSubpath[] {
  const clamped = Math.max(0, Math.min(1, t));
  return glyph.raw.map((rawSub, sIdx) => {
    const refSub = glyph.refined[sIdx];
    return {
      start: lerpPoint(rawSub.start, refSub.start, clamped),
      segments: rawSub.segments.map((rawSeg, segIdx) => {
        const refSeg = refSub.segments[segIdx];
        return {
          cp1: lerpPoint(rawSeg.cp1, refSeg.cp1, clamped),
          cp2: lerpPoint(rawSeg.cp2, refSeg.cp2, clamped),
          end: lerpPoint(rawSeg.end, refSeg.end, clamped),
        };
      }),
    };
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
