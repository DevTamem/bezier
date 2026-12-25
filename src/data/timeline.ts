import {
  GLYPHS,
  type ClosedSubpath,
  type HandleTarget,
  type Point,
  getHandlePoint,
  interpolateGlyph,
  lerp,
} from "./glyphs";

export type CursorTool = "move" | "direct" | "pen";

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface ActiveCursorState {
  id: string;
  x: number;
  y: number;
  tool: CursorTool;
  visible: boolean;
  gripping: boolean;
  telemetry?: {
    x: number;
    y: number;
    angleDeg: number;
    cubicSnippet: string;
  };
  grippedTarget?: {
    glyphIndex: number;
    groupIndex: number;
    target: HandleTarget;
  };
}

export interface GlyphRuntimeState {
  groupT: number[];
  subpaths: ClosedSubpath[];
  isSelected: boolean;
  isLocked: boolean;
  /** 0..1 bottom-to-top cascading wash fill progress on wide pull-back */
  fillWash: number;
  /** Group indices currently being actively sculpted or freshly gripped */
  activeGroups: Set<number>;
}

export interface TimelineSnapshot {
  progress: number;
  camera: CameraState;
  activeTargetLabel: string;
  showScrollPrompt: boolean;
  showTagline: boolean;
  taglineProgress: number;
  glyphStates: GlyphRuntimeState[];
  cursors: ActiveCursorState[];
}

/**
 * Reusable After Effects-grade cubic-bezier easing solver.
 * Uses Newton-Raphson iteration with binary-search fallback for exact t -> x(u) inversion.
 */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): (t: number) => number {
  const sampleX = (u: number) =>
    ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleY = (u: number) =>
    ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;
  const sampleDX = (u: number) =>
    (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;

  return (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    if (clamped === 0 || clamped === 1) return clamped;

    let u = clamped;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(u) - clamped;
      if (Math.abs(err) < 1e-6) return sampleY(u);
      const dx = sampleDX(u);
      if (Math.abs(dx) < 1e-6) break;
      u -= err / dx;
    }

    // Binary search fallback
    let lo = 0;
    let hi = 1;
    u = clamped;
    for (let i = 0; i < 12; i++) {
      const x = sampleX(u);
      if (Math.abs(x - clamped) < 1e-6) break;
      if (x < clamped) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
    return sampleY(u);
  };
}

/** Fast, confident AE whip-in with silky tight settle for curve sculpting */
const EASE_DRAG = cubicBezier(0.16, 1, 0.3, 1);
/** Smooth S-curve acceleration/deceleration for curved cursor travel arcs */
const EASE_TRAVEL = cubicBezier(0.76, 0, 0.24, 1);
/** Smooth deceleration out of R into the centered wide BEZIER reveal */
const EASE_PULLBACK = cubicBezier(0.16, 1, 0.3, 1);

export function rangeProgress(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return Math.max(0, Math.min(1, (p - start) / (end - start)));
}

interface CursorTask {
  glyphIndex: number;
  groupIndex: number;
  dragStart: number;
  dragEnd: number;
  tool: CursorTool;
  /** Direction (+1 or -1) for the quadratic Bézier arc arriving at this task */
  arcSign: 1 | -1;
}

interface CursorTrack {
  id: "C01" | "C02" | "C03";
  enterStart: number;
  entryPoint: Point;
  /** Time (Act 1 progress) when cursor finishes parking around the wide BEZIER wordmark */
  parkEnd: number;
  /** Artboard coordinate where cursor parks visibly around BEZIER for Act 2 handoff */
  parkPoint: Point;
  exitArcSign: 1 | -1;
  tasks: CursorTask[];
}

/**
 * 3 persistent relay cursors (C01, C02, C03) weaving continuously across all 17 sculptural groups.
 * Cross-letter overlap: C01 jumps ahead to start the next letter while C02/C03 finish the current one.
 * After finishing R, all 3 glide into balanced parked framing positions around BEZIER for the Act 2 merge.
 */
const CURSOR_TRACKS: CursorTrack[] = [
  {
    id: "C01",
    enterStart: 0.045,
    entryPoint: { x: 80, y: 170 },
    parkEnd: 0.935,
    parkPoint: { x: 1296, y: 224 },
    exitArcSign: -1,
    tasks: [
      { glyphIndex: 0, groupIndex: 0, dragStart: 0.085, dragEnd: 0.175, tool: "direct", arcSign: -1 }, // B upper bowl
      { glyphIndex: 1, groupIndex: 0, dragStart: 0.220, dragEnd: 0.312, tool: "direct", arcSign: -1 }, // E1 upper arm
      { glyphIndex: 2, groupIndex: 0, dragStart: 0.360, dragEnd: 0.470, tool: "direct", arcSign: -1 }, // Z right S-ribbon
      { glyphIndex: 3, groupIndex: 0, dragStart: 0.518, dragEnd: 0.595, tool: "direct", arcSign: -1 }, // I right waist
      { glyphIndex: 4, groupIndex: 1, dragStart: 0.630, dragEnd: 0.706, tool: "pen", arcSign: 1 },     // E2 spine/mid
      { glyphIndex: 5, groupIndex: 1, dragStart: 0.746, dragEnd: 0.826, tool: "direct", arcSign: -1 }, // R outer kick
    ],
  },
  {
    id: "C02",
    enterStart: 0.072,
    entryPoint: { x: 430, y: 630 },
    parkEnd: 0.945,
    parkPoint: { x: 1284, y: 586 },
    exitArcSign: 1,
    tasks: [
      { glyphIndex: 0, groupIndex: 1, dragStart: 0.120, dragEnd: 0.205, tool: "pen", arcSign: 1 },     // B pinched waist
      { glyphIndex: 1, groupIndex: 1, dragStart: 0.256, dragEnd: 0.346, tool: "pen", arcSign: 1 },     // E1 spine/mid
      { glyphIndex: 2, groupIndex: 1, dragStart: 0.400, dragEnd: 0.508, tool: "direct", arcSign: 1 },  // Z left S-ribbon
      { glyphIndex: 3, groupIndex: 1, dragStart: 0.548, dragEnd: 0.620, tool: "direct", arcSign: 1 },  // I left waist
      { glyphIndex: 4, groupIndex: 2, dragStart: 0.658, dragEnd: 0.734, tool: "direct", arcSign: 1 },  // E2 lower arm
      { glyphIndex: 5, groupIndex: 2, dragStart: 0.774, dragEnd: 0.848, tool: "pen", arcSign: 1 },     // R inner kick
    ],
  },
  {
    id: "C03",
    enterStart: 0.105,
    entryPoint: { x: 140, y: 610 },
    parkEnd: 0.925,
    parkPoint: { x: 148, y: 232 },
    exitArcSign: -1,
    tasks: [
      { glyphIndex: 0, groupIndex: 2, dragStart: 0.152, dragEnd: 0.238, tool: "direct", arcSign: 1 },  // B lower bowl
      { glyphIndex: 1, groupIndex: 2, dragStart: 0.292, dragEnd: 0.382, tool: "direct", arcSign: 1 },  // E1 lower arm
      { glyphIndex: 2, groupIndex: 2, dragStart: 0.440, dragEnd: 0.542, tool: "pen", arcSign: -1 },    // Z fillets
      { glyphIndex: 4, groupIndex: 0, dragStart: 0.588, dragEnd: 0.674, tool: "direct", arcSign: -1 }, // E2 upper arm
      { glyphIndex: 5, groupIndex: 0, dragStart: 0.712, dragEnd: 0.798, tool: "direct", arcSign: -1 }, // R swollen bowl
    ],
  },
];

/** Precomputed lookup: glyphIndex -> groupIndex -> { dragStart, dragEnd } */
const GROUP_WINDOWS: Array<Array<{ dragStart: number; dragEnd: number }>> =
  GLYPHS.map((g) => g.groupHandles.map(() => ({ dragStart: 0, dragEnd: 1 })));

for (const track of CURSOR_TRACKS) {
  for (const task of track.tasks) {
    GROUP_WINDOWS[task.glyphIndex][task.groupIndex] = {
      dragStart: task.dragStart,
      dragEnd: task.dragEnd,
    };
  }
}

/** Precomputed glyph-level first start and final lock time */
const GLYPH_BOUNDS_TIME = GLYPHS.map((_, gIdx) => {
  const wins = GROUP_WINDOWS[gIdx];
  const firstStart = Math.min(...wins.map((w) => w.dragStart));
  const lastEnd = Math.max(...wins.map((w) => w.dragEnd));
  return { firstStart, lastEnd };
});

function computeGlyphGroupT(glyphIndex: number, p: number): number[] {
  return GROUP_WINDOWS[glyphIndex].map((w) =>
    EASE_DRAG(rangeProgress(p, w.dragStart, w.dragEnd))
  );
}

/** Exact artboard coordinate of a task's handle at an arbitrary scroll progress `atP` */
function sampleTaskHandleAt(task: CursorTask, atP: number): Point {
  const glyph = GLYPHS[task.glyphIndex];
  const groupT = computeGlyphGroupT(task.glyphIndex, atP);
  const subpaths = interpolateGlyph(glyph, groupT);
  const handle = glyph.groupHandles[task.groupIndex];
  return getHandlePoint(subpaths, handle).point;
}

/** Smooth quadratic Bézier arc between two points (zero robotic straight lines) */
function evalQuadraticArc(
  from: Point,
  to: Point,
  arcSign: 1 | -1,
  easedT: number
): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) return to;

  const nx = -dy / dist;
  const ny = dx / dist;
  const bulge = Math.min(115, dist * 0.28) * arcSign;
  const ctrlX = (from.x + to.x) * 0.5 + nx * bulge;
  const ctrlY = (from.y + to.y) * 0.5 + ny * bulge;

  const inv = 1 - easedT;
  return {
    x: inv * inv * from.x + 2 * inv * easedT * ctrlX + easedT * easedT * to.x,
    y: inv * inv * from.y + 2 * inv * easedT * ctrlY + easedT * easedT * to.y,
  };
}

/** Evaluates all 3 persistent relay cursors with continuous curved arcs & 1:1 drag lock */
function evaluateRelayCursors(
  p: number,
  glyphStates: GlyphRuntimeState[]
): ActiveCursorState[] {
  const cursors: ActiveCursorState[] = [];
  let telemetryAssigned = false;

  for (const track of CURSOR_TRACKS) {
    if (p < track.enterStart) {
      continue;
    }

    const tasks = track.tasks;

    // 1. Entry travel arc into first task
    if (p < tasks[0].dragStart) {
      const toPt = sampleTaskHandleAt(tasks[0], tasks[0].dragStart);
      const u = EASE_TRAVEL(rangeProgress(p, track.enterStart, tasks[0].dragStart));
      const pos = evalQuadraticArc(track.entryPoint, toPt, tasks[0].arcSign, u);
      cursors.push({
        id: track.id,
        x: pos.x,
        y: pos.y,
        tool: u > 0.78 ? tasks[0].tool : "move",
        visible: true,
        gripping: false,
      });
      continue;
    }

    // 2. Post-sculpt park arc -> hold cleanly around BEZIER for Act 2 cursor merge handoff
    const lastTask = tasks[tasks.length - 1];
    if (p > lastTask.dragEnd) {
      const fromPt = sampleTaskHandleAt(lastTask, lastTask.dragEnd);
      const u = EASE_TRAVEL(rangeProgress(p, lastTask.dragEnd, track.parkEnd));
      const pos =
        p >= track.parkEnd
          ? track.parkPoint
          : evalQuadraticArc(fromPt, track.parkPoint, track.exitArcSign, u);
      cursors.push({
        id: track.id,
        x: pos.x,
        y: pos.y,
        tool: "move",
        visible: true,
        gripping: false,
      });
      continue;
    }

    // 3. Active drag or inter-task curved relay arc
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      if (p >= task.dragStart && p <= task.dragEnd) {
        // DRAG: locked 1:1 to exact moving control handle
        const glyph = GLYPHS[task.glyphIndex];
        const subpaths = glyphStates[task.glyphIndex].subpaths;
        const handle = glyph.groupHandles[task.groupIndex];
        const resolved = getHandlePoint(subpaths, handle);
        const pt = resolved.point;
        const anchor = resolved.anchor;
        const dx = pt.x - anchor.x;
        const dy = pt.y - anchor.y;
        const angleDeg =
          dx === 0 && dy === 0
            ? 0
            : ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;

        let telemetry: ActiveCursorState["telemetry"] | undefined;
        if (!telemetryAssigned) {
          telemetryAssigned = true;
          telemetry = {
            x: Math.round(pt.x),
            y: Math.round(pt.y),
            angleDeg,
            cubicSnippet: `C ${Math.round(resolved.segment.cp1.x)} ${Math.round(resolved.segment.cp1.y)} ${Math.round(resolved.segment.cp2.x)} ${Math.round(resolved.segment.cp2.y)}`,
          };
        }

        cursors.push({
          id: track.id,
          x: pt.x,
          y: pt.y,
          tool: task.tool,
          visible: true,
          gripping: true,
          telemetry,
          grippedTarget: {
            glyphIndex: task.glyphIndex,
            groupIndex: task.groupIndex,
            target: handle,
          },
        });
        break;
      }

      const nextTask = tasks[i + 1];
      if (nextTask && p > task.dragEnd && p < nextTask.dragStart) {
        // TRAVEL: curved Bézier arc from previous release point to next grip point
        const fromPt = sampleTaskHandleAt(task, task.dragEnd);
        const toPt = sampleTaskHandleAt(nextTask, nextTask.dragStart);
        const u = EASE_TRAVEL(rangeProgress(p, task.dragEnd, nextTask.dragStart));
        const pos = evalQuadraticArc(fromPt, toPt, nextTask.arcSign, u);
        cursors.push({
          id: track.id,
          x: pos.x,
          y: pos.y,
          tool: u > 0.78 ? nextTask.tool : "move",
          visible: true,
          gripping: false,
        });
        break;
      }
    }
  }

  return cursors;
}

/**
 * Continuous Catmull-Rom Camera Spine (0.04 -> 0.845).
 * No flat dead-stop holds: every point drifts smoothly forward across B -> E -> Z -> I -> E -> R.
 */
interface CameraKnot {
  p: number;
  x: number;
  y: number;
  zoom: number;
}

const CAMERA_SPLINE_KNOTS: CameraKnot[] = [
  { p: 0.0, x: 720, y: 400, zoom: 1.0 },
  { p: 0.045, x: 720, y: 400, zoom: 1.0 },
  { p: 0.115, x: 278, y: 396, zoom: 1.96 }, // B upper
  { p: 0.215, x: 320, y: 406, zoom: 2.04 }, // B -> E1 drift
  { p: 0.315, x: 472, y: 398, zoom: 1.94 }, // E1
  { p: 0.425, x: 636, y: 402, zoom: 2.18 }, // Z entry + diagonal punch
  { p: 0.505, x: 696, y: 398, zoom: 2.24 }, // Z S-curve peak -> I lead
  { p: 0.590, x: 822, y: 402, zoom: 1.96 }, // I
  { p: 0.680, x: 966, y: 398, zoom: 1.94 }, // E2
  { p: 0.775, x: 1142, y: 402, zoom: 2.02 }, // R bowl
  { p: 0.842, x: 1168, y: 400, zoom: 2.08 }, // R kick lock
];

function catmullRom1D(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number
): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleCameraSpline(p: number): CameraState {
  const knots = CAMERA_SPLINE_KNOTS;
  if (p <= knots[0].p) {
    return { x: knots[0].x, y: knots[0].y, zoom: knots[0].zoom };
  }
  const last = knots[knots.length - 1];
  if (p >= last.p) {
    return { x: last.x, y: last.y, zoom: last.zoom };
  }

  for (let i = 0; i < knots.length - 1; i++) {
    const k1 = knots[i];
    const k2 = knots[i + 1];
    if (p >= k1.p && p <= k2.p) {
      const k0 = knots[Math.max(0, i - 1)];
      const k3 = knots[Math.min(knots.length - 1, i + 2)];
      const localT = rangeProgress(p, k1.p, k2.p);
      return {
        x: catmullRom1D(k0.x, k1.x, k2.x, k3.x, localT),
        y: catmullRom1D(k0.y, k1.y, k2.y, k3.y, localT),
        zoom: Math.max(1.0, catmullRom1D(k0.zoom, k1.zoom, k2.zoom, k3.zoom, localT)),
      };
    }
  }
  return { x: 720, y: 400, zoom: 1.0 };
}

/**
 * Evaluates the living camera:
 * - Wide Void -> smooth spline entry
 * - Catmull-Rom continuous drift blended with forward-biased cursor centroid lead
 * - Silky AE pullback (0.84 -> 0.945) using cubicBezier(0.16, 1, 0.3, 1)
 */
function evaluateLivingCamera(
  p: number,
  cursors: ActiveCursorState[]
): CameraState {
  // Final silky pull-back reveal (0.84 -> 0.945)
  if (p >= 0.84) {
    const startCam = sampleCameraSpline(0.84);
    const pullT = EASE_PULLBACK(rangeProgress(p, 0.84, 0.945));
    return {
      x: lerp(startCam.x, 720, pullT),
      y: lerp(startCam.y, 400, pullT),
      zoom: lerp(startCam.zoom, 1.0, pullT),
    };
  }

  // Smooth zoom-in from Wide Void (0.0 -> 0.115) using AE travel curve
  if (p < 0.115) {
    const enterT = EASE_TRAVEL(rangeProgress(p, 0.045, 0.115));
    const targetB = sampleCameraSpline(0.115);
    return {
      x: lerp(720, targetB.x, enterT),
      y: lerp(400, targetB.y, enterT),
      zoom: lerp(1.0, targetB.zoom, enterT),
    };
  }

  const base = sampleCameraSpline(p);

  // Anticipatory forward-biased cursor centroid lead
  if (cursors.length > 0) {
    // Sort cursors left-to-right so leading/rightmost cursor carries extra anticipatory weight
    const sorted = [...cursors].sort((a, b) => a.x - b.x);
    let sumX = 0;
    let sumY = 0;
    let totalW = 0;
    sorted.forEach((c, idx) => {
      const leadBoost = idx === sorted.length - 1 ? 1.65 : 1.0;
      const gripWeight = c.gripping ? 1.15 : 1.0;
      const w = leadBoost * gripWeight;
      sumX += c.x * w;
      sumY += c.y * w;
      totalW += w;
    });

    const centroidX = sumX / totalW;
    const centroidY = sumY / totalW;

    // Smoothly envelope the cursor-lead influence in/out so there are zero jumps
    const leadIn = EASE_TRAVEL(rangeProgress(p, 0.115, 0.16));
    const leadOut = 1 - EASE_TRAVEL(rangeProgress(p, 0.79, 0.84));
    const leadWeight = 0.24 * leadIn * leadOut;

    return {
      x: lerp(base.x, centroidX + 18, leadWeight),
      y: lerp(base.y, lerp(400, centroidY, 0.35), leadWeight),
      zoom: base.zoom,
    };
  }

  return base;
}

function getActiveTargetLabel(p: number, glyphStates: GlyphRuntimeState[]): string {
  if (p < 0.05) return "STAGE_00 [WIDE_VOID]";
  if (p >= 0.945) return "WORDMARK [LOCKED]";
  if (p >= 0.848) return "STAGE_07 [PULL_BACK]";

  // Report the leading (rightmost) actively sculpting glyph
  for (let i = GLYPHS.length - 1; i >= 0; i--) {
    if (glyphStates[i].activeGroups.size > 0) {
      return GLYPHS[i].code;
    }
  }
  for (let i = 0; i < GLYPHS.length; i++) {
    if (!glyphStates[i].isLocked) {
      return GLYPHS[i].code;
    }
  }
  return "WORDMARK [LOCKED]";
}

export function evaluateTimeline(rawProgress: number): TimelineSnapshot {
  const p = Math.max(0, Math.min(1, rawProgress));

  const glyphStates: GlyphRuntimeState[] = GLYPHS.map((glyph, gIdx) => {
    const groupT = computeGlyphGroupT(gIdx, p);
    const subpaths = interpolateGlyph(glyph, groupT);
    const { firstStart, lastEnd } = GLYPH_BOUNDS_TIME[gIdx];
    const activeGroups = new Set<number>();

    GROUP_WINDOWS[gIdx].forEach((w, grpIdx) => {
      if (p >= w.dragStart && p < w.dragEnd) {
        activeGroups.add(grpIdx);
      }
    });

    // Crisp frame-cut completion state once the final segment reaches 1.0
    const isLocked = p >= lastEnd;
    const isSelected = p >= firstStart - 0.01 && p < lastEnd;

    // Fast cascading bottom-to-top wash fill on wide pull-back (B -> E -> Z -> I -> E -> R)
    const washStart = 0.89 + gIdx * 0.008;
    const washEnd = washStart + 0.03;
    const fillWash = EASE_PULLBACK(rangeProgress(p, washStart, washEnd));

    return {
      groupT,
      subpaths,
      isSelected,
      isLocked,
      fillWash,
      activeGroups,
    };
  });

  const cursors = evaluateRelayCursors(p, glyphStates);
  const camera = evaluateLivingCamera(p, cursors);

  return {
    progress: p,
    camera,
    activeTargetLabel: getActiveTargetLabel(p, glyphStates),
    showScrollPrompt: p < 0.03,
    showTagline: p >= 0.952,
    taglineProgress: rangeProgress(p, 0.952, 0.992),
    glyphStates,
    cursors,
  };
}
