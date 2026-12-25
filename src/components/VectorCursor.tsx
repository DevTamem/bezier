"use client";

import type { ActiveCursorState, CursorTool } from "@/data/timeline";

export interface ScreenCursor extends ActiveCursorState {
  screenX: number;
  screenY: number;
}

interface VectorCursorProps {
  cursors: ScreenCursor[];
}

function pad4(n: number): string {
  const clamped = Math.max(0, Math.round(n));
  return clamped.toString().padStart(4, "0");
}

function CursorSvg({
  tool,
  gripping,
}: {
  tool: CursorTool;
  gripping: boolean;
}) {
  if (tool === "pen") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        className="block overflow-visible"
      >
        {/* Tip sits cleanly at (0, 0) */}
        <path
          d="M0 0 L12 5 L8.5 8.5 L14 14 L12 16 L6.5 10.5 L5 12 Z"
          fill={gripping ? "#FFFFFF" : "#000000"}
          stroke="#FFFFFF"
          strokeWidth="1"
          shapeRendering="geometricPrecision"
        />
        <line
          x1="0"
          y1="0"
          x2="5.5"
          y2="5.5"
          stroke={gripping ? "#000000" : "#FFFFFF"}
          strokeWidth="1"
        />
        <circle
          cx="6"
          cy="6"
          r="1.1"
          fill={gripping ? "#000000" : "#FFFFFF"}
        />
      </svg>
    );
  }

  if (tool === "direct") {
    return (
      <svg
        width="16"
        height="18"
        viewBox="0 0 16 18"
        fill="none"
        className="block overflow-visible"
      >
        {/* Direct Selection hollow white vector arrow, tip at (0, 0) */}
        <path
          d="M0 0 L0 15.5 L4.2 11.8 L7.4 17.2 L9.4 16.1 L6.2 10.8 L11.8 10.8 Z"
          fill={gripping ? "#FFFFFF" : "#000000"}
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeLinejoin="miter"
        />
      </svg>
    );
  }

  // Move arrow: stark solid white pointer, tip at (0, 0)
  return (
    <svg
      width="16"
      height="18"
      viewBox="0 0 16 18"
      fill="none"
      className="block overflow-visible"
    >
      <path
        d="M0 0 L0 15 L4.2 11.4 L10.8 11.4 Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="1"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function VectorCursorLayer({ cursors }: VectorCursorProps) {
  if (cursors.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      style={{ mixBlendMode: "difference" }}
      aria-hidden="true"
    >
      {cursors.map((cursor) => (
        <div
          key={cursor.id}
          className="absolute left-0 top-0"
          style={{
            transform: `translate3d(${cursor.screenX.toFixed(2)}px, ${cursor.screenY.toFixed(2)}px, 0)`,
          }}
        >
          {/* Tighten pointer scale slightly on drag to sell click-and-hold tension; tip stays locked at (0,0) */}
          <div
            style={{
              transform: cursor.gripping ? "scale(0.92)" : "scale(1)",
              transformOrigin: "0 0",
            }}
          >
            <CursorSvg tool={cursor.tool} gripping={cursor.gripping} />
          </div>

          {cursor.telemetry && (
            <div className="ml-4 mt-1.5 flex flex-col gap-0.5 whitespace-nowrap font-mono text-[10px] leading-[1.2] tracking-[0.06em] text-white/85">
              <span>
                X:{pad4(cursor.telemetry.x)} Y:{pad4(cursor.telemetry.y)}
              </span>
              <span className="text-white/60">
                {cursor.telemetry.cubicSnippet}
              </span>
              <span className="text-white/60">
                ANG {cursor.telemetry.angleDeg.toFixed(1).padStart(5, "0")}DEG
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
