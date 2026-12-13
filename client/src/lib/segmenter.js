// Finds where each sign starts and ends from hand motion (PLAN.md §2).
// Feed it tracker frames; it returns { type: 'start' }, { type: 'end', frames } or { type: 'cancel' }.
// All distances are in shoulder widths (SW), so it works at any camera distance.
//
// A sign ends when:
//   1. the hands pause briefly (200 ms), or drop / leave the frame, or
//   2. "flowing" signing: the movement slows down AND the handshape or the hand's place on
//      the body (head / chest / low) has changed and stayed changed for a few frames.
//      The old sign ends where the change began and the new one continues without a pause.
//      Repeated movements (tapping twice) keep the same shape and place, so they aren't split.
import { POSE } from './landmarks.js';
import { handshape } from './features.js';

// PLAN.md gives per-frame speeds at ~30 fps (start 0.02, end 0.008 SW/frame).
// We use per-second values so a slow laptop (15 fps) behaves the same.
export const DEFAULTS = {
  startSpeed: 0.6, // SW/s  (0.02 SW/frame × 30)
  startFrames: 3, // speed above startSpeed for this many frames in a row
  endSpeed: 0.24, // SW/s  (0.008 SW/frame × 30)
  endStillMs: 200, // hands slower than endSpeed this long = sign over
  dipRatio: 0.45, // "slowing down" = speed below this share of the sign's peak speed
  changeFrames: 4, // a new handshape / place must hold this many frames to count
  minMs: 250, // shorter segments are ignored
  maxMs: 4000, // force an end so one long movement can't block everything
  preRoll: 4, // frames kept from just before the start (the sign's first position)
  downMs: 0, // hands down / out of frame this long = sign over (0 = at once)
};

/** Shoulder width in pixels, or null if the shoulders aren't visible. */
export function shoulderWidth(pose) {
  const l = pose?.[POSE.L_SHOULDER];
  const r = pose?.[POSE.R_SHOULDER];
  if (!l || !r || l.v < 0.3 || r.v < 0.3) return null;
  return Math.hypot(l.x - r.x, l.y - r.y) || null;
}

function shoulderY(pose) {
  const l = pose?.[POSE.L_SHOULDER];
  const r = pose?.[POSE.R_SHOULDER];
  return l && r ? (l.y + r.y) / 2 : null;
}

/** Y of the "hands down" line: hips if visible, else an estimate below the shoulders. */
function restLine(pose, sw) {
  const lh = pose?.[POSE.L_HIP];
  const rh = pose?.[POSE.R_HIP];
  if (lh && rh && lh.v > 0.5 && rh.v > 0.5) return (lh.y + rh.y) / 2;
  const sy = shoulderY(pose);
  return sy !== null ? sy + 1.6 * sw : Infinity; // most webcams don't show the hips
}

/** Are any hands raised (visible and above the rest line)? */
export function handsUp(frame, sw) {
  const line = restLine(frame.pose, sw);
  return [frame.right, frame.left].some((hand) => hand && hand[0].y < line);
}

/** Coarse "what the hands look like" key: handshape + place + number of hands. */
export function poseKey(frame, sw) {
  const hand = frame.right || frame.left;
  if (!hand) return 'none';
  const sy = shoulderY(frame.pose);
  let zone = 'chest';
  if (sy !== null && sw) {
    const y = (hand[9].y - sy) / sw;
    zone = y < -0.4 ? 'head' : y < 0.9 ? 'chest' : 'low';
  }
  const count = frame.right && frame.left ? 2 : 1;
  return `${handshape(hand)}|${zone}|${count}`;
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
  let downSince = null;
  let peak = 0; // fastest speed in the current sign
  let signKey = null; // the current sign's handshape + place
  let candidate = null; // { key, index }: a different look that may be the next sign
  let candidateCount = 0;

  function fallbackSw(frame) {
    const hand = frame.right || frame.left;
    if (hand?.[0] && hand?.[9]) {
      const palm = Math.hypot(hand[9].x - hand[0].x, hand[9].y - hand[0].y);
      if (palm > 5) return palm * 2.8;
    }
    return frame.w ? frame.w * 0.35 : null;
  }

  function speedOf(frame, activeSw) {
    if (!prev || !activeSw) return 0;
    const dt = (frame.t - prev.t) / 1000;
    if (dt <= 0) return 0;
    let moved = 0;
    for (const side of ['right', 'left']) {
      const a = prev[side];
      const b = frame[side];
      if (a && b) {
        moved = Math.max(moved, Math.hypot(b[0].x - a[0].x, b[0].y - a[0].y));
        // Include fingertip articulation so finger-only signs aren't prematurely ended
        if (a[8] && b[8]) moved = Math.max(moved, Math.hypot(b[8].x - a[8].x, b[8].y - a[8].y) * 0.7);
        if (a[12] && b[12]) moved = Math.max(moved, Math.hypot(b[12].x - a[12].x, b[12].y - a[12].y) * 0.7);
      }
    }
    return moved / activeSw / dt;
  }

  function startSign(initial) {
    signing = true;
    frames = initial;
    stillSince = null;
    downSince = null;
    peak = 0;
    signKey = null;
    candidate = null;
    candidateCount = 0;
  }

  function packageSegment(segment, reason) {
    const ms = segment.length ? segment.at(-1).t - segment[0].t : 0;
    if (ms < cfg.minMs) return { type: 'cancel', reason: 'too short' };
    return { type: 'end', frames: segment, reason, ms };
  }

  function finish(reason) {
    const segment = frames;
    signing = false;
    frames = [];
    stillSince = null;
    fastCount = 0;
    recent = [];
    return packageSegment(segment, reason);
  }

  /** End the current sign where the new handshape/place began; keep signing from there. */
  function split() {
    const { key, index } = candidate;
    const event = packageSegment(frames.slice(0, index), 'change');
    startSign(frames.slice(index));
    signKey = key;
    return event.type === 'end' ? { ...event, continues: true } : null;
  }

  return {
    get signing() {
      return signing;
    },

    /** Add one tracker frame. Returns an event or null. */
    push(frame) {
      const measured = shoulderWidth(frame.pose);
      if (measured) sw = sw ? sw * 0.8 + measured * 0.2 : measured;
      const activeSw = sw || fallbackSw(frame);
      const speed = speedOf(frame, activeSw);
      prev = frame;
      const up = sw ? handsUp(frame, sw) : Boolean(frame.right || frame.left);

      if (!signing) {
        recent.push(frame);
        if (recent.length > cfg.preRoll) recent.shift();
        fastCount = up && speed > cfg.startSpeed ? fastCount + 1 : 0;
        if (fastCount >= cfg.startFrames) {
          startSign([...recent]);
          return { type: 'start' };
        }
        return null;
      }

      frames.push(frame);
      if (up) downSince = null;
      else {
        downSince ??= frame.t;
        if (frame.t - downSince >= cfg.downMs) return finish('hands down');
      }
      if (frame.t - frames[0].t > cfg.maxMs) return finish('too long');

      // 1. A short pause ends the sign.
      if (speed < cfg.endSpeed) {
        stillSince ??= frame.t;
        if (frame.t - stillSince >= cfg.endStillMs) return finish('pause');
      } else {
        stillSince = null;
      }

      // 2. Flowing into the next sign: a new handshape/place that holds while the hands slow.
      peak = Math.max(peak, speed);
      const key = poseKey(frame, sw);
      if (signKey === null) {
        if (frames.length >= cfg.preRoll + 2) signKey = key; // settle on the sign's look
        return null;
      }
      if (key === signKey) {
        candidate = null;
        candidateCount = 0;
      } else if (candidate && candidate.key === key) {
        candidateCount++;
      } else {
        candidate = { key, index: frames.length - 1 };
        candidateCount = 1;
      }
      if (candidate && candidateCount >= cfg.changeFrames) {
        const slowing = speed < Math.max(cfg.endSpeed, peak * cfg.dipRatio);
        const longEnough = frames[candidate.index].t - frames[0].t >= cfg.minMs;
        if (slowing && longEnough) return split();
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
      peak = 0;
      signKey = null;
      candidate = null;
      candidateCount = 0;
    },
  };
}
