// MediaPipe hand + body tracking in the browser (PLAN.md §2).
// HandLandmarker (2 hands) + PoseLandmarker lite, run on every video frame.
//
// Each frame becomes:
//   { t, w, h, pose: [33 points] | null, right: [21 points] | null, left: [21 points] | null }
// Points are { x, y, z } in PIXELS of the un-mirrored camera image (x = 0 is the image's left
// edge, which is the signer's right side). Using pixels keeps distances equal in x and y.
// "right" / "left" always mean the SIGNER's own hands, whatever the preview mirroring.
import { HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
// Serve the wasm runtime from our own bundle (works on venue Wi-Fi without a CDN).
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { assignHands } from './landmarks.js';

// Models: use copies in public/models/mediapipe/ if present (npm run models), else Google's.
const MODELS = {
  hand: {
    local: '/models/mediapipe/hand_landmarker.task',
    remote: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  },
  pose: {
    local: '/models/mediapipe/pose_landmarker_lite.task',
    remote: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  },
};

async function pickModel({ local, remote }) {
  try {
    const res = await fetch(local, { method: 'HEAD' });
    // Vite answers unknown paths with index.html, so check the type too.
    if (res.ok && !(res.headers.get('content-type') || '').includes('text/html')) return local;
  } catch {
    /* offline or blocked: use remote */
  }
  return remote;
}

async function create(Task, vision, model, options) {
  const modelAssetPath = await pickModel(model);
  try {
    return await Task.createFromOptions(vision, { baseOptions: { modelAssetPath, delegate: 'GPU' }, ...options });
  } catch {
    // Some laptops/browsers have no usable WebGL: CPU is slower but works.
    return Task.createFromOptions(vision, { baseOptions: { modelAssetPath, delegate: 'CPU' }, ...options });
  }
}

let loading = null;

/** Load both models once and reuse them across camera on/off. */
export function loadTracker() {
  loading ||= (async () => {
    const vision = { wasmLoaderPath, wasmBinaryPath };
    const [hands, pose] = await Promise.all([
      create(HandLandmarker, vision, MODELS.hand, {
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }),
      create(PoseLandmarker, vision, MODELS.pose, { runningMode: 'VIDEO', numPoses: 1 }),
    ]);
    return new Tracker(hands, pose);
  })().catch((e) => {
    loading = null; // allow a retry
    throw e;
  });
  return loading;
}

const toPixels = (points, w, h) => points.map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w, v: p.visibility ?? 1 }));

class Tracker {
  constructor(hands, pose) {
    this.hands = hands;
    this.pose = pose;
    this.lastTs = 0;
  }

  /** Track one video frame. Returns null if the video has no new frame yet. */
  detect(video, now = performance.now()) {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h || video.readyState < 2) return null;
    // MediaPipe needs strictly increasing timestamps.
    const ts = Math.max(now, this.lastTs + 1);
    this.lastTs = ts;

    const handRes = this.hands.detectForVideo(video, ts);
    const poseRes = this.pose.detectForVideo(video, ts);

    const pose = poseRes.landmarks?.[0] ? toPixels(poseRes.landmarks[0], w, h) : null;
    const hands = (handRes.landmarks || []).map((lm) => toPixels(lm, w, h));
    const labels = (handRes.handedness || []).map((c) => c?.[0]?.categoryName);
    const assigned = assignHands(hands, labels, pose);

    // Build `raw` with pose-wrist-corrected Left/Right labels so the GRU model
    // receives consistent hand slots even when MediaPipe's raw handedness flickers.
    const rawHands = (handRes.landmarks || []).map((points, i) => {
      const pxHand = hands[i];
      const correctedLabel =
        pxHand && assigned.left === pxHand
          ? 'Left'
          : pxHand && assigned.right === pxHand
            ? 'Right'
            : labels[i];
      return { label: correctedLabel, points };
    });

    const raw = { pose: poseRes.landmarks?.[0] || null, hands: rawHands };
    return { t: now, w, h, pose, raw, ...assigned };
  }
}

// ---- Drawing (debug overlay on the camera preview) ----

const HAND_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const BODY_LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];

/** Draw the tracked points on a canvas sized like the video (CSS mirrors it with the video). */
export function drawFrame(canvas, frame) {
  const ctx = canvas.getContext('2d');
  if (!frame) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  if (canvas.width !== frame.w || canvas.height !== frame.h) {
    canvas.width = frame.w;
    canvas.height = frame.h;
  }
  ctx.clearRect(0, 0, frame.w, frame.h);
  ctx.lineWidth = Math.max(2, frame.w / 320);

  const lines = (pts, links, color) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [a, b] of links) {
      if ((pts[a].v ?? 1) < 0.3 || (pts[b].v ?? 1) < 0.3) continue;
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
    }
    ctx.stroke();
  };
  const dots = (pts, color, r) => {
    ctx.fillStyle = color;
    for (const p of pts) {
      if ((p.v ?? 1) < 0.3) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const r = Math.max(2, frame.w / 200);
  if (frame.pose) lines(frame.pose, BODY_LINKS, 'rgba(255,255,255,0.55)');
  if (frame.right) {
    lines(frame.right, HAND_LINKS, '#3ddc97');
    dots(frame.right, '#3ddc97', r);
  }
  if (frame.left) {
    lines(frame.left, HAND_LINKS, '#7fb8ff');
    dots(frame.left, '#7fb8ff', r);
  }
}
