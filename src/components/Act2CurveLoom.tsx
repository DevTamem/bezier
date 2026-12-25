"use client";

import { type Point, lerp, subpathsToSvgD } from "@/data/glyphs";
import { LOGO_LINEAR, mapLogoSubpathToScreen } from "@/data/logoMark";
import { type CursorTool, cubicBezier, rangeProgress } from "@/data/timeline";

interface Act2CurveLoomProps {
  /** Normalized Act 2 progress (0..1) */
  progress: number;
  /** True once global progress >= ACT2_START (stays true during Act 3 to keep the #000000 canvas underneath) */
  active: boolean;
  /** True once Act 3 has taken over the linear bar and C01/C02/C03 cursors */
  handedOffToAct3: boolean;
  viewport: {
    width: number;
    height: number;
  };
}

const EASE_DESCEND = cubicBezier(0.22, 1, 0.36, 1);
const EASE_WAVE = cubicBezier(0.22, 1, 0.36, 1);
const EASE_SCULPT = cubicBezier(0.16, 1, 0.3, 1);
const EASE_ARC = cubicBezier(0.76, 0, 0.24, 1);

const STRAND_COUNT = 16;
const GRID_STEP = 40;
const GIANT_SCALE = 2.8;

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

function LoomCursorSvg({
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

interface LoomCursor {
  id: "C01" | "C02" | "C03";
  x: number;
  y: number;
  tool: CursorTool;
  gripping: boolean;
  telemetry?: string;
}

export function Act2CurveLoom({
  progress: b,
  active,
  handedOffToAct3,
  viewport,
}: Act2CurveLoomProps) {
  if (!active) return null;

  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const cx = w / 2;
  const cy = h / 2;

  // Split-outward black inversion band (b = 0.84 -> 0.96, stays full-viewport through Act 3)
  const invertT = handedOffToAct3
    ? 1
    : EASE_SCULPT(rangeProgress(b, 0.84, 0.96));
  const showBlackBand = invertT > 0.001;
  const bandHalfH = (h / 2) * invertT;
  const bandY = cy - bandHalfH;
  const bandH = bandHalfH * 2;

  // Grid lines for the crisp Act 3 #000000 drafting sheet
  const gridVerticals: number[] = [];
  for (let x = GRID_STEP; x < w; x += GRID_STEP) {
    gridVerticals.push(x);
  }
  const gridHorizontals: number[] = [];
  for (let y = GRID_STEP; y < h; y += GRID_STEP) {
    gridHorizontals.push(y);
  }

  // Once Act 3 has taken over, Act2CurveLoom only keeps the #000000 canvas + 1px white grid alive
  if (handedOffToAct3) {
    return (
      <div
        className="pointer-events-none fixed inset-0 z-22 overflow-hidden bg-black"
        aria-hidden="true"
      >
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="block h-full w-full"
          preserveAspectRatio="none"
        >
          <g stroke="rgba(255, 255, 255, 0.05)" strokeWidth={1}>
            {gridVerticals.map((x) => (
              <line
                key={`bv-${x}`}
                x1={x}
                y1={0}
                x2={x}
                y2={h}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {gridHorizontals.map((y) => (
              <line
                key={`bh-${y}`}
                x1={0}
                y1={y}
                x2={w}
                y2={y}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        </svg>
      </div>
    );
  }

  // Shared Act 3 Tension Ribbon linear bar metrics for 100% seamless handoff at b = 0.86 -> 1.00
  const markSize = Math.min(w * 0.62, h * 0.36);
  const originX = cx - markSize / 2;
  const originY = cy - markSize / 2;
  const linearScreen = mapLogoSubpathToScreen(
    LOGO_LINEAR,
    originX,
    originY,
    markSize
  );
  const linearBarD = subpathsToSvgD([linearScreen]);
  const linearLT = linearScreen.start;
  const linearMT = linearScreen.segments[0].end;
  const linearRT = linearScreen.segments[1].end;

  // Loom horizontal & vertical span
  const loomLeftFull = w * 0.08;
  const loomRightFull = w * 0.92;
  const loomHeight = h * 0.48;

  // Master anchor X coordinates (left, center, right)
  const m1X = w * 0.28;
  const m2X = w * 0.5;
  const m3X = w * 0.72;

  // 1. Giant cursor descent (0.00 -> 0.08)
  const showGiant = b < 0.08;
  const descendT = EASE_DESCEND(rangeProgress(b, 0.0, 0.08));
  const giantY = lerp(0, cy, descendT);

  // 2. Split reticle flash at viewport center (0.08 -> 0.125)
  const showReticle = b >= 0.08 && b < 0.125;
  const reticleRaw = rangeProgress(b, 0.08, 0.125);
  const reticleEase = EASE_SCULPT(reticleRaw);
  const reticleSize = lerp(8, 48, reticleEase);
  const reticleHalf = reticleSize / 2;
  const reticleOpacity = 1 - reticleRaw;

  // 3. Master Wave Offsets (Beat A: 0.26 -> 0.48 | Beat B: 0.48 -> 0.72 | Collapse: 0.72 -> 0.86)
  // Staggered AE beats across the 3 master controllers
  const a1 = EASE_WAVE(rangeProgress(b, 0.26, 0.45));
  const a2 = EASE_WAVE(rangeProgress(b, 0.28, 0.47));
  const a3 = EASE_WAVE(rangeProgress(b, 0.3, 0.48));

  const b1 = EASE_WAVE(rangeProgress(b, 0.48, 0.68));
  const b2 = EASE_WAVE(rangeProgress(b, 0.5, 0.7));
  const b3 = EASE_WAVE(rangeProgress(b, 0.52, 0.72));

  const col1 = EASE_ARC(rangeProgress(b, 0.72, 0.845));
  const col2 = EASE_ARC(rangeProgress(b, 0.73, 0.855));
  const col3 = EASE_ARC(rangeProgress(b, 0.72, 0.845));

  // Vertical displacements of the 3 master handles
  const dy1Raw = lerp(lerp(0, -h * 0.19, a1), h * 0.21, b1);
  const dy2Raw = lerp(lerp(0, h * 0.16, a2), -h * 0.22, b2);
  const dy3Raw = lerp(lerp(0, -h * 0.14, a3), h * 0.18, b3);

  const masterDy1 = lerp(dy1Raw, 0, col1);
  const masterDy2 = lerp(dy2Raw, 0, col2);
  const masterDy3 = lerp(dy3Raw, 0, col3);

  // Tangent tilt angle for Beat B torsion
  const torsionTilt = lerp(lerp(0, 0.22, a2), -0.34, b2) * (1 - col2);
  const wavePhase = lerp(lerp(0, 1.4, a2), 3.6, b2);

  // 4. Build the 16 optical wave cubic Bézier strands (b ∈ [0.12, 0.86))
  const showStrands = b >= 0.12 && b < 0.86;
  const showLinearBar = b >= 0.86;
  const drawSpanT = EASE_SCULPT(rangeProgress(b, 0.12, 0.18));
  const collapseSpanT = EASE_ARC(rangeProgress(b, 0.74, 0.86));

  const strands: Array<{ d: string; opacity: number }> = [];

  if (showStrands) {
    const halfSpanInit = (loomRightFull - loomLeftFull) * 0.5 * drawSpanT;
    const xL = lerp(cx - halfSpanInit, linearLT.x, collapseSpanT);
    const xR = lerp(cx + halfSpanInit, linearRT.x, collapseSpanT);
    const spanW = xR - xL;

    for (let i = 0; i < STRAND_COUNT; i++) {
      const u = i / (STRAND_COUNT - 1); // 0..1
      const distFromCenter = Math.abs(u - 0.5) * 2; // 0 at center, 1 at outer edges

      // Staggered fan-out (center strands lead, outer strands follow)
      const fanStart = 0.16 + distFromCenter * 0.035;
      const fanEnd = fanStart + 0.065;
      const fanT = EASE_SCULPT(rangeProgress(b, fanStart, fanEnd));

      // Tight outer-to-inner shutter collapse (outer lines slam first)
      const slamStart = 0.72 + (1 - distFromCenter) * 0.03;
      const slamEnd = slamStart + 0.105;
      const slamT = EASE_ARC(rangeProgress(b, slamStart, slamEnd));

      const spreadFactor = fanT * (1 - slamT);
      const yBase = cy + (u - 0.5) * loomHeight * spreadFactor;

      // Optical topographic phase & amplitude modulation across the 16 strands
      const phaseOffset = (u - 0.5) * Math.PI * 1.45;
      const envelope = 0.42 + 0.78 * Math.sin(u * Math.PI);
      const harmonicL = Math.cos(phaseOffset + wavePhase * 0.7);
      const harmonicC = Math.cos(phaseOffset - wavePhase * 0.9);
      const harmonicR = Math.cos(phaseOffset + wavePhase * 0.85);

      const waveScale = (1 - slamT) * fanT;
      const offset1 = masterDy1 * envelope * (0.65 + 0.55 * harmonicL) * waveScale;
      const offset2 = masterDy2 * envelope * (0.65 + 0.55 * harmonicC) * waveScale;
      const offset3 = masterDy3 * envelope * (0.65 + 0.55 * harmonicR) * waveScale;

      // Midpoint & tangent handles for 2-segment smooth cubic Bézier strand
      const midX = xL + spanW * 0.5;
      const midY = yBase + offset2;
      const tiltOffset = spanW * 0.14 * torsionTilt * (0.6 + 0.6 * harmonicC) * waveScale;

      const cp1x = xL + spanW * 0.18;
      const cp1y = yBase + offset1;
      const cp2x = midX - spanW * 0.18;
      const cp2y = midY - tiltOffset;

      const cp3x = midX + spanW * 0.18;
      const cp3y = midY + tiltOffset;
      const cp4x = xR - spanW * 0.18;
      const cp4y = yBase + offset3;

      const d = [
        `M ${xL.toFixed(2)} ${yBase.toFixed(2)}`,
        `C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)} ${cp2x.toFixed(2)} ${cp2y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`,
        `C ${cp3x.toFixed(2)} ${cp3y.toFixed(2)} ${cp4x.toFixed(2)} ${cp4y.toFixed(2)} ${xR.toFixed(2)} ${yBase.toFixed(2)}`,
      ].join(" ");

      // Subtle monochrome depth gradient (0.25 at outer edges -> 1.0 at center)
      const baseOpacity = 0.25 + 0.75 * (1 - distFromCenter);
      const opacity = lerp(baseOpacity, 1, slamT);
      strands.push({ d, opacity });
    }
  }

  // 5. Master handle positions & 3 persistent cursors (C01, C02, C03) for b ∈ [0.08, 1.00]
  const showWaveHandles = b >= 0.26 && b < 0.86;
  const showSplitTriangle = b >= 0.08 && b < 0.14;
  const handleArmSpan = w * 0.095;
  const m1Pt = { x: m1X, y: cy + masterDy1 };
  const m2Pt = { x: m2X, y: cy + masterDy2 };
  const m3Pt = { x: m3X, y: cy + masterDy3 };

  const cursors: LoomCursor[] = [];
  if (b >= 0.08) {
    const centerPt = { x: cx, y: cy };

    if (b < 0.14) {
      // Split & arc outward to master x positions along y = h / 2
      const u = EASE_ARC(rangeProgress(b, 0.08, 0.14));
      const p1 = evalPerpArc(centerPt, { x: m1X, y: cy }, -1, 0.35, u);
      const p2 = { x: m2X, y: cy };
      const p3 = evalPerpArc(centerPt, { x: m3X, y: cy }, 1, 0.35, u);
      cursors.push(
        { id: "C01", x: p1.x, y: p1.y, tool: u > 0.75 ? "direct" : "move", gripping: false },
        { id: "C02", x: p2.x, y: p2.y, tool: "direct", gripping: false },
        { id: "C03", x: p3.x, y: p3.y, tool: u > 0.75 ? "direct" : "move", gripping: false }
      );
    } else if (b < 0.26) {
      // Positioned cleanly along the horizontal loom axis as 16 strands fan out
      cursors.push(
        { id: "C01", x: m1X, y: cy, tool: "direct", gripping: false },
        { id: "C02", x: m2X, y: cy, tool: "direct", gripping: false },
        { id: "C03", x: m3X, y: cy, tool: "direct", gripping: false }
      );
    } else if (b < 0.72) {
      // Active wave sculpting (Beat A & Beat B): locked 1:1 to master handles
      const ampDisplay = Math.round(-masterDy2);
      const ampSign = ampDisplay >= 0 ? "+" : "-";
      const ampStr = `${ampSign}${Math.abs(ampDisplay).toString().padStart(3, "0")}`;
      const phaseNorm = ((wavePhase % (Math.PI * 2)) / (Math.PI * 2)).toFixed(2);
      cursors.push(
        { id: "C01", x: m1Pt.x, y: m1Pt.y, tool: "direct", gripping: true },
        {
          id: "C02",
          x: m2Pt.x,
          y: m2Pt.y,
          tool: "pen",
          gripping: true,
          telemetry: `AMP: ${ampStr}  PHASE: ${phaseNorm}`,
        },
        { id: "C03", x: m3Pt.x, y: m3Pt.y, tool: "direct", gripping: true }
      );
    } else if (b < 0.86) {
      // Sweep inward along curved arcs onto the exact Act 3 linear bar anchors (LT, MT, RT)
      const u = EASE_ARC(rangeProgress(b, 0.72, 0.86));
      const p1 = evalPerpArc(m1Pt, linearLT, -1, 0.2, u);
      const p2 = evalPerpArc(m2Pt, linearMT, 1, 0.14, u);
      const p3 = evalPerpArc(m3Pt, linearRT, 1, 0.2, u);
      cursors.push(
        { id: "C01", x: p1.x, y: p1.y, tool: "direct", gripping: u < 0.65 },
        { id: "C02", x: p2.x, y: p2.y, tool: "direct", gripping: u < 0.65 },
        { id: "C03", x: p3.x, y: p3.y, tool: "direct", gripping: u < 0.65 }
      );
    } else {
      // Parked cleanly on LT, MT, RT during black inversion (0.86 -> 1.00) ready for zero-jump Act 3 handoff
      cursors.push(
        { id: "C01", x: linearLT.x, y: linearLT.y, tool: "direct", gripping: true },
        { id: "C02", x: linearMT.x, y: linearMT.y, tool: "direct", gripping: true },
        { id: "C03", x: linearRT.x, y: linearRT.y, tool: "direct", gripping: true }
      );
    }
  }

  return (
    <>
      {/* Layer A: Split-Outward #000000 Inversion Band + Clipped Subtle 1px White Structural Grid */}
      {showBlackBand && (
        <div
          className="pointer-events-none fixed inset-0 z-22 overflow-hidden"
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
              <clipPath id="act2-black-band-clip">
                <rect x={0} y={bandY} width={w} height={bandH} />
              </clipPath>
            </defs>

            <rect x={0} y={bandY} width={w} height={bandH} fill="#000000" />

            <g
              clipPath="url(#act2-black-band-clip)"
              stroke="rgba(255, 255, 255, 0.05)"
              strokeWidth={1}
            >
              {gridVerticals.map((x) => (
                <line
                  key={`inv-v-${x}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={h}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {gridHorizontals.map((y) => (
                <line
                  key={`inv-h-${y}`}
                  x1={0}
                  y1={y}
                  x2={w}
                  y2={y}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          </svg>
        </div>
      )}

      {/* Layer B: Difference-Blended Loom Strands, Collapsing Bar, Master Handles & Cursors */}
      <div
        className="pointer-events-none fixed inset-0 z-32 overflow-hidden"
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
          {/* 16 Parallel Optical Wave Strands (white under difference -> crisp black on white, auto-inverts on black) */}
          {showStrands && (
            <g fill="none" strokeWidth={1}>
              {strands.map((strand, idx) => (
                <path
                  key={`strand-${idx}`}
                  d={strand.d}
                  stroke={`rgba(255, 255, 255, ${strand.opacity.toFixed(3)})`}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          )}

          {/* Merged Hollow Linear Straight Bar (0.86 -> 1.00, inverts cleanly black -> white as black band expands) */}
          {showLinearBar && (
            <path
              d={linearBarD}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Expanding 1px Square Reticle Flash on Giant -> 3 Split */}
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

          {/* Master Bézier Tangent Handles & Anchors during Optical Wave Sculpting (hard cut off at b = 0.86) */}
          {showWaveHandles && (
            <g>
              {[
                { pt: m1Pt, tilt: torsionTilt * 0.5 },
                { pt: m2Pt, tilt: torsionTilt },
                { pt: m3Pt, tilt: torsionTilt * 0.5 },
              ].map(({ pt, tilt }, idx) => {
                const dx = handleArmSpan * Math.cos(tilt);
                const dy = handleArmSpan * Math.sin(tilt);
                const isGripped = b >= 0.26 && b < 0.72;
                return (
                  <g key={`m-ctrl-${idx}`}>
                    <line
                      x1={pt.x - dx}
                      y1={pt.y - dy}
                      x2={pt.x + dx}
                      y2={pt.y + dy}
                      stroke="rgba(255, 255, 255, 0.45)"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle
                      cx={pt.x - dx}
                      cy={pt.y - dy}
                      r={3}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle
                      cx={pt.x + dx}
                      cy={pt.y + dy}
                      r={3}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <rect
                      x={pt.x - 3.5}
                      y={pt.y - 3.5}
                      width={7}
                      height={7}
                      fill={isGripped ? "#FFFFFF" : "none"}
                      stroke="#FFFFFF"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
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
            <LoomCursorSvg scale={GIANT_SCALE} tool="move" gripping={false} />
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
              <LoomCursorSvg scale={1} tool={c.tool} gripping={c.gripping} />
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
