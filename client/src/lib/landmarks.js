// MediaPipe point numbers used across the sign reader.

// Pose (BlazePose, 33 points). left/right = the signer's own side.
export const POSE = { NOSE: 0, L_SHOULDER: 11, R_SHOULDER: 12, L_WRIST: 15, R_WRIST: 16, L_HIP: 23, R_HIP: 24 };

// Hand (21 points)
export const HAND = { WRIST: 0, INDEX_MCP: 5, MIDDLE_MCP: 9, PINKY_MCP: 17 };

// Finger tips and the joint each tip is compared with (PLAN.md §2 feature table)
export const FINGERS = [
  { name: 'thumb', tip: 4, joint: 2 },
  { name: 'index', tip: 8, joint: 6 },
  { name: 'middle', tip: 12, joint: 10 },
  { name: 'ring', tip: 16, joint: 14 },
  { name: 'pinky', tip: 20, joint: 18 },
];

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/**
 * Decide which detected hand is the signer's right and which is the left.
 * Uses the pose wrists when visible (most reliable); otherwise MediaPipe's own label,
 * which refers to the subject's hands for an un-mirrored image.
 */
export function assignHands(hands, labels, pose) {
  const out = { right: null, left: null };
  const rw = pose?.[POSE.R_WRIST];
  const lw = pose?.[POSE.L_WRIST];
  const wristsSeen = rw && lw && rw.v > 0.3 && lw.v > 0.3;

  if (wristsSeen && hands.length === 2) {
    const keep = dist2(hands[0][0], rw) + dist2(hands[1][0], lw);
    const swap = dist2(hands[0][0], lw) + dist2(hands[1][0], rw);
    [out.right, out.left] = keep <= swap ? [hands[0], hands[1]] : [hands[1], hands[0]];
    return out;
  }
  hands.forEach((hand, i) => {
    let side;
    if (wristsSeen) side = dist2(hand[0], rw) <= dist2(hand[0], lw) ? 'right' : 'left';
    else side = labels[i] === 'Left' ? 'left' : 'right';
    if (out[side]) side = side === 'right' ? 'left' : 'right'; // never two of the same
    out[side] = hand;
  });
  return out;
}
