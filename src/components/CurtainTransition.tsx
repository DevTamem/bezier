"use client";

import { lerp } from "@/data/glyphs";
import { cubicBezier, rangeProgress } from "@/data/timeline";

export interface ParkedCursorPoint {
  id: string;
  x: number;
  y: number;
}

interface CurtainTransitionProps {
  /** Global scroll progress across Act 1 + Merge + Curtain (0..1) */
  progress: number;
  viewport: {
    width: number;
    height: number;
  };
  /** Exact screen-space pixel positions of C01, C02, C03 parked at end of Act 1 */
  parkedCursors: ParkedCursorPoint[];
}

const EASE_CENTER = cubicBezier(0.22, 1, 0.36, 1);
const EASE_EDGES = cubicBezier(0.65, 0, 0.25, 1);
const EASE_MERGE = cubicBezier(0.76, 0, 0.24, 1);
const EASE_FUSION = cubicBezier(0.16, 1, 0.3, 1);

const MERGE_START = 0.78;
const FUSION_FRAME = 0.818;
const SCALE_END = 0.826;
const LOCK_START = 0.822;
const DRAG_START = 0.83;
const DRAG_END = 0.96;
const EXIT_END = 0.988;

const GRID_STEP = 40;
const MERGE_OFFSET_Y = 28;
const GIANT_SCALE = 2.8;

/** Slight departure staggers (~0.004) so C01/C02/C03 sweep in organically while arriving together at FUSION_FRAME */
const CONVERGE_CONFIG: Record<
  string,
  { startOffset: number; arcSign: 1 | -1; bulgeFactor: number }
> = {
  C01: { startOffset: 0.0, arcSign: 1, bulgeFactor: 0.24 },
  C02: { startOffset: 0.004, arcSign: 1, bulgeFactor: 0.28 },
  C03: { startOffset: 0.008, arcSign: -1, bulgeFactor: 0.22 },
};

function pad4(n: number): string {
  return Math.max(0, Math.round(n)).toString().padStart(4, "0");
}

function evalPerpArc(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  arcSign: 1 | -1,
  bulgeFactor: number,
  u: number
): { x: number; y: number } {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return { x: x1, y: y1 };

  const nx = -dy / dist;
  const ny = dx / dist;
  const bulge = Math.min(220, dist * bulgeFactor) * arcSign;
  const ctrlX = (x0 + x1) * 0.5 + nx * bulge;
  const ctrlY = (y0 + y1) * 0.5 + ny * bulge;

  const inv = 1 - u;
  return {
    x: inv * inv * x0 + 2 * inv * u * ctrlX + u * u * x1,
    y: inv * inv * y0 + 2 * inv * u * ctrlY + u * u * y1,
  };
}

function ScalableCursorSvg({
  scale,
  gripping,
  isDirect,
}: {
  scale: number;
  gripping: boolean;
  isDirect: boolean;
}) {
  const width = 16 * scale;
  const height = 18 * scale;

  if (isDirect) {
    return (
      <svg
        width={width}
        height={height}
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
      width={width}
      height={height}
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

export function CurtainTransition({
  progress,
  viewport,
  parkedCursors,
}: CurtainTransitionProps) {
  if (progress < MERGE_START) {
    return null;
  }

  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const cx = w / 2;
  const mergeX = cx;
  const mergeY = h - MERGE_OFFSET_Y;

  const isConverging = progress >= MERGE_START && progress < FUSION_FRAME;
  const isFused = progress >= FUSION_FRAME;
  const isDragging = progress >= DRAG_START && progress < DRAG_END;
  const isFlat = progress >= DRAG_END;
  const showCurtain = progress >= DRAG_START;
  const showReticleFlash = progress >= FUSION_FRAME && progress < DRAG_START;

  // 1. Converging 3 cursors (0.78 -> 0.818)
  const convergingPositions = isConverging
    ? parkedCursors.map((c) => {
        const cfg = CONVERGE_CONFIG[c.id] ?? {
          startOffset: 0,
          arcSign: 1 as const,
          bulgeFactor: 0.24,
        };
        const u = EASE_MERGE(
          rangeProgress(progress, MERGE_START + cfg.startOffset, FUSION_FRAME)
        );
        const pos = evalPerpArc(
          c.x,
          c.y,
          mergeX,
          mergeY,
          cfg.arcSign,
          cfg.bulgeFactor,
          u
        );
        return { id: c.id, x: pos.x, y: pos.y };
      })
    : [];

  // 2. Live cubic Bézier curtain geometry (0.83 -> 1.00)
  let cy = h;
  let edgeY = h;
  let sag = 0;
  let handleSpan = w * 0.14;
  let curtainPathD = "";

  if (isFlat) {
    cy = 0;
    edgeY = 0;
    sag = 0;
    handleSpan = w * 0.14;
    curtainPathD = `M 0,0 L ${w},0 L ${w},${h} L 0,${h} Z`;
  } else if (isDragging) {
    const t = rangeProgress(progress, DRAG_START, DRAG_END);
    cy = h * (1 - EASE_CENTER(t));
    edgeY = h * (1 - EASE_EDGES(t));
    sag = Math.max(0, edgeY - cy);
    handleSpan = Math.min(w * 0.36, w * 0.14 + sag * 0.35);

    const leftWallCtrlX = w * 0.22;
    const rightWallCtrlX = w * 0.78;

    curtainPathD = [
      `M 0,${edgeY.toFixed(2)}`,
      `C ${leftWallCtrlX.toFixed(2)},${edgeY.toFixed(2)} ${(cx - handleSpan).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${cy.toFixed(2)}`,
      `C ${(cx + handleSpan).toFixed(2)},${cy.toFixed(2)} ${rightWallCtrlX.toFixed(2)},${edgeY.toFixed(2)} ${w.toFixed(2)},${edgeY.toFixed(2)}`,
      `L ${w.toFixed(2)},${h.toFixed(2)}`,
      `L 0,${h.toFixed(2)} Z`,
    ].join(" ");
  }

  // 3. Merged giant cursor position, scale & tool state (0.818 -> 0.988)
  let showGiantCursor = false;
  let giantX = mergeX;
  let giantY = mergeY;
  let giantScale = GIANT_SCALE;
  let giantGripping = false;
  let giantDirect = false;

  if (isFused && progress <= EXIT_END) {
    showGiantCursor = true;

    if (progress < DRAG_START) {
      // Fusion pop (1.0 -> 2.8) + final 28px lock glide down onto (cx, h)
      const popT = EASE_FUSION(rangeProgress(progress, FUSION_FRAME, SCALE_END));
      giantScale = lerp(1.0, GIANT_SCALE, popT);

      const lockT = EASE_CENTER(rangeProgress(progress, LOCK_START, DRAG_START));
      giantX = cx;
      giantY = lerp(mergeY, h, lockT);
      giantGripping = false;
      giantDirect = lockT > 0.35;
    } else if (isDragging) {
      giantX = cx;
      giantY = cy;
      giantScale = GIANT_SCALE * 0.92;
      giantGripping = true;
      giantDirect = true;
    } else {
      // Release & glide off top edge on tight arc (0.96 -> 0.988)
      const exitT = EASE_MERGE(rangeProgress(progress, DRAG_END, EXIT_END));
      const pos = evalPerpArc(cx, 0, cx + 82, -88, -1, 0.25, exitT);
      giantX = pos.x;
      giantY = pos.y;
      giantScale = GIANT_SCALE;
      giantGripping = false;
      giantDirect = false;
    }
  }

  // 4. Crisp 1px expanding square reticle flash (0.818 -> 0.830)
  const flashRaw = rangeProgress(progress, FUSION_FRAME, DRAG_START);
  const flashEase = EASE_FUSION(flashRaw);
  const reticleSize = lerp(8, 44, flashEase);
  const reticleHalf = reticleSize / 2;
  const reticleOpacity = 1 - flashRaw;

  // Grid lines for the crisp Act 2 #FFFFFF drafting sheet
  const gridVerticals: number[] = [];
  for (let x = GRID_STEP; x < w; x += GRID_STEP) {
    gridVerticals.push(x);
  }
  const gridHorizontals: number[] = [];
  for (let y = GRID_STEP; y < h; y += GRID_STEP) {
    gridHorizontals.push(y);
  }

  return (
    <>
      {/* Layer A: Solid #FFFFFF Bézier Curtain + Clipped Subtle 1px Dark Drafting Grid */}
      {showCurtain && (
        <div
          className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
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
              <clipPath id="act2-curtain-clip">
                <path d={curtainPathD} />
              </clipPath>
            </defs>

            <path d={curtainPathD} fill="#FFFFFF" stroke="none" />

            <g
              clipPath="url(#act2-curtain-clip)"
              stroke="rgba(0, 0, 0, 0.05)"
              strokeWidth={1}
            >
              {gridVerticals.map((x) => (
                <line
                  key={`cv-${x}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={h}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {gridHorizontals.map((y) => (
                <line
                  key={`ch-${y}`}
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

      {/* Layer B: Difference-Blended Convergence, Reticle Flash, Curtain Handles & Giant Cursor */}
      <div
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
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
          {/* Collapsing 1px triangle linking C01 <-> C02 <-> C03 + target crosshair at mergePt */}
          {isConverging && convergingPositions.length === 3 && (
            <g>
              <polygon
                points={convergingPositions
                  .map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
                  .join(" ")}
                fill="none"
                stroke="rgba(255, 255, 255, 0.22)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              {/* Faint 1px target crosshair at mergePt */}
              <g stroke="rgba(255, 255, 255, 0.32)" strokeWidth={1}>
                <line
                  x1={mergeX - 7}
                  y1={mergeY}
                  x2={mergeX + 7}
                  y2={mergeY}
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={mergeX}
                  y1={mergeY - 7}
                  x2={mergeX}
                  y2={mergeY + 7}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            </g>
          )}

          {/* Crisp 1px expanding square reticle + crosshair flash on Fusion Frame (0.818 -> 0.830) */}
          {showReticleFlash && reticleOpacity > 0.01 && (
            <g
              stroke={`rgba(255, 255, 255, ${reticleOpacity.toFixed(3)})`}
              strokeWidth={1}
              fill="none"
            >
              <rect
                x={mergeX - reticleHalf}
                y={mergeY - reticleHalf}
                width={reticleSize}
                height={reticleSize}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={mergeX - reticleHalf - 8}
                y1={mergeY}
                x2={mergeX - reticleHalf}
                y2={mergeY}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={mergeX + reticleHalf}
                y1={mergeY}
                x2={mergeX + reticleHalf + 8}
                y2={mergeY}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={mergeX}
                y1={mergeY - reticleHalf - 8}
                x2={mergeX}
                y2={mergeY - reticleHalf}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={mergeX}
                y1={mergeY + reticleHalf}
                x2={mergeX}
                y2={mergeY + reticleHalf + 8}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}

          {/* Live Curtain Anchor & Tangent Handles (hard frame cut at DRAG_START and DRAG_END) */}
          {isDragging && (
            <g>
              <line
                x1={cx - handleSpan}
                y1={cy}
                x2={cx + handleSpan}
                y2={cy}
                stroke="#FFFFFF"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={cx - handleSpan}
                cy={cy}
                r={3.5}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={cx + handleSpan}
                cy={cy}
                r={3.5}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <rect
                x={cx - 5}
                y={cy - 5}
                width={10}
                height={10}
                fill="#FFFFFF"
              />
            </g>
          )}
        </svg>

        {/* Converging C01, C02, C03 cursors (hard-cut hidden at FUSION_FRAME) */}
        {isConverging &&
          convergingPositions.map((pt) => (
            <div
              key={pt.id}
              className="absolute left-0 top-0"
              style={{
                transform: `translate3d(${pt.x.toFixed(2)}px, ${pt.y.toFixed(2)}px, 0)`,
              }}
            >
              <ScalableCursorSvg scale={1} gripping={false} isDirect={false} />
            </div>
          ))}

        {/* Merged Giant Anonymous Cursor + Minimal Live Telemetry */}
        {showGiantCursor && (
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate3d(${giantX.toFixed(2)}px, ${giantY.toFixed(2)}px, 0)`,
            }}
          >
            <ScalableCursorSvg
              scale={giantScale}
              gripping={giantGripping}
              isDirect={giantDirect}
            />

            {isDragging && (
              <div className="ml-9 mt-2 whitespace-nowrap font-mono text-[10px] tracking-[0.12em] text-white/90 sm:text-[11px]">
                Y: {pad4(cy)}&nbsp;&nbsp;SAG:{" "}
                {Math.round(sag).toString().padStart(3, "0")}px
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
