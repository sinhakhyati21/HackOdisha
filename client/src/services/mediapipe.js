import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// MediaPipe Hand connections (21 landmarks) for crisp skeleton overlay
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// Selected 10+11 key landmarks per hand + 6 body/wrist anchors => 27 points (mediapipe_holistic_minimal_27)
const KEY_HAND_INDICES = [0, 2, 4, 5, 8, 9, 12, 13, 16, 17, 20]; // 11 points per hand (wrist + 5 MCP + 5 tips)

let cachedLandmarker = null;
let loadPromise = null;

export async function getHandLandmarker() {
  if (cachedLandmarker) return cachedLandmarker;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
    );
    cachedLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
    return cachedLandmarker;
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

/**
 * Maps MediaPipe HandLandmarker result into the 27-point layout [27][3],
 * fixing left/right handedness for a mirrored selfie webcam (plan.md §2).
 */
export function extract27Points(result) {
  const pts = Array.from({ length: 27 }, () => [0, 0, 0]);
  if (!result || !result.landmarks || result.landmarks.length === 0) {
    return { points: pts, hasHands: false, leftHand: null, rightHand: null };
  }

  let leftHand = null;
  let rightHand = null;

  result.landmarks.forEach((lm, idx) => {
    const rawLabel = result.handednesses?.[idx]?.[0]?.categoryName || (idx === 0 ? 'Right' : 'Left');
    // Mirrored webcam: MediaPipe's "Left" in selfie view corresponds to the user's Right hand, and vice versa.
    const actualSide = rawLabel === 'Left' ? 'Right' : 'Left';
    if (actualSide === 'Left' && !leftHand) leftHand = lm;
    else if (actualSide === 'Right' && !rightHand) rightHand = lm;
    else if (!leftHand) leftHand = lm;
    else if (!rightHand) rightHand = lm;
  });

  // 0..4: upper-body anchor approximations (nose, L/R shoulders, L/R wrists)
  pts[0] = [0.5, 0.22, 0];
  pts[1] = [0.35, 0.45, 0];
  pts[2] = [0.65, 0.45, 0];
  if (leftHand) pts[3] = [1 - leftHand[0].x, leftHand[0].y, leftHand[0].z || 0];
  if (rightHand) pts[4] = [1 - rightHand[0].x, rightHand[0].y, rightHand[0].z || 0];

  // 5..15: Left hand (11 key points)
  if (leftHand) {
    KEY_HAND_INDICES.forEach((hi, i) => {
      const p = leftHand[hi];
      pts[5 + i] = [1 - p.x, p.y, p.z || 0];
    });
  }

  // 16..26: Right hand (11 key points)
  if (rightHand) {
    KEY_HAND_INDICES.forEach((hi, i) => {
      const p = rightHand[hi];
      pts[16 + i] = [1 - p.x, p.y, p.z || 0];
    });
  }

  return { points: pts, hasHands: true, leftHand, rightHand };
}

/**
 * Draws cyan/teal hand skeleton landmarks onto the mirrored overlay canvas.
 */
export function drawHandLandmarks(ctx, width, height, result) {
  ctx.clearRect(0, 0, width, height);
  if (!result || !result.landmarks || result.landmarks.length === 0) return;

  for (const hand of result.landmarks) {
    // Draw bone lines
    ctx.strokeStyle = 'rgba(72, 209, 204, 0.88)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = hand[a];
      const pb = hand[b];
      ctx.beginPath();
      ctx.moveTo((1 - pa.x) * width, pa.y * height);
      ctx.lineTo((1 - pb.x) * width, pb.y * height);
      ctx.stroke();
    }

    // Draw glowing joints
    for (let i = 0; i < hand.length; i++) {
      const p = hand[i];
      const x = (1 - p.x) * width;
      const y = p.y * height;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(x, y, isTip ? 4.4 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#e6fffb' : '#5eead4';
      ctx.fill();
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }
}

/**
 * Motion-based sign segmenter (plan.md §2 & check.md §B):
 * - Starts when hands are raised and moving
 * - Ends when hands are still or dropped for ~600ms (tunable)
 * - Keeps ~10 frames of padding at both ends
 * - Fires onHandsDownTimeout after ~1.5s of hands down
 */
export class SignSegmenter {
  constructor({
    endThresholdMs = 600,
    handsDownMs = 1500,
    paddingFrames = 10,
    motionThreshold = 0.012,
    onSegmentReady,
    onHandsDownTimeout,
    onStateChange,
  }) {
    this.endThresholdMs = endThresholdMs;
    this.handsDownMs = handsDownMs;
    this.paddingFrames = paddingFrames;
    this.motionThreshold = motionThreshold;
    this.onSegmentReady = onSegmentReady;
    this.onHandsDownTimeout = onHandsDownTimeout;
    this.onStateChange = onStateChange;

    this.state = 'idle'; // 'idle' | 'signing' | 'pausing'
    this.preBuffer = [];
    this.segmentFrames = [];
    this.prevPoints = null;
    this.lastActiveTime = 0;
    this.lastHandsTime = performance.now();
    this.handsDownFired = true;
  }

  setState(next) {
    if (this.state !== next) {
      this.state = next;
      if (this.onStateChange) this.onStateChange(next);
    }
  }

  computeMotion(points) {
    if (!this.prevPoints) return 0;
    // Measure average movement across wrist/hand anchor points (indices 3..26)
    let sum = 0;
    let count = 0;
    for (let i = 3; i < 27; i++) {
      const dx = points[i][0] - this.prevPoints[i][0];
      const dy = points[i][1] - this.prevPoints[i][1];
      if (points[i][0] !== 0 || points[i][1] !== 0) {
        sum += Math.hypot(dx, dy);
        count++;
      }
    }
    return count > 0 ? sum / count : 0;
  }

  pushFrame(points, hasHands, now = performance.now()) {
    const motion = hasHands ? this.computeMotion(points) : 0;
    this.prevPoints = points;

    // Hands raised = present and above bottom 15% of frame
    const handsRaised =
      hasHands &&
      ((points[3][1] > 0 && points[3][1] < 0.88) || (points[4][1] > 0 && points[4][1] < 0.88));

    if (handsRaised) {
      this.lastHandsTime = now;
      this.handsDownFired = false;
    } else if (!this.handsDownFired && now - this.lastHandsTime >= this.handsDownMs) {
      this.handsDownFired = true;
      if (this.onHandsDownTimeout) this.onHandsDownTimeout();
    }

    if (this.state === 'idle') {
      this.preBuffer.push(points);
      if (this.preBuffer.length > this.paddingFrames) {
        this.preBuffer.shift();
      }
      if (handsRaised && motion >= this.motionThreshold) {
        this.segmentFrames = [...this.preBuffer, points];
        this.lastActiveTime = now;
        this.setState('signing');
      }
      return;
    }

    // Currently 'signing' or 'pausing'
    this.segmentFrames.push(points);

    if (handsRaised && motion >= this.motionThreshold) {
      this.lastActiveTime = now;
      this.setState('signing');
    } else {
      this.setState('pausing');
      if (now - this.lastActiveTime >= this.endThresholdMs) {
        // Complete segment if it has meaningful length
        if (this.segmentFrames.length >= this.paddingFrames + 6) {
          const completed = this.segmentFrames.slice(0, 120);
          if (this.onSegmentReady) this.onSegmentReady(completed);
        }
        this.segmentFrames = [];
        this.preBuffer = [];
        this.setState('idle');
      }
    }
  }
}
