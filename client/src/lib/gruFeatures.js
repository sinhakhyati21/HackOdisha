// Turns MediaPipe frames into the GRU model's input, exactly as the training notebook did
// (gru_model.ipynb, cell 15 `extract_video_features` + cell 38 clip):
//   per frame 258 numbers = pose 33 × [x, y, z, visibility] (centred on the shoulders, ÷ shoulder width, xyz clipped ±5)
//                         + left hand 21 × [x, y, z] + right hand 21 × [x, y, z] (minus wrist, ÷ |wrist→middle knuckle|)
//   missing pose or hand = zeros; "Left"/"Right" = MediaPipe's own handedness label; 40 frames sampled evenly.
export const FRAMES = 40;
export const SIZE = 258;

// The training videos were 16:9 (1920×1080, resized to 640×360). MediaPipe's x is a fraction of the
// width, so on a 4:3 webcam the same body looks wider. Rescale x (and z, which uses x's scale) to 16:9.
const TRAIN_ASPECT = 16 / 9;

function to16by9(p, aspect) {
  const k = aspect / TRAIN_ASPECT;
  return { x: 0.5 + (p.x - 0.5) * k, y: p.y, z: p.z * k, visibility: p.visibility };
}

/** One frame's 258 numbers. `raw` = tracker frame.raw; `aspect` = video width / height. */
export function frameVector(raw, aspect = TRAIN_ASPECT) {
  const out = new Float32Array(SIZE);
  if (!raw) return out;

  // Pose: offset 0, 33 × 4
  if (raw.pose?.length === 33) {
    const pose = raw.pose.map((p) => to16by9(p, aspect));
    const ls = pose[11];
    const rs = pose[12];
    let sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
    if (sw < 0.05) sw = 0.05;
    const cx = (ls.x + rs.x) / 2;
    const cy = (ls.y + rs.y) / 2;
    const cz = (ls.z + rs.z) / 2;
    pose.forEach((p, i) => {
      out[i * 4] = clip5((p.x - cx) / sw);
      out[i * 4 + 1] = clip5((p.y - cy) / sw);
      out[i * 4 + 2] = clip5((p.z - cz) / sw);
      out[i * 4 + 3] = clip5(p.visibility ?? 0);
    });
  }

  // Hands: left at 132, right at 195 (21 × 3 each). If MediaPipe gives two of the same label,
  // the later one wins, as in the notebook's loop.
  for (const hand of raw.hands || []) {
    const offset = hand.label === 'Left' ? 132 : hand.label === 'Right' ? 195 : -1;
    if (offset < 0 || hand.points?.length !== 21) continue;
    const pts = hand.points.map((p) => to16by9(p, aspect));
    const w = pts[0];
    const m = pts[9];
    const scale = Math.max(Math.hypot(m.x - w.x, m.y - w.y, m.z - w.z), 1e-6);
    pts.forEach((p, i) => {
      out[offset + i * 3] = clip5((p.x - w.x) / scale);
      out[offset + i * 3 + 1] = clip5((p.y - w.y) / scale);
      out[offset + i * 3 + 2] = clip5((p.z - w.z) / scale);
    });
  }
  return out;
}

const clip5 = (v) => (v > 5 ? 5 : v < -5 ? -5 : v);

/** Pick FRAMES frames evenly from first to last, like np.linspace(0, n - 1, 40, dtype=int). */
export function sampleEvenly(list, n = FRAMES) {
  if (!list.length) return [];
  const out = [];
  for (let i = 0; i < n; i++) out.push(list[Math.floor((i * (list.length - 1)) / (n - 1))]);
  return out;
}

/**
 * When a laptop webcam crops below the chest, pose[23..32] (hips/knees/ankles) are out of frame
 * (visibility < 0.3). Synthesize neutral standing lower-body landmarks relative to the shoulders
 * so the INCLUDE-trained GRU does not collapse to default classes like "small" / "big".
 */
function normalizeWebcamPose(pose) {
  if (!pose || pose.length !== 33) return pose;
  const ls = pose[11];
  const rs = pose[12];
  if (!ls || !rs) return pose;
  const hipsVisible = (pose[23]?.visibility ?? 0) >= 0.3 && (pose[24]?.visibility ?? 0) >= 0.3;
  if (hipsVisible) return pose;

  const sw = Math.max(Math.hypot(ls.x - rs.x, ls.y - rs.y), 0.05);
  const sy = (ls.y + rs.y) / 2;
  const sz = ((ls.z ?? 0) + (rs.z ?? 0)) / 2;
  const out = pose.slice();
  for (let i = 23; i < 33; i++) {
    const isLeft = i % 2 === 1;
    const row = Math.floor((i - 23) / 2); // 0=hip, 1=knee, 2=ankle, 3=heel, 4=foot
    out[i] = {
      x: isLeft ? ls.x - sw * 0.12 : rs.x + sw * 0.12,
      y: sy + sw * (1.45 + row * 0.7),
      z: sz,
      visibility: 0.85,
    };
  }
  return out;
}

/** Tracker frames (with .raw, .w, .h) -> the model's 40 × 258 input. */
export function sequenceFromFrames(frames) {
  const sampled = sampleEvenly(frames);
  // Fill brief pose dropouts from nearest valid pose and normalize out-of-frame lower body
  let lastPose = sampled.find((f) => f.raw?.pose?.length === 33)?.raw?.pose || null;
  return sampled.map((f) => {
    if (f.raw?.pose?.length === 33) {
      lastPose = f.raw.pose;
      const raw = { ...f.raw, pose: normalizeWebcamPose(f.raw.pose) };
      return frameVector(raw, f.w && f.h ? f.w / f.h : TRAIN_ASPECT);
    }
    const normPose = normalizeWebcamPose(lastPose);
    const patched = f.raw ? { ...f.raw, pose: normPose } : normPose ? { pose: normPose, hands: [] } : null;
    return frameVector(patched, f.w && f.h ? f.w / f.h : TRAIN_ASPECT);
  });
}

/** Share of frames in which at least one hand was found (too few = don't trust the model). */
export function handCoverage(frames) {
  if (!frames.length) return 0;
  return frames.filter((f) => f.raw?.hands?.length).length / frames.length;
}

// INCLUDE names whose gloss differs from the app's word for the same sign.
const GLOSS_FIX = { I: 'ME', BIG_LARGE: 'BIG', SMALL_LITTLE: 'SMALL' };

/** INCLUDE folder name ("45. we", "49. How are you", "40. I") -> our gloss ("WE", "HOW_ARE_YOU", "ME"). */
export function labelToGloss(label) {
  const gloss = String(label)
    .replace(/^\s*\d+\.\s*/, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return GLOSS_FIX[gloss] || gloss;
}

/**
 * The model's verdict for one sign's frames: top 3 (with glosses) and whether it is sure enough to use.
 * Returns null when the frames can't be trusted (too short, hands mostly missing).
 */
export function classifySign(model, frames, { trust = 0.75, margin = 0.25, minHands = 0.4 } = {}) {
  if (!model || frames.length < 8 || handCoverage(frames) < minHands) return null;
  const top = model.top(sequenceFromFrames(frames), 3).map((t) => ({ ...t, gloss: labelToGloss(t.label) }));
  return { top, sure: top[0].confidence >= trust && top[0].confidence - top[1].confidence >= margin };
}

// Segmenter settings for the GRU. Each training example is a whole video: hands at rest → the full
// sign → hands back down. So the model gets whole clips too, not the short pieces the description
// path uses: a clip starts when the hands rise and move, and ends only when they go down (or leave
// the frame) for 0.3 s, or stay still for 1 s. Changes of handshape inside it (GOOD → MORNING) don't split it.
export const GRU_CLIP = { endStillMs: 1000, downMs: 300, changeFrames: Infinity, maxMs: 5000 };
