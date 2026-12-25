"use client";

import { type ClosedSubpath, type Point, subpathsToSvgD } from "@/data/glyphs";
import {
  LOGO_CUBIC,
  LOGO_LINEAR,
  LOGO_QUADRATIC,
  interpolateLogoSubpath,
  mapLogoSubpathToScreen,
} from "@/data/logoMark";
import { type CursorTool, cubicBezier, rangeProgress } from "@/data/timeline";

interface Act3LogoProps {
  /** Normalized Act 3 progress (0..1), active once Act 2 black inversion finishes */
  progress: number;
  /** Normalized Outro progress (0..1) for draining and collapsing the ribbon cleanly */
  outroProgress: number;
  active: boolean;
  viewport: {
    width: number;
    height: number;
  };
}

const EASE_ARCH = cubicBezier(0.22, 1, 0.36, 1);
const EASE_SCULPT = cubicBezier(0.16, 1, 0.3, 1);
const EASE_ARC = cubicBezier(0.76, 0, 0.24, 1);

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

function Act3CursorSvg({
  tool,
  gripping,
}: {
  tool: CursorTool;
  gripping: boolean;
}) {
  if (tool === "pen") {
    return (
      <svg
        width={18}
        height={18}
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
        width={16}
        height={18}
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
      width={16}
      height={18}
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

export function Act3Logo({
  progress: c,
  outroProgress: o,
  active,
  viewport,
}: Act3LogoProps) {
  // Hard cut off at o >= 0.48 once the ribbon has drained and collapsed into the center
  if (!active || o >= 0.48) return null;

  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const cx = w / 2;
  const cy = h / 2;

  // Responsive emblem framing (~36% of viewport height on desktop, identical to Act 2 handoff)
  const markSize = Math.min(w * 0.62, h * 0.36);
  const originX = cx - markSize / 2;
  const originY = cy - markSize / 2;

  const showConstruction = c < 0.72;
  const showHandles = c >= 0.04 && c < 0.72;

  // 1. Live interpolated subpath: starts directly from LOGO_LINEAR -> LOGO_QUADRATIC -> LOGO_CUBIC
  let logoSubpath: ClosedSubpath = LOGO_LINEAR;

  if (c < 0.06) {
    logoSubpath = LOGO_LINEAR;
  } else if (c < 0.36) {
    const quadT = EASE_ARCH(rangeProgress(c, 0.06, 0.36));
    logoSubpath = interpolateLogoSubpath(LOGO_LINEAR, LOGO_QUADRATIC, quadT);
  } else if (c < 0.72) {
    // Staggered AE-style pull from Quadratic -> Cubic Tension Ribbon
    const leftT = EASE_SCULPT(rangeProgress(c, 0.42, 0.68));
    const midT = EASE_SCULPT(rangeProgress(c, 0.45, 0.7));
    const rightT = EASE_SCULPT(rangeProgress(c, 0.48, 0.72));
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

  const quadScreen = mapLogoSubpathToScreen(
    LOGO_QUADRATIC,
    originX,
    originY,
    markSize
  );

  const liveLT = screenSub.start;
  const liveMT = screenSub.segments[0].end;
  const liveRT = screenSub.segments[1].end;
  const liveLeftCp1 = screenSub.segments[0].cp1;
  const liveRightCp1 = screenSub.segments[3].cp1;

  // 2. 3 Persistent Anonymous Cursors received directly from Act 2's linear bar handoff
  const cursors: MiniCursor[] = [];
  const grippedAnchors = new Set<number>();
  const grippedHandles = new Set<string>();

  if (c <= 0.86) {
    if (c < 0.06) {
      // Brief settled grip on the white Linear bar handed off from Act 2
      grippedAnchors.add(5);
      grippedAnchors.add(0);
      grippedAnchors.add(1);
      cursors.push(
        { id: "C01", x: liveLT.x, y: liveLT.y, tool: "direct", gripping: true },
        {
          id: "C02",
          x: liveMT.x,
          y: liveMT.y,
          tool: "direct",
          gripping: true,
          telemetry: `ORD:01  W:${pad4(liveRT.x - liveLT.x)}`,
        },
        { id: "C03", x: liveRT.x, y: liveRT.y, tool: "direct", gripping: true }
      );
    } else if (c < 0.36) {
      // Linear -> Quadratic: C02 drags MT upward into arch while C01 & C03 pin LT/RT
      grippedAnchors.add(0);
      grippedAnchors.add(5);
      grippedAnchors.add(1);
      const quadPct = Math.round(rangeProgress(c, 0.06, 0.36) * 100);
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
    } else if (c < 0.42) {
      // Curved relay arc from Quadratic anchors to Cubic S-curve control handles
      const u = EASE_ARC(rangeProgress(c, 0.36, 0.42));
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
    } else if (c < 0.72) {
      // Quadratic -> Cubic: staggered S-curve pull into final Tension Ribbon
      const c1Grip = c >= 0.42 && c <= 0.68;
      const c2Grip = c >= 0.45 && c <= 0.7;
      const c3Grip = c >= 0.48 && c <= 0.72;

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
      // Release & glide cleanly off-screen along staggered curved arcs (0.72 -> 0.86)
      const u1 = EASE_ARC(rangeProgress(c, 0.72, 0.835));
      const u2 = EASE_ARC(rangeProgress(c, 0.735, 0.848));
      const u3 = EASE_ARC(rangeProgress(c, 0.748, 0.86));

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

  // 3. Bottom-to-top solid #FFFFFF wash fill (0.74 -> 0.86), reversing cleanly during Outro (0.22 -> 0.44)
  const washIn = EASE_SCULPT(rangeProgress(c, 0.74, 0.86));
  const washDrain = EASE_ARC(rangeProgress(o, 0.22, 0.44));
  const washFill = Math.max(0, washIn * (1 - washDrain));
  const clipPad = 12;
  const clipTotalH = markSize + clipPad * 2;
  const clipBottom = originY + markSize + clipPad;
  const clipRectH = clipTotalH * washFill;
  const clipRectY = clipBottom - clipRectH;

  // Wireframe stroke retract during Outro (0.34 -> 0.48)
  const strokeRetract = EASE_ARC(rangeProgress(o, 0.34, 0.48));

  // 4. Settle caption (0.86 -> 1.00, hard cut off at o = 0.22)
  const showCaption = c >= 0.86 && o < 0.22;
  const captionReveal = rangeProgress(c, 0.86, 0.92);

  return (
    <>
      {/* Layer 1: White Tension Ribbon Wireframe, Construction Box & Bottom-Up Solid #FFFFFF Wash Fill */}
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
            <clipPath id="act3-mark-wash-clip">
              <rect
                x={originX - clipPad}
                y={clipRectY}
                width={markSize + clipPad * 2}
                height={clipRectH}
              />
            </clipPath>
          </defs>

          {/* Faint 1px white construction bounding box during sculpting (hard cut off at 0.72) */}
          {showConstruction && (
            <g>
              <rect
                x={originX}
                y={originY}
                width={markSize}
                height={markSize}
                fill="none"
                stroke="rgba(255, 255, 255, 0.14)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx - 8}
                y1={cy}
                x2={cx + 8}
                y2={cy}
                stroke="rgba(255, 255, 255, 0.16)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx}
                y1={cy - 8}
                x2={cx}
                y2={cy + 8}
                stroke="rgba(255, 255, 255, 0.16)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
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
                  stroke="rgba(255, 255, 255, 0.38)"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          )}

          {/* Solid #FFFFFF wash fill clipped bottom -> top */}
          {washFill > 0 && (
            <path
              d={pathD}
              fill="#FFFFFF"
              stroke="none"
              clipPath="url(#act3-mark-wash-clip)"
            />
          )}

          {/* Crisp 1px hollow white wireframe contour (retracts cleanly during Outro 0.34 -> 0.48) */}
          <path
            d={pathD}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pathLength={1}
            strokeDasharray={strokeRetract > 0.001 ? 1 : undefined}
            strokeDashoffset={strokeRetract > 0.001 ? strokeRetract : undefined}
          />
        </svg>

        {/* Settle Caption beneath the locked Tension Ribbon */}
        {showCaption && (
          <div
            className="fixed left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.38em] text-white sm:text-xs"
            style={{
              top: `${Math.min(h - 56, originY + markSize + 36)}px`,
              opacity: captionReveal > 0.2 ? 1 : 0,
            }}
          >
            MARK_01 — TENSION RIBBON
          </div>
        )}
      </div>

      {/* Layer 2: Difference-Blended Tangent Handles, Anchors & 3 Cursors */}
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
                  <g key={`h3-seg-${segIdx}`}>
                    {showCp1 && (
                      <>
                        <line
                          x1={prevAnchor.x}
                          y1={prevAnchor.y}
                          x2={seg.cp1.x}
                          y2={seg.cp1.y}
                          stroke={
                            cp1Grip ? "#FFFFFF" : "rgba(255, 255, 255, 0.45)"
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
                            cp2Grip ? "#FFFFFF" : "rgba(255, 255, 255, 0.45)"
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
                    key={`a3-anc-${segIdx}`}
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

        {/* 3 Persistent Anonymous Cursors + Live Telemetry */}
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
              <Act3CursorSvg tool={c.tool} gripping={c.gripping} />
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
