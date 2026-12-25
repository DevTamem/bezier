"use client";

import { motion } from "motion/react";
import type { CameraState } from "@/data/timeline";

interface HudTelemetryProps {
  progress: number;
  camera: CameraState;
  actLabel: string;
  activeTargetLabel: string;
  showScrollPrompt: boolean;
}

export function HudTelemetry({
  progress,
  camera,
  actLabel,
  activeTargetLabel,
  showScrollPrompt,
}: HudTelemetryProps) {
  const zoomPercent = Math.round(camera.zoom * 100);
  const progressFormatted = (progress * 100).toFixed(1).padStart(4, "0");
  const camX = Math.round(camera.x).toString().padStart(4, "0");
  const camY = Math.round(camera.y).toString().padStart(4, "0");

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 select-none font-mono text-[10px] uppercase tracking-[0.14em] text-white/60 sm:text-[11px]"
      style={{ mixBlendMode: "difference" }}
      aria-hidden="true"
    >
      {/* Top-Left Readout */}
      <div className="absolute left-5 top-5 flex flex-col gap-1 sm:left-7 sm:top-6">
        <div className="flex items-center gap-2 text-white">
          <span>BEZIER</span>
          <span className="text-white/40">/</span>
          <span className="text-white/70">{actLabel}</span>
        </div>
        <div>
          <span className="text-white/45">TARGET: </span>
          <span className="text-white/90">{activeTargetLabel}</span>
        </div>
      </div>

      {/* Top-Right Readout */}
      <div className="absolute right-5 top-5 flex flex-col items-end gap-1 sm:right-7 sm:top-6">
        <div>
          <span className="text-white/45">ZOOM: </span>
          <span className="tabular-nums text-white/95">{zoomPercent}%</span>
        </div>
        <div className="tabular-nums text-white/50">
          XY {camX} {camY}
        </div>
      </div>

      {/* Bottom-Left Readout (offset above Next.js dev indicator badge) */}
      <div className="absolute bottom-14 left-5 hidden sm:block sm:bottom-14 sm:left-7">
        <span className="text-white/45">MODE: </span>
        <span className="text-white/75">CUBIC_INTERP</span>
      </div>

      {/* Bottom-Center Initial Scroll Prompt (hard binary cut) */}
      {showScrollPrompt && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-[11px] tracking-[0.28em] text-white/80">
          SCROLL TO EDIT
        </div>
      )}

      {/* Bottom-Right Scroll Progress */}
      <div className="absolute bottom-5 right-5 tabular-nums sm:bottom-6 sm:right-7">
        <span className="text-white/90">{progressFormatted}%</span>
      </div>

      {/* Razor-thin 1px bottom progress bar */}
      <div className="fixed bottom-0 left-0 right-0 h-px bg-white/15">
        <motion.div
          className="h-full w-full origin-left bg-white"
          style={{ scaleX: progress }}
          transition={{ duration: 0 }}
        />
      </div>
    </div>
  );
}
