"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Lenis from "lenis";
import {
  ARTBOARD_HEIGHT,
  ARTBOARD_WIDTH,
  GLYPHS,
  type ClosedSubpath,
  interpolateGlyph,
  subpathsToSvgD,
} from "@/data/glyphs";
import { evaluateTimeline } from "@/data/timeline";
import { HudTelemetry } from "./HudTelemetry";
import { type ScreenCursor, VectorCursorLayer } from "./VectorCursor";

const GRID_STEP = 40;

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
      lerp: 0.085,
      smoothWheel: true,
      syncTouch: true,
    });

    const syncProgress = () => {
      const el = containerRef.current;
      if (!el) return;
      const maxScroll = el.offsetHeight - window.innerHeight;
      if (maxScroll <= 0) {
        setProgress(0);
        return;
      }
      const next = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      setProgress(next);
    };

    lenis.on("scroll", syncProgress);
    window.addEventListener("scroll", syncProgress, { passive: true });
    syncProgress();

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("scroll", syncProgress);
      lenis.destroy();
    };
  }, []);

  const snapshot = useMemo(() => evaluateTimeline(progress), [progress]);

  // Resolution-independent camera scale: at zoom = 1, the 1440x800 artboard fits cleanly
  const baseScale = Math.min(
    viewport.width / ARTBOARD_WIDTH,
    viewport.height / ARTBOARD_HEIGHT
  );
  const totalScale = Math.max(0.01, baseScale * snapshot.camera.zoom);
  const translateX = viewport.width / 2 - snapshot.camera.x * totalScale;
  const translateY = viewport.height / 2 - snapshot.camera.y * totalScale;

  // Screen-space sizing helpers for crisp vector nodes regardless of camera zoom
  const anchorHalfSize = 3 / totalScale;
  const handleRadius = 2.6 / totalScale;
  const bboxPad = 14 / totalScale;
  const tickLen = 7 / totalScale;

  // Map artboard cursor positions into exact screen-space coordinates
  const screenCursors: ScreenCursor[] = snapshot.cursors.map((c) => ({
    ...c,
    screenX: viewport.width / 2 + (c.x - snapshot.camera.x) * totalScale,
    screenY: viewport.height / 2 + (c.y - snapshot.camera.y) * totalScale,
  }));

  // Track which anchors/handles are actively gripped so anchors snap hollow -> solid
  const grippedSet = new Set<string>();
  for (const c of snapshot.cursors) {
    if (c.gripping && c.grippedTarget) {
      const { glyphIndex, target } = c.grippedTarget;
      grippedSet.add(`${glyphIndex}-${target.subpathIndex}-${target.segmentIndex}-${target.kind}`);
      // Also mark the owning anchor of a gripped control handle
      if (target.kind === "cp1") {
        grippedSet.add(`${glyphIndex}-${target.subpathIndex}-anchor-${target.segmentIndex}`);
      } else if (target.kind === "cp2" || target.kind === "end") {
        grippedSet.add(`${glyphIndex}-${target.subpathIndex}-anchor-end-${target.segmentIndex}`);
      }
    }
  }

  // Precompute interpolated subpaths for each glyph
  const interpolatedGlyphs: ClosedSubpath[][] = GLYPHS.map((glyph, idx) =>
    interpolateGlyph(glyph, snapshot.glyphStates[idx].t)
  );

  // Structural 1px grid lines spanning beyond artboard for seamless macro panning
  const gridLines = useMemo(() => {
    const verticals: number[] = [];
    const horizontals: number[] = [];
    for (let x = -320; x <= ARTBOARD_WIDTH + 320; x += GRID_STEP) {
      verticals.push(x);
    }
    for (let y = -240; y <= ARTBOARD_HEIGHT + 240; y += GRID_STEP) {
      horizontals.push(y);
    }
    return { verticals, horizontals };
  }, []);

  return (
    <div ref={containerRef} className="relative h-[700vh] w-full bg-black">
      <div className="sticky top-0 h-screen w-screen overflow-hidden bg-black">
        {/* Camera Transform Layer */}
        <div
          className="absolute left-0 top-0 will-change-transform"
          style={{
            width: `${ARTBOARD_WIDTH}px`,
            height: `${ARTBOARD_HEIGHT}px`,
            transform: `translate3d(${translateX.toFixed(2)}px, ${translateY.toFixed(2)}px, 0) scale(${totalScale.toFixed(5)})`,
            transformOrigin: "0 0",
          }}
        >
          <svg
            width={ARTBOARD_WIDTH}
            height={ARTBOARD_HEIGHT}
            viewBox={`0 0 ${ARTBOARD_WIDTH} ${ARTBOARD_HEIGHT}`}
            className="block overflow-visible"
            role="img"
            aria-label="BEZIER vector wordmark"
          >
            {/* Subtle 1px structural drafting grid (~5% opacity) */}
            <g stroke="rgba(255, 255, 255, 0.05)" strokeWidth="1">
              {gridLines.verticals.map((x) => (
                <line
                  key={`v-${x}`}
                  x1={x}
                  y1={-240}
                  x2={x}
                  y2={ARTBOARD_HEIGHT + 240}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {gridLines.horizontals.map((y) => (
                <line
                  key={`h-${y}`}
                  x1={-320}
                  y1={y}
                  x2={ARTBOARD_WIDTH + 320}
                  y2={y}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>

            {/* Capline & baseline architectural hairlines */}
            <g stroke="rgba(255, 255, 255, 0.1)" strokeWidth="1">
              <line
                x1={-320}
                y1={280}
                x2={ARTBOARD_WIDTH + 320}
                y2={280}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={-320}
                y1={520}
                x2={ARTBOARD_WIDTH + 320}
                y2={520}
                vectorEffect="non-scaling-stroke"
              />
            </g>

            {/* 6 Custom Interpolatable Cubic Bézier Glyphs */}
            {GLYPHS.map((glyph, gIdx) => {
              const state = snapshot.glyphStates[gIdx];
              const subpaths = interpolatedGlyphs[gIdx];
              const d = subpathsToSvgD(subpaths);

              return (
                <g key={glyph.id}>
                  {/* Hard-cut selection bounding box */}
                  {state.isSelected && (
                    <g>
                      <rect
                        x={glyph.bounds.x - bboxPad}
                        y={glyph.bounds.y - bboxPad}
                        width={glyph.bounds.width + bboxPad * 2}
                        height={glyph.bounds.height + bboxPad * 2}
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.32)"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                      {/* Corner registration ticks */}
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
                          strokeWidth="1"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </g>
                  )}

                  {/* Glyph contour path (snaps hollow wireframe -> solid #FFFFFF on lock) */}
                  <path
                    d={d}
                    fill={state.isLocked ? "#FFFFFF" : "none"}
                    fillRule="evenodd"
                    stroke="#FFFFFF"
                    strokeWidth="1"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Live tangent handles & anchor points (hard frame cuts) */}
                  {state.showHandles &&
                    subpaths.map((sub, sIdx) => (
                      <g key={`ctrl-${glyph.id}-${sIdx}`}>
                        {/* Tangent handle lines & handle tip nodes */}
                        {sub.segments.map((seg, segIdx) => {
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
                                    strokeWidth="1"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                  <circle
                                    cx={seg.cp1.x}
                                    cy={seg.cp1.y}
                                    r={handleRadius}
                                    fill={cp1Gripped ? "#FFFFFF" : "#000000"}
                                    stroke="#FFFFFF"
                                    strokeWidth="1"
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
                                    strokeWidth="1"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                  <circle
                                    cx={seg.cp2.x}
                                    cy={seg.cp2.y}
                                    r={handleRadius}
                                    fill={cp2Gripped ? "#FFFFFF" : "#000000"}
                                    stroke="#FFFFFF"
                                    strokeWidth="1"
                                    vectorEffect="non-scaling-stroke"
                                  />
                                </>
                              )}
                            </g>
                          );
                        })}

                        {/* Anchor squares: hollow -> solid #FFFFFF when gripped */}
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
                              x={seg.end.x - anchorHalfSize}
                              y={seg.end.y - anchorHalfSize}
                              width={anchorHalfSize * 2}
                              height={anchorHalfSize * 2}
                              fill={isGripped ? "#FFFFFF" : "#000000"}
                              stroke="#FFFFFF"
                              strokeWidth="1"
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
        </div>

        {/* Settle Beat (94% - 100%): Tagline reveal under wordmark */}
        {snapshot.showTagline && (
          <div
            className="pointer-events-none fixed left-1/2 z-10 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.42em] text-white sm:text-xs"
            style={{
              top: `${Math.min(viewport.height - 64, viewport.height / 2 + 160 * baseScale)}px`,
              opacity: snapshot.taglineProgress > 0.15 ? 1 : 0,
            }}
          >
            SHAPED BY UNSEEN HANDS.
          </div>
        )}

        {/* Anonymous Screen-Space Vector Cursors (mix-blend-mode: difference) */}
        <VectorCursorLayer cursors={screenCursors} />

        {/* Minimal Clinical HUD Telemetry + 1px Bottom Progress Bar */}
        <HudTelemetry
          progress={snapshot.progress}
          camera={snapshot.camera}
          activeTargetLabel={snapshot.activeTargetLabel}
          showScrollPrompt={snapshot.showScrollPrompt}
        />
      </div>
    </div>
  );
}
