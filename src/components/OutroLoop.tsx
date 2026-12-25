"use client";

import { GLYPHS, subpathsToSvgD } from "@/data/glyphs";
import { cubicBezier, rangeProgress } from "@/data/timeline";

interface OutroLoopProps {
  /** Normalized Outro progress (0..1) */
  progress: number;
  active: boolean;
  viewport: {
    width: number;
    height: number;
  };
}

const GRID_STEP = 40;
/** Exact Act 1 base viewBox constants so Frame 1.00 === Act 1 Frame 0.00 pixel-for-pixel */
const MIN_BASE_W = 1380;
const MIN_BASE_H = 780;

const EASE_DRAW = cubicBezier(0.16, 1, 0.3, 1);

export function OutroLoop({ progress: o, active, viewport }: OutroLoopProps) {
  // Mounts on hard cut at o = 0.48 right as the Act 3 Tension Ribbon finishes collapsing
  if (!active || o < 0.48) return null;

  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);
  const aspect = safeW / safeH;

  // Exact Act 1 wide 1x viewBox centered at (720, 400)
  const viewBoxW = Math.max(MIN_BASE_W, MIN_BASE_H * aspect);
  const viewBoxH = viewBoxW / aspect;
  const viewBoxX = 720 - viewBoxW / 2;
  const viewBoxY = 400 - viewBoxH / 2;

  // Exact Act 1 grid lines inside the 1x viewBox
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

  return (
    <div
      className="pointer-events-none fixed inset-0 z-28 overflow-hidden bg-black"
      aria-hidden="true"
    >
      <svg
        className="block h-full w-full"
        viewBox={`${viewBoxX.toFixed(3)} ${viewBoxY.toFixed(3)} ${viewBoxW.toFixed(3)} ${viewBoxH.toFixed(3)}`}
        preserveAspectRatio="none"
      >
        {/* Exact Act 1 1px structural drafting grid (~5% opacity) */}
        <g stroke="rgba(255, 255, 255, 0.05)" strokeWidth={1}>
          {gridVerticals.map((x) => (
            <line
              key={`ov-${x}`}
              x1={x}
              y1={viewBoxY}
              x2={x}
              y2={viewBoxY + viewBoxH}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {gridHorizontals.map((y) => (
            <line
              key={`oh-${y}`}
              x1={viewBoxX}
              y1={y}
              x2={viewBoxX + viewBoxW}
              y2={y}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>

        {/* Exact Act 1 capline (y=280) & baseline (y=520) architectural hairlines */}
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

        {/* Redraw Act 1 raw (t = 0) BEZIER wireframes with tight staggered pathLength sweep (B -> E -> Z -> I -> E -> R) */}
        {GLYPHS.map((glyph, gIdx) => {
          const drawStart = 0.5 + gIdx * 0.042;
          const drawEnd = drawStart + 0.15;
          const drawT = EASE_DRAW(rangeProgress(o, drawStart, drawEnd));
          if (drawT <= 0.001) return null;

          const rawD = subpathsToSvgD(glyph.raw);
          const isComplete = drawT >= 0.999;

          return (
            <path
              key={`outro-glyph-${glyph.id}`}
              d={rawD}
              fill="none"
              fillRule="evenodd"
              stroke="rgba(255, 255, 255, 0.4)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              pathLength={1}
              strokeDasharray={isComplete ? undefined : 1}
              strokeDashoffset={isComplete ? undefined : 1 - drawT}
            />
          );
        })}
      </svg>
    </div>
  );
}
