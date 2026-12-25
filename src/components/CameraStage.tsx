"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Lenis from "lenis";
import { GLYPHS, subpathsToSvgD } from "@/data/glyphs";
import { cubicBezier, evaluateTimeline, rangeProgress } from "@/data/timeline";
import { Act2CurveLoom } from "./Act2CurveLoom";
import { Act3Logo } from "./Act3Logo";
import { CurtainTransition } from "./CurtainTransition";
import { HudTelemetry } from "./HudTelemetry";
import { OutroLoop } from "./OutroLoop";
import { type ScreenCursor, VectorCursorLayer } from "./VectorCursor";

/**
 * Total scroll height = 2460vh (Seamless Infinite 3-Act Loop):
 *   0.000 -> 0.365 (~898vh): Act 1 — Macro-sculpt BEZIER (untouched pacing)
 *   0.365 -> 0.461 (~236vh): Hold + 3-into-1 cursor merge + bottom-up white Bézier curtain
 *   0.461 -> 0.684 (~549vh): Act 2 — The Curve Loom (16 strands + split-outward black inversion)
 *   0.684 -> 0.886 (~497vh): Act 3 — The Tension Ribbon (white on black)
 *   0.886 -> 1.000 (~280vh): Outro — Drain, redraw Act 1 Frame 0, and seamless wrap back to 0.00
 */
const ACT1_END = 0.365;
const ACT2_START = 0.461;
const ACT3_START = 0.684;
const OUTRO_START = 0.886;

const EASE_PROGRESS_RESET = cubicBezier(0.76, 0, 0.24, 1);

const GRID_STEP = 40;
/**
 * Base viewBox bounds at zoom = 1.0:
 * Wordmark spans x: 200..1240 (1040u wide) and y: 280..520 (240u tall).
 * MIN_BASE_W = 1380 gives ~12% horizontal margin on both sides at 1x.
 * MIN_BASE_H = 780 keeps macro zoom (~1.94x–2.24x) framing letters at ~55%–65% of viewport height.
 */
const MIN_BASE_W = 1380;
const MIN_BASE_H = 780;

function isZeroLength(ax: number, ay: number, bx: number, by: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy < 0.25;
}

export function CameraStage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [viewport, setViewport] = useState({ width: 1440, height: 800 });

  useEffect(() => {
    const updateViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);

    const lenis = new Lenis({
      lerp: 0.075,
      smoothWheel: true,
      syncTouch: true,
      infinite: true,
    });

    const normalizeProgress = (raw: number): number => {
      if (!Number.isFinite(raw)) return 0;
      const wrapped = ((raw % 1) + 1) % 1;
      return wrapped === 0 ? 0 : Math.max(0, Math.min(1, wrapped));
    };

    const syncFromWindow = () => {
      const el = containerRef.current;
      if (!el) return;
      const maxScroll = el.offsetHeight - window.innerHeight;
      if (maxScroll <= 0) {
        setProgress(0);
        return;
      }
      setProgress(normalizeProgress(window.scrollY / maxScroll));
    };

    lenis.on("scroll", (e: { progress: number }) => {
      setProgress(normalizeProgress(e.progress));
    });
    window.addEventListener("scroll", syncFromWindow, { passive: true });
    syncFromWindow();

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("scroll", syncFromWindow);
      lenis.destroy();
    };
  }, []);

  // Remap raw progress p ∈ [0, 1] proportionally across the 3-act sequence + seamless loop outro
  const act1Progress = Math.max(0, Math.min(1, progress / ACT1_END));
  const curtainPhase = Math.max(
    0,
    Math.min(1, (progress - ACT1_END) / (ACT2_START - ACT1_END))
  );
  // Maps curtainPhase [0, 1] into CurtainTransition's exact internal [0.76, 0.96] window
  const curtainProgress = 0.76 + curtainPhase * 0.2;

  const act2Active = progress >= ACT2_START;
  const act2Progress = Math.max(
    0,
    Math.min(1, (progress - ACT2_START) / (ACT3_START - ACT2_START))
  );

  const act3Active = progress >= ACT3_START;
  const act3Progress = Math.max(
    0,
    Math.min(1, (progress - ACT3_START) / (OUTRO_START - ACT3_START))
  );

  const outroActive = progress >= OUTRO_START;
  const outroProgress = Math.max(
    0,
    Math.min(1, (progress - OUTRO_START) / (1 - OUTRO_START))
  );

  const snapshot = useMemo(
    () => evaluateTimeline(act1Progress),
    [act1Progress]
  );

  // Retract bottom 1px progress bar smoothly back to 0% during Outro (0.48 -> 0.88) so wrap is invisible
  const barAnchorAtReset = OUTRO_START + 0.48 * (1 - OUTRO_START);
  let hudDisplayProgress = progress;
  if (outroActive && outroProgress >= 0.48) {
    const retractT = EASE_PROGRESS_RESET(
      rangeProgress(outroProgress, 0.48, 0.88)
    );
    hudDisplayProgress = barAnchorAtReset * (1 - retractT);
  }

  let hudActLabel = "ACT_01";
  let hudTargetLabel = snapshot.activeTargetLabel;
  let hudCamera = snapshot.camera;

  if (outroActive) {
    if (outroProgress < 0.22) {
      hudActLabel = "ACT_03";
      hudTargetLabel = "ACT_03 / MARK_01 [LOCKED]";
    } else if (outroProgress < 0.48) {
      hudActLabel = "OUTRO";
      hudTargetLabel = "OUTRO / RESET";
    } else if (outroProgress < 0.88) {
      hudActLabel = "OUTRO";
      hudTargetLabel = "OUTRO / LOOP_00";
    } else {
      // Exact Frame-0 HUD match so the wrap to p = 0.00 is completely undetectable
      hudActLabel = "ACT_01";
      hudTargetLabel = "STAGE_00 [WIDE_VOID]";
      hudCamera = { x: 720, y: 400, zoom: 1.0 };
    }
  } else if (act3Active) {
    hudActLabel = "ACT_03";
    if (act3Progress < 0.06) {
      hudTargetLabel = "ACT_03 / ORDER: 01 [LINEAR]";
    } else if (act3Progress < 0.36) {
      hudTargetLabel = "ACT_03 / ORDER: 02 [QUADRATIC]";
    } else if (act3Progress < 0.72) {
      hudTargetLabel = "ACT_03 / ORDER: 03 [CUBIC]";
    } else {
      hudTargetLabel = "ACT_03 / MARK_01 [LOCKED]";
    }
  } else if (act2Active) {
    hudActLabel = "ACT_02";
    if (act2Progress < 0.26) {
      hudTargetLabel = "ACT_02 / LOOM [16_STRANDS]";
    } else if (act2Progress < 0.72) {
      hudTargetLabel = "ACT_02 / TORSION [WAVE]";
    } else {
      hudTargetLabel = "TRANSITION: 02 → 03 [INVERT]";
    }
  } else if (curtainProgress >= 0.78) {
    hudActLabel = "ACT_01";
    hudTargetLabel = "TRANSITION: 01 → 02";
  }

  const showScrollPrompt =
    snapshot.showScrollPrompt || (outroActive && outroProgress >= 0.82);

  // Native SVG viewBox camera matching exact viewport aspect ratio (zero CSS scaling blur)
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);
  const aspect = safeW / safeH;

  const baseViewBoxW = Math.max(MIN_BASE_W, MIN_BASE_H * aspect);
  const viewBoxW = baseViewBoxW / snapshot.camera.zoom;
  const viewBoxH = viewBoxW / aspect;
  const viewBoxX = snapshot.camera.x - viewBoxW / 2;
  const viewBoxY = snapshot.camera.y - viewBoxH / 2;

  // Live SVG units per CSS screen pixel so anchors, handles, and offsets stay crisp uniform screen sizes
  const pxPerUnit = viewBoxW / safeW;
  const anchorSize = 6 * pxPerUnit;
  const anchorHalf = anchorSize / 2;
  const handleRadius = 2.5 * pxPerUnit;
  const bboxPad = 14 * pxPerUnit;
  const tickLen = 8 * pxPerUnit;

  // Exact SVG coordinate -> viewport pixel coordinate conversion using live viewBox
  const screenCursors: ScreenCursor[] = snapshot.cursors.map((c) => ({
    ...c,
    screenX: ((c.x - viewBoxX) / viewBoxW) * safeW,
    screenY: ((c.y - viewBoxY) / viewBoxH) * safeH,
  }));

  // Hand off parked C01/C02/C03 exact screen coordinates to CurtainTransition at curtainProgress = 0.78 (zero duplicates)
  const parkedCursors = screenCursors.map((c) => ({
    id: c.id,
    x: c.screenX,
    y: c.screenY,
  }));
  const act1VisibleCursors = curtainProgress < 0.78 ? screenCursors : [];

  // Track actively gripped handles & owning anchors for crisp hollow -> solid feedback
  const grippedSet = new Set<string>();
  for (const c of snapshot.cursors) {
    if (c.gripping && c.grippedTarget) {
      const { glyphIndex, target } = c.grippedTarget;
      grippedSet.add(
        `${glyphIndex}-${target.subpathIndex}-${target.segmentIndex}-${target.kind}`
      );
      if (target.kind === "cp1") {
        grippedSet.add(
          `${glyphIndex}-${target.subpathIndex}-anchor-${target.segmentIndex}`
        );
      } else if (target.kind === "cp2" || target.kind === "end") {
        grippedSet.add(
          `${glyphIndex}-${target.subpathIndex}-anchor-end-${target.segmentIndex}`
        );
      }
    }
  }

  // Dynamically compute only the visible structural 1px grid lines inside the current viewBox
  const gridStartX = Math.floor(viewBoxX / GRID_STEP) * GRID_STEP;
  const gridEndX = Math.ceil((viewBoxX + viewBoxW) / GRID_STEP) * GRID_STEP;
  const gridStartY = Math.floor(viewBoxY / GRID_STEP) * GRID_STEP;
  const gridEndY = Math.ceil((viewBoxY + viewBoxH) / GRID_STEP) * GRID_STEP;

  const gridVerticals: number[] = [];
  for (let x = gridStartX; x <= gridEndX; x += GRID_STEP) {
    gridVerticals.push(x);
  }
  const gridHorizontals: number[] = [];
  for (let y = gridStartY; y <= gridEndY; y += GRID_STEP) {
    gridHorizontals.push(y);
  }

  // Exact baseline Y in screen space for clean tagline placement underneath wordmark
  const baselineScreenY = ((520 - viewBoxY) / viewBoxH) * safeH;

  return (
    <div ref={containerRef} className="relative h-[2460vh] w-full bg-black">
      <div className="sticky top-0 h-screen w-screen overflow-hidden bg-black">
        {/* Full-Viewport Native SVG Camera (driven strictly by viewBox) */}
        <svg
          className="block h-full w-full"
          viewBox={`${viewBoxX.toFixed(3)} ${viewBoxY.toFixed(3)} ${viewBoxW.toFixed(3)} ${viewBoxH.toFixed(3)}`}
          preserveAspectRatio="none"
          role="img"
          aria-label="BEZIER vector wordmark"
        >
          {/* Per-glyph bottom-to-top wash fill clip paths */}
          <defs>
            {GLYPHS.map((glyph, gIdx) => {
              const fillWash = snapshot.glyphStates[gIdx].fillWash;
              const clipTotalH = glyph.bounds.height + 8;
              const clipBottom = glyph.bounds.y + glyph.bounds.height + 4;
              const rectH = clipTotalH * fillWash;
              const rectY = clipBottom - rectH;
              return (
                <clipPath key={`clip-${glyph.id}`} id={`wash-clip-${glyph.id}`}>
                  <rect
                    x={glyph.bounds.x - 16}
                    y={rectY}
                    width={glyph.bounds.width + 32}
                    height={rectH}
                  />
                </clipPath>
              );
            })}
          </defs>

          {/* Subtle 1px structural drafting grid (~5% opacity) */}
          <g stroke="rgba(255, 255, 255, 0.05)" strokeWidth={1}>
            {gridVerticals.map((x) => (
              <line
                key={`v-${x}`}
                x1={x}
                y1={viewBoxY}
                x2={x}
                y2={viewBoxY + viewBoxH}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {gridHorizontals.map((y) => (
              <line
                key={`h-${y}`}
                x1={viewBoxX}
                y1={y}
                x2={viewBoxX + viewBoxW}
                y2={y}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>

          {/* Capline (y=280) & baseline (y=520) architectural hairlines */}
          <g stroke="rgba(255, 255, 255, 0.1)" strokeWidth={1}>
            <line
              x1={viewBoxX}
              y1={280}
              x2={viewBoxX + viewBoxW}
              y2={280}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={viewBoxX}
              y1={520}
              x2={viewBoxX + viewBoxW}
              y2={520}
              vectorEffect="non-scaling-stroke"
            />
          </g>

          {/* 6 Custom Staggered Cubic Bézier Glyphs */}
          {GLYPHS.map((glyph, gIdx) => {
            const state = snapshot.glyphStates[gIdx];
            const subpaths = state.subpaths;
            const d = subpathsToSvgD(subpaths);

            return (
              <g key={glyph.id}>
                {/* Hard-cut selection bounding box while any group is sculpting */}
                {state.isSelected && (
                  <g>
                    <rect
                      x={glyph.bounds.x - bboxPad}
                      y={glyph.bounds.y - bboxPad}
                      width={glyph.bounds.width + bboxPad * 2}
                      height={glyph.bounds.height + bboxPad * 2}
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.32)"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    {[
                      [glyph.bounds.x - bboxPad, glyph.bounds.y - bboxPad, 1, 1],
                      [
                        glyph.bounds.x + glyph.bounds.width + bboxPad,
                        glyph.bounds.y - bboxPad,
                        -1,
                        1,
                      ],
                      [
                        glyph.bounds.x - bboxPad,
                        glyph.bounds.y + glyph.bounds.height + bboxPad,
                        1,
                        -1,
                      ],
                      [
                        glyph.bounds.x + glyph.bounds.width + bboxPad,
                        glyph.bounds.y + glyph.bounds.height + bboxPad,
                        -1,
                        -1,
                      ],
                    ].map(([cx, cy, dx, dy], cornerIdx) => (
                      <path
                        key={`tick-${cornerIdx}`}
                        d={`M ${cx} ${cy + dy * tickLen} L ${cx} ${cy} L ${cx + dx * tickLen} ${cy}`}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </g>
                )}

                {/* Cascading solid #FFFFFF wash fill layer behind wireframe (clipped bottom -> top) */}
                {state.fillWash > 0 && (
                  <path
                    d={d}
                    fill="#FFFFFF"
                    fillRule="evenodd"
                    stroke="none"
                    clipPath={`url(#wash-clip-${glyph.id})`}
                  />
                )}

                {/* Hollow 1px wireframe contour: muted while editing, crisp full-white when locked */}
                <path
                  d={d}
                  fill="none"
                  fillRule="evenodd"
                  stroke={
                    state.isLocked
                      ? "rgba(255, 255, 255, 1)"
                      : "rgba(255, 255, 255, 0.4)"
                  }
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />

                {/* Per-group live Bézier tangent handles & anchors (snap on at grip, flicker off at release) */}
                {state.activeGroups.size > 0 &&
                  !state.isLocked &&
                  subpaths.map((sub, sIdx) => (
                    <g key={`ctrl-${glyph.id}-${sIdx}`}>
                      {/* Tangent handle arms & hollow circular tips only for actively dragged groups */}
                      {sub.segments.map((seg, segIdx) => {
                        const grpIdx = glyph.segmentGroups[sIdx]?.[segIdx] ?? 0;
                        if (!state.activeGroups.has(grpIdx)) return null;

                        const prevAnchor =
                          segIdx === 0
                            ? sub.start
                            : sub.segments[segIdx - 1].end;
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
                        const cp1Gripped = grippedSet.has(
                          `${gIdx}-${sIdx}-${segIdx}-cp1`
                        );
                        const cp2Gripped = grippedSet.has(
                          `${gIdx}-${sIdx}-${segIdx}-cp2`
                        );

                        return (
                          <g key={`seg-${segIdx}`}>
                            {showCp1 && (
                              <>
                                <line
                                  x1={prevAnchor.x}
                                  y1={prevAnchor.y}
                                  x2={seg.cp1.x}
                                  y2={seg.cp1.y}
                                  stroke={
                                    cp1Gripped
                                      ? "#FFFFFF"
                                      : "rgba(255, 255, 255, 0.45)"
                                  }
                                  strokeWidth={1}
                                  vectorEffect="non-scaling-stroke"
                                />
                                <circle
                                  cx={seg.cp1.x}
                                  cy={seg.cp1.y}
                                  r={handleRadius}
                                  fill={cp1Gripped ? "#FFFFFF" : "#000000"}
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
                                    cp2Gripped
                                      ? "#FFFFFF"
                                      : "rgba(255, 255, 255, 0.45)"
                                  }
                                  strokeWidth={1}
                                  vectorEffect="non-scaling-stroke"
                                />
                                <circle
                                  cx={seg.cp2.x}
                                  cy={seg.cp2.y}
                                  r={handleRadius}
                                  fill={cp2Gripped ? "#FFFFFF" : "#000000"}
                                  stroke="#FFFFFF"
                                  strokeWidth={1}
                                  vectorEffect="non-scaling-stroke"
                                />
                              </>
                            )}
                          </g>
                        );
                      })}

                      {/* Anchor squares: hollow -> solid #FFFFFF immediately when gripped */}
                      {sub.segments.map((seg, segIdx) => {
                        const nextSegIdx = (segIdx + 1) % sub.segments.length;
                        const isGripped =
                          grippedSet.has(
                            `${gIdx}-${sIdx}-anchor-end-${segIdx}`
                          ) ||
                          grippedSet.has(
                            `${gIdx}-${sIdx}-anchor-${nextSegIdx}`
                          );
                        return (
                          <rect
                            key={`anc-${segIdx}`}
                            x={seg.end.x - anchorHalf}
                            y={seg.end.y - anchorHalf}
                            width={anchorSize}
                            height={anchorSize}
                            fill={isGripped ? "#FFFFFF" : "#000000"}
                            stroke="#FFFFFF"
                            strokeWidth={1}
                            vectorEffect="non-scaling-stroke"
                          />
                        );
                      })}
                    </g>
                  ))}
              </g>
            );
          })}
        </svg>

        {/* Settle Beat (94.5% - 100%): Tagline reveal cleanly underneath baseline */}
        {snapshot.showTagline && (
          <div
            className="pointer-events-none fixed left-1/2 z-10 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.42em] text-white sm:text-xs"
            style={{
              top: `${Math.min(safeH - 64, baselineScreenY + 42)}px`,
              opacity: snapshot.taglineProgress > 0.15 ? 1 : 0,
            }}
          >
            SHAPED BY UNSEEN HANDS.
          </div>
        )}

        {/* 3 Persistent Anonymous Relay Cursors (hand off cleanly to CurtainTransition at p = 0.78) */}
        <VectorCursorLayer cursors={act1VisibleCursors} />

        {/* Act 1 -> Act 2 3-into-1 Cursor Merge + Bottom-Up White Bézier Curtain */}
        <CurtainTransition
          progress={curtainProgress}
          viewport={viewport}
          parkedCursors={parkedCursors}
        />

        {/* Act 2 (White): The Curve Loom (16 Optical Wave Strands + Split-Outward Black Inversion) */}
        <Act2CurveLoom
          progress={act2Progress}
          active={act2Active}
          handedOffToAct3={act3Active}
          viewport={viewport}
        />

        {/* Act 3 (Black): The Tension Ribbon (Linear -> Quadratic -> Cubic -> Solid White Wash -> Outro Drain) */}
        <Act3Logo
          progress={act3Progress}
          outroProgress={outroActive ? outroProgress : 0}
          active={act3Active}
          viewport={viewport}
        />

        {/* Seamless Loop Outro: Redraw Act 1 Frame 0 pixel-for-pixel before Lenis wraps to 0.00 */}
        <OutroLoop
          progress={outroProgress}
          active={outroActive}
          viewport={viewport}
        />

        {/* Minimal Clinical HUD Telemetry + 1px Bottom Progress Bar (difference-blended) */}
        <HudTelemetry
          progress={hudDisplayProgress}
          camera={hudCamera}
          actLabel={hudActLabel}
          activeTargetLabel={hudTargetLabel}
          showScrollPrompt={showScrollPrompt}
        />
      </div>
    </div>
  );
}
