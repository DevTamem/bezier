"use client";

import {
  type ClosedSubpath,
  type Point,
  lerp,
  subpathsToSvgD,
} from "@/data/glyphs";
import {
  LOGO_CUBIC,
  LOGO_LINEAR,
  LOGO_QUADRATIC,
  interpolateLogoSubpath,
  mapLogoSubpathToScreen,
  scaleSubpathX,
} from "@/data/logoMark";
import { type CursorTool, cubicBezier, rangeProgress } from "@/data/timeline";

interface Act2LogoProps {
  /** Normalized Act 2 progress (0..1), active when global progress >= 0.682 */
  progress: number;
  active: boolean;
  viewport: {
    width: number;
    height: number;
  };
}

const EASE_DESCEND = cubicBezier(0.22, 1, 0.36, 1);
const EASE_SCULPT = cubicBezier(0.16, 1, 0.3, 1);
const EASE_ARC = cubicBezier(0.76, 0, 0.24, 1);

const GIANT_SCALE = 2.8;

function pad4(n: number): string {
  return Math.max(0, Math.round(n)).toString().padStart(4, "0");
}

function isZeroLength(ax: number, ay: number, bx: number, by: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy < 0.5;
}

function evalPerpArc(
  from: Point,
  to: Point,
  arcSign: 1 | -1,
  bulgeFactor: number,
  u: number
): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return to;

  const nx = -dy / dist;
  const ny = dx / dist;
  const bulge = Math.min(180, dist * bulgeFactor) * arcSign;
  const ctrlX = (from.x + to.x) * 0.5 + nx * bulge;
  const ctrlY = (from.y + to.y) * 0.5 + ny * bulge;

  const inv = 1 - u;
  return {
    x: inv * inv * from.x + 2 * inv * u * ctrlX + u * u * to.x,
    y: inv * inv * from.y + 2 * inv * u * ctrlY + u * u * to.y,
  };
}

function Act2CursorSvg({
  scale,
  tool,
  gripping,
}: {
  scale: number;
  tool: CursorTool;
  gripping: boolean;
}) {
  const w = 16 * scale;
  const h = 18 * scale;

  if (tool === "pen") {
    return (
      <svg
        width={18 * scale}
        height={18 * scale}
        viewBox="0 0 18 18"
        fill="none"
        className="block overflow-visible"
      >
        <path
          d="M0 0 L12 5 L8.5 8.5 L14 14 L12 16 L6.5 10.5 L5 12 Z"
          fill={gripping ? "#FFFFFF" : "none"}
          stroke="#FFFFFF"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  if (tool === "direct") {
    return (
      <svg
        width={w}
        height={h}
        viewBox="0 0 16 18"
        fill="none"
        className="block overflow-visible"
      >
        <path
          d="M0 0 L0 15.5 L4.2 11.8 L7.4 17.2 L9.4 16.1 L6.2 10.8 L11.8 10.8 Z"
          fill={gripping ? "#FFFFFF" : "none"}
          stroke="#FFFFFF"
          strokeWidth={1}
          strokeLinejoin="miter"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 16 18"
      fill="none"
      className="block overflow-visible"
    >
      <path
        d="M0 0 L0 15 L4.2 11.4 L10.8 11.4 Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={1}
        strokeLinejoin="miter"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

interface MiniCursor {
  id: "C01" | "C02" | "C03";
  x: number;
  y: number;
  tool: CursorTool;
  gripping: boolean;
  telemetry?: string;
}

export function Act2Logo({ progress: a, active, viewport }: Act2LogoProps) {
  if (!active) return null;

  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const cx = w / 2;
  const cy = h / 2;

  // Responsive emblem framing (~36% of viewport height on desktop, safely clamped on narrow screens)
  const markSize = Math.min(w * 0.62, h * 0.36);
  const originX = cx - markSize / 2;
  const originY = cy - markSize / 2;

  // 1. Compute live interpolated logo subpath (in 200x200 space -> mapped to screen pixels)
  const showShape = a >= 0.12;
  const showConstruction = a >= 0.12 && a < 0.76;
  const showHandles = a >= 0.22 && a < 0.76;

  let logoSubpath: ClosedSubpath = LOGO_LINEAR;

  if (a < 0.22) {
    const draftT = EASE_SCULPT(rangeProgress(a, 0.12, 0.22));
    logoSubpath = scaleSubpathX(LOGO_LINEAR, Math.max(0.001, draftT));
  } else if (a < 0.46) {
    const quadT = EASE_DESCEND(rangeProgress(a, 0.22, 0.46));
    logoSubpath = interpolateLogoSubpath(LOGO_LINEAR, LOGO_QUADRATIC, quadT);
  } else if (a < 0.76) {
    // Staggered AE-style pull from Quadratic -> Cubic Tension Ribbon
    const leftT = EASE_SCULPT(rangeProgress(a, 0.51, 0.72));
    const midT = EASE_SCULPT(rangeProgress(a, 0.54, 0.74));
    const rightT = EASE_SCULPT(rangeProgress(a, 0.56, 0.76));
    logoSubpath = interpolateLogoSubpath(LOGO_QUADRATIC, LOGO_CUBIC, [
      leftT, // seg 0: left outer crest
      rightT, // seg 1: right inner trough
      rightT, // seg 2: right terminal
      rightT, // seg 3: right outer trough
      leftT, // seg 4: left inner crest
      midT, // seg 5: left terminal
    ]);
  } else {
    logoSubpath = LOGO_CUBIC;
  }

  const screenSub = mapLogoSubpathToScreen(
    logoSubpath,
    originX,
    originY,
    markSize
  );
  const pathD = subpathsToSvgD([screenSub]);

  // Reference screen points for cursor arcs & 1:1 drag locks
  const linearScreen = mapLogoSubpathToScreen(
    LOGO_LINEAR,
    originX,
    originY,
    markSize
  );
  const quadScreen = mapLogoSubpathToScreen(
    LOGO_QUADRATIC,
    originX,
    originY,
    markSize
  );

  // Key live anchor/handle points on screenSub
  const liveLT = screenSub.start;
  const liveMT = screenSub.segments[0].end;
  const liveRT = screenSub.segments[1].end;
  const liveLeftCp1 = screenSub.segments[0].cp1;
  const liveRightCp1 = screenSub.segments[3].cp1;

  // 2. Giant cursor descent (0.00 -> 0.09, hard cut off at a = 0.09)
  const showGiant = a < 0.09;
  const descendT = EASE_DESCEND(rangeProgress(a, 0.0, 0.09));
  const giantY = lerp(0, cy, descendT);

  // 3. Split reticle flash at viewport center (0.09 -> 0.13)
  const showReticle = a >= 0.09 && a < 0.13;
  const reticleRaw = rangeProgress(a, 0.09, 0.13);
  const reticleEase = EASE_SCULPT(reticleRaw);
  const reticleSize = lerp(8, 48, reticleEase);
  const reticleHalf = reticleSize / 2;
  const reticleOpacity = 1 - reticleRaw;

  // 4. Three tiny anonymous cursors (C01, C02, C03) from a = 0.09 -> 0.86
  const cursors: MiniCursor[] = [];
  const showSplitTriangle = a >= 0.09 && a < 0.14;

  // Gripped anchor indices (0=MT, 1=RT, 2=RB, 3=MB, 4=LB, 5=LT)
  const grippedAnchors = new Set<number>();
  const grippedHandles = new Set<string>();

  if (a >= 0.09 && a <= 0.86) {
    const centerPt = { x: cx, y: cy };
    const linearLeftDraftStart = { x: cx - 4, y: linearScreen.start.y };
    const linearRightDraftStart = { x: cx + 4, y: linearScreen.segments[1].end.y };
    const linearMidTop = linearScreen.segments[0].end;

    if (a < 0.12) {
      // Split & arc outward from center to draft starting points
      const u = EASE_ARC(rangeProgress(a, 0.09, 0.12));
      const p1 = evalPerpArc(centerPt, linearLeftDraftStart, -1, 0.45, u);
      const p2 = evalPerpArc(centerPt, linearMidTop, 1, 0.35, u);
      const p3 = evalPerpArc(centerPt, linearRightDraftStart, 1, 0.45, u);
      cursors.push(
        { id: "C01", x: p1.x, y: p1.y, tool: u > 0.7 ? "direct" : "move", gripping: false },
        { id: "C02", x: p2.x, y: p2.y, tool: "move", gripping: false },
        { id: "C03", x: p3.x, y: p3.y, tool: u > 0.7 ? "direct" : "move", gripping: false }
      );
    } else if (a < 0.22) {
      // Draft the Linear bar outward from center (C01 pulls left, C03 pulls right, C02 hovers MT)
      const u = EASE_ARC(rangeProgress(a, 0.12, 0.22));
      const c2Pos = evalPerpArc(
        { x: cx, y: linearMidTop.y - 26 },
        linearMidTop,
        1,
        0.2,
        u
      );
      grippedAnchors.add(5); // LT
      grippedAnchors.add(1); // RT
      cursors.push(
        {
          id: "C01",
          x: liveLT.x,
          y: liveLT.y,
          tool: "direct",
          gripping: true,
          telemetry: `ORD:01  W:${pad4(liveRT.x - liveLT.x)}`,
        },
        { id: "C02", x: c2Pos.x, y: c2Pos.y, tool: u > 0.75 ? "direct" : "move", gripping: false },
        { id: "C03", x: liveRT.x, y: liveRT.y, tool: "direct", gripping: true }
      );
    } else if (a < 0.46) {
      // Linear -> Quadratic: C02 drags MT upward into arch while C01 & C03 anchor LT/RT
      grippedAnchors.add(0); // MT
      grippedAnchors.add(5); // LT
      grippedAnchors.add(1); // RT
      const quadPct = Math.round(rangeProgress(a, 0.22, 0.46) * 100);
      cursors.push(
        { id: "C01", x: liveLT.x, y: liveLT.y, tool: "direct", gripping: true },
        {
          id: "C02",
          x: liveMT.x,
          y: liveMT.y,
          tool: "direct",
          gripping: true,
          telemetry: `ORD:02  Y:${pad4(logoSubpath.segments[0].end.y)}  ARC:${quadPct}%`,
        },
        { id: "C03", x: liveRT.x, y: liveRT.y, tool: "direct", gripping: true }
      );
    } else if (a < 0.51) {
      // Curved relay arc from Quadratic anchors to Cubic S-curve control handles
      const u = EASE_ARC(rangeProgress(a, 0.46, 0.51));
      const p1 = evalPerpArc(
        quadScreen.start,
        quadScreen.segments[0].cp1,
        -1,
        0.32,
        u
      );
      const p2 = quadScreen.segments[0].end;
      const p3 = evalPerpArc(
        quadScreen.segments[1].end,
        quadScreen.segments[3].cp1,
        1,
        0.32,
        u
      );
      cursors.push(
        { id: "C01", x: p1.x, y: p1.y, tool: u > 0.72 ? "direct" : "move", gripping: false },
        { id: "C02", x: p2.x, y: p2.y, tool: "pen", gripping: false },
        { id: "C03", x: p3.x, y: p3.y, tool: u > 0.72 ? "direct" : "move", gripping: false }
      );
    } else if (a < 0.76) {
      // Quadratic -> Cubic: staggered S-curve pull into final Tension Ribbon
      const c1Grip = a >= 0.51 && a <= 0.72;
      const c2Grip = a >= 0.54 && a <= 0.74;
      const c3Grip = a >= 0.56 && a <= 0.76;

      if (c1Grip) {
        grippedHandles.add("0-cp1");
        grippedAnchors.add(5);
      }
      if (c2Grip) {
        grippedAnchors.add(0);
      }
      if (c3Grip) {
        grippedHandles.add("3-cp1");
        grippedAnchors.add(2);
      }

      cursors.push(
        {
          id: "C01",
          x: liveLeftCp1.x,
          y: liveLeftCp1.y,
          tool: "direct",
          gripping: c1Grip,
          telemetry: `ORD:03  X:${pad4(logoSubpath.segments[0].cp1.x)} Y:${pad4(logoSubpath.segments[0].cp1.y)}`,
        },
        {
          id: "C02",
          x: liveMT.x,
          y: liveMT.y,
          tool: "pen",
          gripping: c2Grip,
        },
        {
          id: "C03",
          x: liveRightCp1.x,
          y: liveRightCp1.y,
          tool: "direct",
          gripping: c3Grip,
        }
      );
    } else {
      // Release & glide cleanly off-screen along smooth staggered curved arcs (0.76 -> 0.86)
      const u1 = EASE_ARC(rangeProgress(a, 0.76, 0.845));
      const u2 = EASE_ARC(rangeProgress(a, 0.772, 0.852));
      const u3 = EASE_ARC(rangeProgress(a, 0.782, 0.86));

      const cubicScreen = mapLogoSubpathToScreen(
        LOGO_CUBIC,
        originX,
        originY,
        markSize
      );
      const p1 = evalPerpArc(
        cubicScreen.segments[0].cp1,
        { x: -64, y: originY - 120 },
        -1,
        0.24,
        u1
      );
      const p2 = evalPerpArc(
        cubicScreen.segments[0].end,
        { x: cx + 140, y: -64 },
        1,
        0.22,
        u2
      );
      const p3 = evalPerpArc(
        cubicScreen.segments[3].cp1,
        { x: w + 64, y: originY + markSize + 120 },
        1,
        0.24,
        u3
      );

      if (u1 < 0.995) {
        cursors.push({ id: "C01", x: p1.x, y: p1.y, tool: "move", gripping: false });
      }
      if (u2 < 0.995) {
        cursors.push({ id: "C02", x: p2.x, y: p2.y, tool: "move", gripping: false });
      }
      if (u3 < 0.995) {
        cursors.push({ id: "C03", x: p3.x, y: p3.y, tool: "move", gripping: false });
      }
    }
  }

  // 5. Bottom-to-top solid #000000 wash fill (0.78 -> 0.88)
  const washFill = EASE_SCULPT(rangeProgress(a, 0.78, 0.88));
  const clipPad = 12;
  const clipTotalH = markSize + clipPad * 2;
  const clipBottom = originY + markSize + clipPad;
  const clipRectH = clipTotalH * washFill;
  const clipRectY = clipBottom - clipRectH;

  // 6. Settle caption (0.88 -> 1.00)
  const showCaption = a >= 0.88;
  const captionReveal = rangeProgress(a, 0.88, 0.93);

  return (
    <>
      {/* Layer 1: Black Tension Ribbon Wireframe, Construction Box & Bottom-Up Solid Wash Fill */}
      <div
        className="pointer-events-none fixed inset-0 z-25 overflow-hidden"
        aria-hidden="true"
      >
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="block h-full w-full"
          preserveAspectRatio="none"
        >
          <defs>
            <clipPath id="act2-mark-wash-clip">
              <rect
                x={originX - clipPad}
                y={clipRectY}
                width={markSize + clipPad * 2}
                height={clipRectH}
              />
            </clipPath>
          </defs>

          {/* Faint 1px square construction bounding box during sculpting (hard cut off at 0.76) */}
          {showConstruction && (
            <g>
              <rect
                x={originX}
                y={originY}
                width={markSize}
                height={markSize}
                fill="none"
                stroke="rgba(0, 0, 0, 0.12)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              {/* Faint center crosshair inside construction frame */}
              <line
                x1={cx - 8}
                y1={cy}
                x2={cx + 8}
                y2={cy}
                stroke="rgba(0, 0, 0, 0.14)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx}
                y1={cy - 8}
                x2={cx}
                y2={cy + 8}
                stroke="rgba(0, 0, 0, 0.14)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              {/* Corner registration ticks */}
              {[
                [originX, originY, 1, 1],
                [originX + markSize, originY, -1, 1],
                [originX, originY + markSize, 1, -1],
                [originX + markSize, originY + markSize, -1, -1],
              ].map(([tx, ty, dx, dy], idx) => (
                <path
                  key={`b-tick-${idx}`}
                  d={`M ${tx} ${ty + dy * 8} L ${tx} ${ty} L ${tx + dx * 8} ${ty}`}
                  fill="none"
                  stroke="rgba(0, 0, 0, 0.35)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          )}

          {/* Solid #000000 wash fill clipped bottom -> top */}
          {showShape && washFill > 0 && (
            <path
              d={pathD}
              fill="#000000"
              stroke="none"
              clipPath="url(#act2-mark-wash-clip)"
            />
          )}

          {/* Crisp 1px hollow black wireframe contour */}
          {showShape && (
            <path
              d={pathD}
              fill="none"
              stroke="#000000"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Settle Caption beneath the locked Tension Ribbon */}
        {showCaption && (
          <div
            className="fixed left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.38em] text-black sm:text-xs"
            style={{
              top: `${Math.min(h - 56, originY + markSize + 36)}px`,
              opacity: captionReveal > 0.2 ? 1 : 0,
            }}
          >
            MARK_01 — TENSION RIBBON
          </div>
        )}
      </div>

      {/* Layer 2: Difference-Blended Reticle, Live Tangent Handles, Anchors & Cursors */}
      <div
        className="pointer-events-none fixed inset-0 z-35 overflow-hidden"
        style={{ mixBlendMode: "difference" }}
        aria-hidden="true"
      >
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="block h-full w-full"
          preserveAspectRatio="none"
        >
          {/* Crisp 1px expanding square reticle flash on Giant -> 3 split */}
          {showReticle && reticleOpacity > 0.01 && (
            <g
              stroke={`rgba(255, 255, 255, ${reticleOpacity.toFixed(3)})`}
              strokeWidth={1}
              fill="none"
            >
              <rect
                x={cx - reticleHalf}
                y={cy - reticleHalf}
                width={reticleSize}
                height={reticleSize}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx - reticleHalf - 8}
                y1={cy}
                x2={cx - reticleHalf}
                y2={cy}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx + reticleHalf}
                y1={cy}
                x2={cx + reticleHalf + 8}
                y2={cy}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx}
                y1={cy - reticleHalf - 8}
                x2={cx}
                y2={cy - reticleHalf}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx}
                y1={cy + reticleHalf}
                x2={cx}
                y2={cy + reticleHalf + 8}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}

          {/* Brief expanding 1px triangle linking C01 <-> C02 <-> C03 after split */}
          {showSplitTriangle && cursors.length === 3 && (
            <polygon
              points={cursors
                .map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`)
                .join(" ")}
              fill="none"
              stroke="rgba(255, 255, 255, 0.22)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Live Bézier Tangent Handles & Anchor Points (hard cut off at a = 0.76) */}
          {showHandles && (
            <g>
              {screenSub.segments.map((seg, segIdx) => {
                const prevAnchor =
                  segIdx === 0
                    ? screenSub.start
                    : screenSub.segments[segIdx - 1].end;
                const showCp1 = !isZeroLength(
                  prevAnchor.x,
                  prevAnchor.y,
                  seg.cp1.x,
                  seg.cp1.y
                );
                const showCp2 = !isZeroLength(
                  seg.end.x,
                  seg.end.y,
                  seg.cp2.x,
                  seg.cp2.y
                );
                const cp1Grip = grippedHandles.has(`${segIdx}-cp1`);
                const cp2Grip = grippedHandles.has(`${segIdx}-cp2`);

                return (
                  <g key={`h-seg-${segIdx}`}>
                    {showCp1 && (
                      <>
                        <line
                          x1={prevAnchor.x}
                          y1={prevAnchor.y}
                          x2={seg.cp1.x}
                          y2={seg.cp1.y}
                          stroke={
                            cp1Grip ? "#FFFFFF" : "rgba(255, 255, 255, 0.4)"
                          }
                          strokeWidth={1}
                          vectorEffect="non-scaling-stroke"
                        />
                        <circle
                          cx={seg.cp1.x}
                          cy={seg.cp1.y}
                          r={3}
                          fill={cp1Grip ? "#FFFFFF" : "none"}
                          stroke="#FFFFFF"
                          strokeWidth={1}
                          vectorEffect="non-scaling-stroke"
                        />
                      </>
                    )}
                    {showCp2 && (
                      <>
                        <line
                          x1={seg.end.x}
                          y1={seg.end.y}
                          x2={seg.cp2.x}
                          y2={seg.cp2.y}
                          stroke={
                            cp2Grip ? "#FFFFFF" : "rgba(255, 255, 255, 0.4)"
                          }
                          strokeWidth={1}
                          vectorEffect="non-scaling-stroke"
                        />
                        <circle
                          cx={seg.cp2.x}
                          cy={seg.cp2.y}
                          r={3}
                          fill={cp2Grip ? "#FFFFFF" : "none"}
                          stroke="#FFFFFF"
                          strokeWidth={1}
                          vectorEffect="non-scaling-stroke"
                        />
                      </>
                    )}
                  </g>
                );
              })}

              {/* 6 Anchor Squares (hollow -> solid immediately when gripped) */}
              {screenSub.segments.map((seg, segIdx) => {
                const isGripped = grippedAnchors.has(segIdx);
                return (
                  <rect
                    key={`a-anc-${segIdx}`}
                    x={seg.end.x - 3}
                    y={seg.end.y - 3}
                    width={6}
                    height={6}
                    fill={isGripped ? "#FFFFFF" : "none"}
                    stroke="#FFFFFF"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </g>
          )}
        </svg>

        {/* Giant Cursor descending from (w/2, 0) -> (w/2, h/2) before splitting */}
        {showGiant && (
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate3d(${cx.toFixed(2)}px, ${giantY.toFixed(2)}px, 0)`,
            }}
          >
            <Act2CursorSvg scale={GIANT_SCALE} tool="move" gripping={false} />
          </div>
        )}

        {/* 3 Tiny Anonymous Cursors (C01, C02, C03) + Live Telemetry */}
        {cursors.map((c) => (
          <div
            key={c.id}
            className="absolute left-0 top-0"
            style={{
              transform: `translate3d(${c.x.toFixed(2)}px, ${c.y.toFixed(2)}px, 0)`,
            }}
          >
            <div
              style={{
                transform: c.gripping ? "scale(0.92)" : "scale(1)",
                transformOrigin: "0 0",
              }}
            >
              <Act2CursorSvg scale={1} tool={c.tool} gripping={c.gripping} />
            </div>

            {c.telemetry && (
              <div className="ml-4 mt-1.5 whitespace-nowrap font-mono text-[10px] tracking-[0.08em] text-white/90">
                {c.telemetry}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
