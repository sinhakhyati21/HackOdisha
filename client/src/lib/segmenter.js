// Finds where each sign starts and ends from hand motion (PLAN.md §2).
// Feed it tracker frames; it returns { type: 'start' } and { type: 'end', frames }.
// All distances are in shoulder widths (SW), so it works at any camera distance.
import { POSE } from './landmarks.js';

// PLAN.md gives per-frame speeds at ~30 fps (start 0.02, end 0.008 SW/frame).
// We use per-second values so a slow laptop (15 fps) behaves the same.
export const DEFAULTS = {
  startSpeed: 0.6, // SW/s  (0.02 SW/frame × 30)
  startFrames: 3, // speed above startSpeed for this many frames in a row
  endSpeed: 0.24, // SW/s  (0.008 SW/frame × 30)
  endStillMs: 300, // hands slower than endSpeed this long = sign over
  minMs: 250, // shorter segments are ignored
  maxMs: 4000, // force an end so one long movement can't block everything
  preRoll: 4, // frames kept from just before the start (the sign's first position)
};

/** Shoulder width in pixels, or null if the shoulders aren't visible. */
export function shoulderWidth(pose) {
  const l = pose?.[POSE.L_SHOULDER];
  const r = pose?.[POSE.R_SHOULDER];
  if (!l || !r || l.v < 0.3 || r.v < 0.3) return null;
  return Math.hypot(l.x - r.x, l.y - r.y) || null;
}

/** Y of the "hands down" line: hips if visible, else an estimate below the shoulders. */
function restLine(pose, sw) {
  const lh = pose?.[POSE.L_HIP];
  const rh = pose?.[POSE.R_HIP];
  if (lh && rh && lh.v > 0.5 && rh.v > 0.5) return (lh.y + rh.y) / 2;
  const ls = pose?.[POSE.L_SHOULDER];
  const rs = pose?.[POSE.R_SHOULDER];
  if (ls && rs) return (ls.y + rs.y) / 2 + 1.6 * sw; // most webcams don't show the hips
  return Infinity;
}

/** Are any hands raised (visible and above the rest line)? */
export function handsUp(frame, sw) {
  const line = restLine(frame.pose, sw);
  return [frame.right, frame.left].some((hand) => hand && hand[0].y < line);
}

export function createSegmenter(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  let sw = null; // smoothed shoulder width
  let prev = null;
  let recent = []; // last few frames before a sign starts
  let fastCount = 0;
  let signing = false;
  let frames = [];
  let stillSince = null;

  function speedOf(frame) {
    if (!prev || !sw) return 0;
    const dt = (frame.t - prev.t) / 1000;
    if (dt <= 0) return 0;
    let moved = 0;
    for (const side of ['right', 'left']) {
      const a = prev[side];
      const b = frame[side];
      if (a && b) moved = Math.max(moved, Math.hypot(b[0].x - a[0].x, b[0].y - a[0].y));
    }
    return moved / sw / dt;
  }

  function finish(reason) {
    const segment = frames;
    signing = false;
    frames = [];
    stillSince = null;
    fastCount = 0;
    recent = [];
    const ms = segment.length ? segment.at(-1).t - segment[0].t : 0;
    if (ms < cfg.minMs) return { type: 'cancel', reason: 'too short' };
    return { type: 'end', frames: segment, reason, ms };
  }

  return {
    get signing() {
      return signing;
    },

    /** Add one tracker frame. Returns an event or null. */
    push(frame) {
      const measured = shoulderWidth(frame.pose);
      if (measured) sw = sw ? sw * 0.8 + measured * 0.2 : measured;
      const speed = speedOf(frame);
      prev = frame;
      const up = sw ? handsUp(frame, sw) : Boolean(frame.right || frame.left);

      if (!signing) {
        recent.push(frame);
        if (recent.length > cfg.preRoll) recent.shift();
        fastCount = up && speed > cfg.startSpeed ? fastCount + 1 : 0;
        if (fastCount >= cfg.startFrames) {
          signing = true;
          frames = [...recent];
          stillSince = null;
          return { type: 'start' };
        }
        return null;
      }

      frames.push(frame);
      if (!up) return finish('hands down');
      if (frame.t - frames[0].t > cfg.maxMs) return finish('too long');
      if (speed < cfg.endSpeed) {
        stillSince ??= frame.t;
        if (frame.t - stillSince >= cfg.endStillMs) return finish('pause');
      } else {
        stillSince = null;
      }
      return null;
    },

    reset() {
      signing = false;
      frames = [];
      recent = [];
      prev = null;
      fastCount = 0;
      stillSince = null;
    },
  };
}
