// Turns one sign (a list of tracker frames) into a short text description (PLAN.md §2):
//   "Right hand: index+middle open, palm facing camera, at forehead, moves down, repeated twice.
//    Left hand: not visible."
// The LLM matches this text against signs.json, so the wording must stay stable: if you change
// a phrase here, re-record the dictionary.
//
// Coordinates are pixels of the un-mirrored camera image (see tracker.js). The signer's right
// side is the image's LEFT (smaller x). All distances are in shoulder widths (SW).
import { POSE, HAND, FINGERS } from './landmarks.js';

const SIDES = ['right', 'left'];
const MIN_PRESENCE = 0.4; // a hand must be seen in this share of frames to count

const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const median = (xs) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
const ok = (p) => p && (p.v ?? 1) >= 0.3;

// ---- Body reference: shoulder width, midline, nose and shoulder height ----

export function bodyFrame(frames) {
  const sw = [];
  const mid = [];
  const shoulderY = [];
  const noseY = [];
  for (const f of frames) {
    const p = f.pose;
    if (!p) continue;
    const l = p[POSE.L_SHOULDER];
    const r = p[POSE.R_SHOULDER];
    if (ok(l) && ok(r)) {
      sw.push(d2(l, r));
      mid.push((l.x + r.x) / 2);
      shoulderY.push((l.y + r.y) / 2);
    }
    if (ok(p[POSE.NOSE])) noseY.push(p[POSE.NOSE].y);
  }
  const width = median(sw);
  if (!width) return null;
  const sy = median(shoulderY);
  return { sw: width, midX: median(mid), shoulderY: sy, noseY: median(noseY) ?? sy - 0.75 * width };
}

// ---- Per-hand features ----

/** Which fingers are open. Thumb: tip far from the index knuckle (the plan's tip-vs-joint
 *  rule marks a folded thumb as open too often). */
export function openFingers(hand) {
  const wrist = hand[HAND.WRIST];
  const palm = d3(wrist, hand[HAND.MIDDLE_MCP]) || 1;
  return FINGERS.filter(({ name, tip, joint }) =>
    name === 'thumb'
      ? d3(hand[tip], hand[HAND.INDEX_MCP]) > 0.6 * palm
      : d3(hand[tip], wrist) > d3(hand[joint], wrist) * 1.1,
  ).map((f) => f.name);
}

export function handshape(hand) {
  const open = openFingers(hand);
  const fingers = open.filter((f) => f !== 'thumb');
  const thumb = open.includes('thumb');
  if (fingers.length === 4) return thumb ? 'flat hand, all fingers open' : 'flat hand, thumb in';
  if (fingers.length === 0) return thumb ? 'fist, thumb out' : 'fist';
  return `${open.join('+')} open`;
}

/** Palm normal from the knuckles; flipped for the left hand so both point out of the palm. */
export function palmDirection(hand, side) {
  const w = hand[HAND.WRIST];
  const a = hand[HAND.INDEX_MCP];
  const b = hand[HAND.PINKY_MCP];
  const u = { x: a.x - w.x, y: a.y - w.y, z: (a.z || 0) - (w.z || 0) };
  const v = { x: b.x - w.x, y: b.y - w.y, z: (b.z || 0) - (w.z || 0) };
  let n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  if (side === 'left') n = { x: -n.x, y: -n.y, z: -n.z };

  // Image: y grows downward, z is negative toward the camera.
  // Inward = toward the signer's midline: +x for the right hand, -x for the left.
  const inward = side === 'right' ? n.x : -n.x;
  const options = [
    ['palm facing camera', -n.z],
    ['palm facing body', n.z],
    ['palm up', -n.y],
    ['palm down', n.y],
    ['palm facing inward', inward],
    ['palm facing outward', -inward],
  ];
  return options.reduce((best, o) => (o[1] > best[1] ? o : best))[0];
}

/** Where the hand is, relative to the face and shoulders. */
export function location(hand, side, body) {
  if (!body) return null;
  const c = hand[HAND.MIDDLE_MCP];
  const fromNose = (c.y - body.noseY) / body.sw;
  const fromShoulders = (c.y - body.shoulderY) / body.sw;
  let place;
  if (fromNose < -0.75) place = 'above head';
  else if (fromNose < -0.2) place = 'at forehead';
  else if (fromNose < 0.25) place = 'at face';
  else if (fromNose < 0.5) place = 'at chin';
  else if (fromShoulders < 0.9) place = 'at chest';
  else place = 'at stomach';

  // Horizontal: positive = toward the hand's own side (right hand: smaller x).
  const out = ((side === 'right' ? -1 : 1) * (c.x - body.midX)) / body.sw;
  if (out > 1.0) place += ', to the side';
  else if (out < -0.35) place += ', across the body';
  return place;
}

function direction(dx, dy, side) {
  // dx, dy in SW, image axes. Outward = away from the midline.
  const outward = side === 'right' ? -dx : dx;
  const v = Math.abs(dy) >= Math.abs(outward) * 0.5 ? (dy < 0 ? 'up' : 'down') : null;
  const h = Math.abs(outward) >= Math.abs(dy) * 0.5 ? (outward > 0 ? 'outward' : 'inward') : null;
  return [v, h].filter(Boolean).join(' and ');
}

/** Count direction changes along one axis, ignoring wobble smaller than `minStroke`. */
export function countReversals(values, minStroke) {
  let reversals = 0;
  let dir = 0;
  let anchor = values[0];
  for (const x of values) {
    const delta = x - anchor;
    if (dir >= 0 && delta < -minStroke) {
      if (dir > 0) reversals++;
      dir = -1;
      anchor = x;
    } else if (dir <= 0 && delta > minStroke) {
      if (dir < 0) reversals++;
      dir = 1;
      anchor = x;
    } else if ((dir > 0 && x > anchor) || (dir < 0 && x < anchor)) {
      anchor = x; // keep following the stroke
    }
  }
  return reversals;
}

const TIMES = ['', 'once', 'twice', 'three times', 'four times'];

/** How the wrist moves over the sign. `track` = this hand's wrists, in order. */
export function movement(track, palmSizes, side, sw) {
  if (track.length < 2) return 'held still';
  const pts = track.map((p) => ({ x: p.x / sw, y: p.y / sw }));
  // light smoothing against tracking jitter
  const smooth = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    return { x: (a.x + p.x + b.x) / 3, y: (a.y + p.y + b.y) / 3 };
  });
  let path = 0;
  for (let i = 1; i < smooth.length; i++) path += Math.hypot(smooth[i].x - smooth[i - 1].x, smooth[i].y - smooth[i - 1].y);
  const xs = smooth.map((p) => p.x);
  const ys = smooth.map((p) => p.y);
  const rangeX = Math.max(...xs) - Math.min(...xs);
  const rangeY = Math.max(...ys) - Math.min(...ys);
  const first = smooth[0];
  const last = smooth.at(-1);
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const net = Math.hypot(dx, dy);

  // Toward / away from the camera shows up as the hand getting bigger or smaller.
  const scale = palmSizes.length > 1 ? palmSizes.at(-1) / palmSizes[0] : 1;
  if (path < 0.25) {
    if (scale > 1.35) return 'moves toward camera';
    if (scale < 0.74) return 'moves toward body';
    return 'held still';
  }

  if (path > 1.0 && net < 0.35 * path && rangeX > 0.25 && rangeY > 0.25 && rangeX / rangeY > 0.4 && rangeX / rangeY < 2.5) {
    return 'moves in a circle';
  }

  const mainIsY = rangeY >= rangeX;
  const axis = mainIsY ? ys : xs;
  const reversals = countReversals(axis, 0.12);

  // Direction of the first stroke along the main axis
  let i = 1;
  while (i < axis.length - 1 && Math.abs(axis[i] - axis[0]) < 0.12) i++;
  const firstDir = direction(mainIsY ? 0 : axis[i] - axis[0], mainIsY ? axis[i] - axis[0] : 0, side);

  if (reversals >= 2) {
    const n = Math.floor(reversals / 2) + 1;
    return `moves ${firstDir}, repeated ${TIMES[n] || `${n} times`}`;
  }
  if (reversals === 1) return `moves ${firstDir} and back`;
  const dir = direction(dx, dy, side) || firstDir;
  return net < 0.4 ? `moves ${dir} slightly` : `moves ${dir}`;
}

function handTrack(frames, side) {
  return frames.filter((f) => f[side]).map((f) => f[side]);
}

/** Full feature set for one hand, or null if it wasn't visible enough. */
export function describeHand(frames, side, body) {
  const hands = handTrack(frames, side);
  if (!frames.length || hands.length / frames.length < MIN_PRESENCE) return null;
  const mid = hands[Math.floor(hands.length / 2)];
  const sw = body?.sw || d3(mid[HAND.WRIST], mid[HAND.MIDDLE_MCP]) * 2.5; // rough fallback
  const startShape = handshape(hands[0]);
  const midShape = handshape(mid);
  const endShape = handshape(hands.at(-1));
  return {
    shape: midShape,
    shapeChange: startShape !== endShape ? `changes from ${startShape} to ${endShape}` : null,
    palm: palmDirection(mid, side),
    place: location(mid, side, body),
    move: movement(
      hands.map((h) => h[HAND.WRIST]),
      hands.map((h) => d2(h[HAND.WRIST], h[HAND.MIDDLE_MCP])),
      side,
      sw,
    ),
  };
}

/** Two-hand relations: symmetric movement and contact. */
export function twoHands(frames, sw) {
  const both = frames.filter((f) => f.right && f.left);
  if (both.length < 2) return [];
  const out = [];

  // Symmetric = both move the same way when mirrored (outward/inward, up/down).
  let dot = 0;
  let nr = 0;
  let nl = 0;
  for (let i = 1; i < both.length; i++) {
    const r0 = both[i - 1].right[HAND.WRIST];
    const r1 = both[i].right[HAND.WRIST];
    const l0 = both[i - 1].left[HAND.WRIST];
    const l1 = both[i].left[HAND.WRIST];
    const vr = { o: -(r1.x - r0.x), y: r1.y - r0.y };
    const vl = { o: l1.x - l0.x, y: l1.y - l0.y };
    dot += vr.o * vl.o + vr.y * vl.y;
    nr += vr.o ** 2 + vr.y ** 2;
    nl += vl.o ** 2 + vl.y ** 2;
  }
  const moving = Math.sqrt(nr) / sw > 0.05 && Math.sqrt(nl) / sw > 0.05;
  if (moving && dot / Math.sqrt(nr * nl) > 0.5) out.push('symmetric');

  const closest = Math.min(...both.map((f) => d2(f.right[HAND.MIDDLE_MCP], f.left[HAND.MIDDLE_MCP])));
  if (closest / sw < 0.4) out.push('touching');
  return out;
}

function handText(label, h) {
  if (!h) return `${label}: not visible.`;
  const parts = [h.shape, h.shapeChange, h.palm, h.place, h.move].filter(Boolean);
  return `${label}: ${parts.join(', ')}.`;
}

/**
 * Describe one sign. Returns { text, hands } or null if no hand was visible enough.
 * `text` is what goes to the LLM and into signs.json.
 */
export function describeSign(frames) {
  const body = bodyFrame(frames);
  const right = describeHand(frames, 'right', body);
  const left = describeHand(frames, 'left', body);
  if (!right && !left) return null;

  const lines = [];
  if (right && left) {
    const any = frames.find((f) => f.right) || frames.find((f) => f.left);
    const hand = any.right || any.left;
    const sw = body?.sw || d3(hand[HAND.WRIST], hand[HAND.MIDDLE_MCP]) * 2.5;
    const rel = twoHands(frames, sw);
    lines.push(['Both hands', ...rel].join(', ') + '.');
  }
  lines.push(handText('Right hand', right), handText('Left hand', left));
  return { text: lines.join(' '), hands: { right, left } };
}

export { SIDES };
