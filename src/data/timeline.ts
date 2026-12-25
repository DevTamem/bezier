import {
  GLYPHS,
  type HandleTarget,
  type Point,
  getHandlePoint,
  interpolateGlyph,
  lerp,
  lerpPoint,
} from "./glyphs";

export type CursorTool = "move" | "direct" | "pen";

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface CameraKeyframe {
  p: number; // scroll progress 0..1
  x: number;
  y: number;
  zoom: number;
}

export interface GlyphTrack {
  glyphIndex: number;
  /** Hard-cut reveal of bounding box & anchors */
  selectStart: number;
  /** Start of cubic Bézier morph (t = 0) */
  morphStart: number;
  /** End of cubic Bézier morph (t = 1) & hard-cut snap to solid #FFFFFF */
  morphEnd: number;
  /** Hard-cut hide of bounding box & handles */
  selectEnd: number;
}

export interface ActiveCursorState {
  id: string;
  x: number;
  y: number;
  tool: CursorTool;
  visible: boolean;
  gripping: boolean;
  /** Optional telemetry attached to primary cursor during active sculpt */
  telemetry?: {
    x: number;
    y: number;
    angleDeg: number;
    cubicSnippet: string;
  };
  /** Gripped anchor coordinate for snapping hollow -> solid */
  grippedTarget?: {
    glyphIndex: number;
    target: HandleTarget;
  };
}

export interface TimelineSnapshot {
  progress: number;
  camera: CameraState;
  activeTargetLabel: string;
  showScrollPrompt: boolean;
  showTagline: boolean;
  taglineProgress: number;
  glyphStates: Array<{
    t: number;
    isSelected: boolean;
    isLocked: boolean;
    showHandles: boolean;
  }>;
  cursors: ActiveCursorState[];
}

/** Smooth cubic Hermite ease for plotted mathematical camera moves */
function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Tight CNC-like deceleration for cursor approach/exit (zero wobble, dead stop) */
function easeOutQuart(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 4);
}

/** Remap progress into [0, 1] over [start, end] */
export function rangeProgress(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return Math.max(0, Math.min(1, (p - start) / (end - start)));
}

/**
 * Macro Camera Keyframes across Act 1 (0% -> 100%)
 * 0.00 - 0.08: Wide Void
 * 0.08 - 0.28: Macro B
 * 0.28 - 0.44: Pan E1
 * 0.44 - 0.62: Macro Z (with diagonal zoom punch)
 * 0.62 - 0.72: Pan I & E2
 * 0.72 - 0.86: Macro R
 * 0.86 - 0.94: Pull-Back Reveal
 * 0.94 - 1.00: Settle
 */
export const CAMERA_KEYFRAMES: CameraKeyframe[] = [
  { p: 0.0, x: 720, y: 400, zoom: 1.0 },
  { p: 0.075, x: 720, y: 400, zoom: 1.0 },

  // Macro B
  { p: 0.125, x: 282, y: 400, zoom: 4.85 },
  { p: 0.255, x: 282, y: 400, zoom: 5.05 },

  // Pan E1
  { p: 0.305, x: 470, y: 400, zoom: 4.7 },
  { p: 0.415, x: 470, y: 400, zoom: 4.7 },

  // Macro Z (zoom punch on diagonal)
  { p: 0.465, x: 660, y: 400, zoom: 4.8 },
  { p: 0.535, x: 660, y: 400, zoom: 5.45 },
  { p: 0.595, x: 660, y: 400, zoom: 4.95 },

  // Brisk pan I & E2
  { p: 0.632, x: 815, y: 400, zoom: 4.65 },
  { p: 0.662, x: 815, y: 400, zoom: 4.65 },
  { p: 0.682, x: 960, y: 400, zoom: 4.55 },
  { p: 0.712, x: 960, y: 400, zoom: 4.55 },

  // Macro R
  { p: 0.748, x: 1155, y: 400, zoom: 4.85 },
  { p: 0.842, x: 1155, y: 400, zoom: 5.0 },

  // Pull-back reveal
  { p: 0.935, x: 720, y: 400, zoom: 1.0 },
  { p: 1.0, x: 720, y: 400, zoom: 1.0 },
];

export const GLYPH_TRACKS: GlyphTrack[] = [
  // B
  {
    glyphIndex: 0,
    selectStart: 0.115,
    morphStart: 0.145,
    morphEnd: 0.252,
    selectEnd: 0.262,
  },
  // E1
  {
    glyphIndex: 1,
    selectStart: 0.3,
    morphStart: 0.322,
    morphEnd: 0.412,
    selectEnd: 0.422,
  },
  // Z
  {
    glyphIndex: 2,
    selectStart: 0.46,
    morphStart: 0.485,
    morphEnd: 0.592,
    selectEnd: 0.602,
  },
  // I
  {
    glyphIndex: 3,
    selectStart: 0.625,
    morphStart: 0.635,
    morphEnd: 0.664,
    selectEnd: 0.669,
  },
  // E2
  {
    glyphIndex: 4,
    selectStart: 0.674,
    morphStart: 0.684,
    morphEnd: 0.714,
    selectEnd: 0.719,
  },
  // R
  {
    glyphIndex: 5,
    selectStart: 0.742,
    morphStart: 0.764,
    morphEnd: 0.842,
    selectEnd: 0.858,
  },
];

function evaluateCamera(p: number): CameraState {
  if (p <= CAMERA_KEYFRAMES[0].p) {
    const k = CAMERA_KEYFRAMES[0];
    return { x: k.x, y: k.y, zoom: k.zoom };
  }
  const last = CAMERA_KEYFRAMES[CAMERA_KEYFRAMES.length - 1];
  if (p >= last.p) {
    return { x: last.x, y: last.y, zoom: last.zoom };
  }
  for (let i = 0; i < CAMERA_KEYFRAMES.length - 1; i++) {
    const a = CAMERA_KEYFRAMES[i];
    const b = CAMERA_KEYFRAMES[i + 1];
    if (p >= a.p && p <= b.p) {
      const localT = easeInOutCubic(rangeProgress(p, a.p, b.p));
      return {
        x: lerp(a.x, b.x, localT),
        y: lerp(a.y, b.y, localT),
        zoom: lerp(a.zoom, b.zoom, localT),
      };
    }
  }
  return { x: 720, y: 400, zoom: 1.0 };
}

/** Offsets for cursor entry/exit waypoints relative to target handle */
const APPROACH_OFFSETS: Point[] = [
  { x: -72, y: -58 },
  { x: 78, y: 54 },
  { x: 64, y: -62 },
];

const EXIT_OFFSETS: Point[] = [
  { x: -160, y: -120 },
  { x: 180, y: 110 },
  { x: 150, y: -130 },
];

function evaluateCursors(
  p: number,
  glyphMorphT: number[]
): ActiveCursorState[] {
  // Hidden in wide void and after pull-back exit
  if (p < 0.095 || p > 0.915) {
    return [];
  }

  // Pull-back exit phase (0.858 -> 0.915): cursors release R's handles and drift cleanly off-screen
  if (p >= 0.858) {
    const exitT = easeOutQuart(rangeProgress(p, 0.858, 0.915));
    const rGlyph = GLYPHS[5];
    const rSubpaths = interpolateGlyph(rGlyph, 1);
    return rGlyph.featuredHandles.map((handle, idx) => {
      const startPt = getHandlePoint(rSubpaths, handle).point;
      const offset = EXIT_OFFSETS[idx % EXIT_OFFSETS.length];
      const pos = lerpPoint(
        startPt,
        { x: startPt.x + offset.x, y: startPt.y + offset.y },
        exitT
      );
      return {
        id: `cursor-${idx}`,
        x: pos.x,
        y: pos.y,
        tool: "move",
        visible: true,
        gripping: false,
      };
    });
  }

  // Find active or transitioning glyph track
  let activeTrackIdx = 0;
  for (let i = 0; i < GLYPH_TRACKS.length; i++) {
    const track = GLYPH_TRACKS[i];
    const nextTrack = GLYPH_TRACKS[i + 1];
    if (p <= track.selectEnd) {
      activeTrackIdx = i;
      break;
    }
    if (nextTrack && p < nextTrack.selectStart) {
      // Transitioning between glyph i and glyph i+1
      const transT = easeInOutCubic(
        rangeProgress(p, track.selectEnd, nextTrack.selectStart)
      );
      const prevGlyph = GLYPHS[track.glyphIndex];
      const nextGlyph = GLYPHS[nextTrack.glyphIndex];
      const prevSub = interpolateGlyph(prevGlyph, 1);
      const nextSub = interpolateGlyph(nextGlyph, 0);

      const count = Math.max(
        prevGlyph.featuredHandles.length,
        nextGlyph.featuredHandles.length
      );
      const cursors: ActiveCursorState[] = [];
      for (let c = 0; c < count; c++) {
        const fromHandle =
          prevGlyph.featuredHandles[c % prevGlyph.featuredHandles.length];
        const toHandle =
          nextGlyph.featuredHandles[c % nextGlyph.featuredHandles.length];
        const fromPt = getHandlePoint(prevSub, fromHandle).point;
        const toPt = getHandlePoint(nextSub, toHandle).point;
        const pos = lerpPoint(fromPt, toPt, transT);
        cursors.push({
          id: `cursor-${c}`,
          x: pos.x,
          y: pos.y,
          tool: transT > 0.78 ? "direct" : "move",
          visible: true,
          gripping: false,
        });
      }
      return cursors;
    }
    activeTrackIdx = i;
  }

  const track = GLYPH_TRACKS[activeTrackIdx];
  const glyph = GLYPHS[track.glyphIndex];
  const t = glyphMorphT[track.glyphIndex];
  const subpaths = interpolateGlyph(glyph, t);

  // Initial entry into B (0.095 -> 0.145)
  if (activeTrackIdx === 0 && p < track.morphStart) {
    const approachT = easeOutQuart(rangeProgress(p, 0.095, track.morphStart));
    return glyph.featuredHandles.map((handle, idx) => {
      const targetPt = getHandlePoint(subpaths, handle).point;
      const offset = APPROACH_OFFSETS[idx % APPROACH_OFFSETS.length];
      const startPt = { x: targetPt.x + offset.x, y: targetPt.y + offset.y };
      const pos = lerpPoint(startPt, targetPt, approachT);
      return {
        id: `cursor-${idx}`,
        x: pos.x,
        y: pos.y,
        tool: approachT > 0.72 ? "direct" : "move",
        visible: true,
        gripping: approachT >= 0.99,
        grippedTarget:
          approachT >= 0.99
            ? { glyphIndex: track.glyphIndex, target: handle }
            : undefined,
      };
    });
  }

  // Approach within selectStart -> morphStart for glyphs 1..5
  const isMorphing = p >= track.morphStart && p <= track.morphEnd;
  const isPostLock = p > track.morphEnd;

  return glyph.featuredHandles.map((handle, idx) => {
    const resolved = getHandlePoint(subpaths, handle);
    const pt = resolved.point;
    const anchor = resolved.anchor;
    const dx = pt.x - anchor.x;
    const dy = pt.y - anchor.y;
    const angleDeg =
      dx === 0 && dy === 0
        ? 0
        : ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;

    // Primary cursor gets live-ticking coordinate + cubic handle telemetry during morph
    const telemetry =
      idx === 0 && isMorphing
        ? {
            x: Math.round(pt.x),
            y: Math.round(pt.y),
            angleDeg,
            cubicSnippet: `C ${Math.round(resolved.segment.cp1.x)} ${Math.round(resolved.segment.cp1.y)} ${Math.round(resolved.segment.cp2.x)} ${Math.round(resolved.segment.cp2.y)}`,
          }
        : undefined;

    const tool: CursorTool = isPostLock
      ? "move"
      : idx === 2
        ? "pen"
        : "direct";

    return {
      id: `cursor-${idx}`,
      x: pt.x,
      y: pt.y,
      tool,
      visible: true,
      gripping: isMorphing,
      telemetry,
      grippedTarget: isMorphing
        ? { glyphIndex: track.glyphIndex, target: handle }
        : undefined,
    };
  });
}

function getActiveTargetLabel(p: number): string {
  if (p < 0.08) return "STAGE_00 [WIDE_VOID]";
  if (p < 0.28) return GLYPHS[0].code;
  if (p < 0.44) return GLYPHS[1].code;
  if (p < 0.62) return GLYPHS[2].code;
  if (p < 0.672) return GLYPHS[3].code;
  if (p < 0.72) return GLYPHS[4].code;
  if (p < 0.86) return GLYPHS[5].code;
  if (p < 0.94) return "STAGE_07 [PULL_BACK]";
  return "WORDMARK [LOCKED]";
}

export function evaluateTimeline(rawProgress: number): TimelineSnapshot {
  const p = Math.max(0, Math.min(1, rawProgress));
  const camera = evaluateCamera(p);

  const glyphMorphT = GLYPH_TRACKS.map((track) =>
    easeInOutCubic(rangeProgress(p, track.morphStart, track.morphEnd))
  );

  const glyphStates = GLYPH_TRACKS.map((track, idx) => {
    const t = glyphMorphT[idx];
    // Hard binary frame cuts for selection bounding boxes, handles, and solid fill lock
    const isSelected = p >= track.selectStart && p < track.selectEnd;
    const isLocked = p >= track.morphEnd;
    const showHandles = p >= track.selectStart && p < track.morphEnd;
    return { t, isSelected, isLocked, showHandles };
  });

  const cursors = evaluateCursors(p, glyphMorphT);

  return {
    progress: p,
    camera,
    activeTargetLabel: getActiveTargetLabel(p),
    showScrollPrompt: p < 0.035,
    showTagline: p >= 0.94,
    taglineProgress: rangeProgress(p, 0.94, 0.985),
    glyphStates,
    cursors,
  };
}
