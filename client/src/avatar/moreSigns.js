// Extra word signs for the avatar, written for Sanket (not from Sign-Kit).
// They are simplified ISL-style approximations, built from a few hand shapes and positions.
// `build()` turns poses into the same keyframe format as signs.js:
// [boneName, axis, targetRadians, direction], and returns every bone to rest at the end.
import { REST_POSE, WORDS } from './signs.js';

const R = 'mixamorigRight';

// ---- Hand shapes (right hand). Finger curl is the z axis. ----
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const curl = (fingers, a1 = 1.5708, a2 = 1.5708, a3 = 1.5708) =>
  fingers.flatMap((f) => [
    [`${R}Hand${f}1`, 'z', a1],
    [`${R}Hand${f}2`, 'z', a2],
    [`${R}Hand${f}3`, 'z', a3],
  ]);
const THUMB_IN = [[`${R}HandThumb2`, 'y', -1.2], [`${R}HandThumb3`, 'y', -0.8]];
const THUMB_OUT = [[`${R}HandThumb1`, 'x', 1.0472], [`${R}HandThumb1`, 'y', 1.0472]];

const FLAT = [...curl(FINGERS, 0, 0, 0), [`${R}HandThumb1`, 'x', 0], [`${R}HandThumb1`, 'y', 0], [`${R}HandThumb2`, 'y', 0], [`${R}HandThumb3`, 'y', 0]];
const FIST = [...curl(FINGERS), ...THUMB_IN];
const THUMB_UP = [...curl(FINGERS), ...THUMB_OUT];
const POINT = [...curl(['Middle', 'Ring', 'Pinky']), ...curl(['Index'], 0, 0, 0), ...THUMB_IN];
const Y_HAND = [...curl(['Index', 'Middle', 'Ring']), ...curl(['Pinky'], 0, 0, 0), ...THUMB_OUT];
const BUNCHED = [...curl(FINGERS, 0.9, 0.5, 0.3), [`${R}HandThumb1`, 'x', 0.6]];
const BENT = curl(FINGERS, 1.2, 0.9, 0.6); // "come here" curl

// ---- Right arm positions. ----
const arm = (ax, ay, az, fx, fy, fz) => [
  [`${R}Arm`, 'x', ax], [`${R}Arm`, 'y', ay], [`${R}Arm`, 'z', az],
  [`${R}ForeArm`, 'x', fx], [`${R}ForeArm`, 'y', fy], [`${R}ForeArm`, 'z', fz],
];
const AT = {
  chest: arm(-0.4, 0, 1.0472, 0, 2.0944, 0.8),
  mouth: arm(-0.6, 0, 1.0472, 0.6, 2.4, 0),
  chin: arm(-0.55, 0, 1.0472, 0.5, 2.3, 0),
  temple: arm(-0.9, 0, 1.0472, 0.2, 2.5, 0),
  forehead: arm(-1.05, 0, 1.0472, 0.55, 2.45, 0),
  raised: arm(-1, 0, 1.0472, 0, 1.5, 0),
  front: arm(-1.0, 0, 1.0472, 0.3, 1.2, 0.6),
  forward: arm(-1.2, 0, 1.2, 0.3, 1.3, 0.5),
  palmUp: arm(-0.5, 0, 1.0472, 0, 2.0944, 0.45), // forearm across the body, palm up
  side: arm(-0.6, 0, 0.8, -0.4, 1.6, 0),
};
const hand = (x = 0, y = 0, z = 0) => [[`${R}Hand`, 'x', x], [`${R}Hand`, 'y', y], [`${R}Hand`, 'z', z]];

// Left hand = mirror of a right-hand pose (y and z rotations flip sign).
const left = (steps) =>
  steps.map(([b, a, t]) => [b.replace('mixamorigRight', 'mixamorigLeft'), a, a === 'x' ? t : -t]);

// ---- Builder ----
const REST = Object.fromEntries(REST_POSE.map(([b, a, t]) => [`${b}.${a}`, t]));
const restOf = (key) => REST[key] ?? 0;

function build(...poses) {
  const state = {};
  const frames = poses.map((pose) => {
    const frame = [];
    const merged = new Map(pose.flat().map(([b, a, t]) => [`${b}.${a}`, t])); // later steps win
    for (const [key, target] of merged) {
      const now = key in state ? state[key] : restOf(key);
      if (Math.abs(now - target) < 1e-4) continue;
      const [bone, axis] = key.split('.');
      frame.push([bone, axis, +target.toFixed(5), target > now ? 1 : -1]);
      state[key] = target;
    }
    return frame;
  });
  const back = [];
  for (const [key, value] of Object.entries(state)) {
    const target = restOf(key);
    if (Math.abs(value - target) < 1e-4) continue;
    const [bone, axis] = key.split('.');
    back.push([bone, axis, target, target > value ? 1 : -1]);
  }
  return [...frames.filter((f) => f.length), back];
}

const nudge = (pose, bone, axis, delta) =>
  pose.map(([b, a, t]) => (b === `${R}${bone}` && a === axis ? [b, a, t + delta] : [b, a, t]));

// ---- Words ----
export const MORE_WORDS = {
  // Index finger points to own chest, taps twice.
  ME: build([AT.chest, POINT, hand(0, 1.2, 0)], [nudge(AT.chest, 'Arm', 'x', -0.15)], [AT.chest]),

  // Open palm raised beside the head, waves.
  HELLO: build([AT.raised, FLAT], [hand(0, 0, 0.4)], [hand(0, 0, -0.3)], [hand(0, 0, 0.4)], [hand(0, 0, 0)]),

  // Flat hand at the chin moves forward and down.
  THANK_YOU: build([AT.chin, FLAT, hand(0, 0, 0)], [AT.front, hand(0, 0, 0.5)]),

  // Flat hand rubs a circle on the chest.
  PLEASE: build([AT.chest, FLAT], [nudge(AT.chest, 'ForeArm', 'z', -0.25)], [nudge(AT.chest, 'Arm', 'x', -0.15)], [AT.chest]),

  // Fist circles on the chest.
  SORRY: build([AT.chest, FIST], [nudge(AT.chest, 'ForeArm', 'z', -0.25)], [nudge(AT.chest, 'Arm', 'x', -0.15)], [AT.chest]),

  // Fist in front nods down twice.
  YES: build([AT.front, FIST], [hand(0.7)], [hand(0)], [hand(0.7)], [hand(0)]),

  // Index finger raised, wags side to side.
  NO: build([AT.raised, POINT], [hand(0, 0, 0.4)], [hand(0, 0, -0.4)], [hand(0, 0, 0.4)], [hand(0, 0, 0)]),

  // Thumbs-up fist on the open left palm, both hands lift together.
  HELP: build(
    [AT.palmUp, THUMB_UP, left(AT.palmUp), left(FLAT), left(hand(0, 0, 0.3))],
    [nudge(AT.palmUp, 'Arm', 'x', -0.35), left(nudge(AT.palmUp, 'Arm', 'x', -0.35))]
  ),

  // "Drink": thumb at the mouth, hand tips back.
  WATER: build([AT.mouth, THUMB_UP, hand(0, 0, 0)], [hand(0.6, 0, 0)], [hand(0, 0, 0)], [hand(0.6, 0, 0)]),

  // Bunched fingertips tap the mouth twice.
  EAT: build([AT.mouth, BUNCHED], [nudge(AT.mouth, 'ForeArm', 'y', -0.25)], [AT.mouth], [nudge(AT.mouth, 'ForeArm', 'y', -0.25)], [AT.mouth]),

  // Y hand (thumb and little finger) held at the ear like a phone.
  CALL: build([AT.temple, Y_HAND, hand(0, 0, -0.3)], [nudge(AT.temple, 'Arm', 'x', 0.1)], [AT.temple]),

  // Index finger touches the ear, then the mouth.
  DEAF: build([AT.temple, POINT], [AT.mouth]),

  // Pinched fingers "write" across the open left palm.
  WRITE: build(
    [left(AT.palmUp), left(FLAT), AT.chest, BUNCHED, hand(0.4, 0, 0)],
    [nudge(AT.chest, 'ForeArm', 'z', 0.25)],
    [nudge(AT.chest, 'ForeArm', 'z', -0.1)]
  ),

  // Both palms up in front, small shake.
  WHERE: build(
    [AT.palmUp, FLAT, hand(0, 0, 0.5), left(AT.palmUp), left(FLAT), left(hand(0, 0, 0.5))],
    [nudge(AT.palmUp, 'ForeArm', 'z', -0.3), left(nudge(AT.palmUp, 'ForeArm', 'z', -0.3))],
    [AT.palmUp, left(AT.palmUp)],
    [nudge(AT.palmUp, 'ForeArm', 'z', -0.3), left(nudge(AT.palmUp, 'ForeArm', 'z', -0.3))]
  ),

  // Thumbs up pushed forward.
  GOOD: build([AT.chest, THUMB_UP], [AT.front, hand(0, 0, 0)]),

  // Open palm pushed out towards the other person.
  STOP: build([AT.raised, FLAT], [AT.forward, hand(0, 0, -0.8)]),

  // Two index fingers jab towards each other in front of the chest.
  PAIN: build(
    [AT.palmUp, POINT, left(AT.palmUp), left(POINT)],
    [nudge(AT.palmUp, 'ForeArm', 'z', 0.25), left(nudge(AT.palmUp, 'ForeArm', 'z', 0.25))],
    [AT.palmUp, left(AT.palmUp)],
    [nudge(AT.palmUp, 'ForeArm', 'z', 0.25), left(nudge(AT.palmUp, 'ForeArm', 'z', 0.25))]
  ),

  // Palm up in front, fingers beckon twice.
  COME: build([AT.front, FLAT, hand(0, 0, 0.8)], [BENT], [FLAT], [BENT], [FLAT]),

  // "Pulse": right fingers press on the left wrist.
  DOCTOR: build(
    [left(AT.palmUp), left(FLAT), left(hand(0, 0, 0.5)), AT.chest, curl(['Ring', 'Pinky']), THUMB_IN],
    [nudge(AT.chest, 'ForeArm', 'y', 0.15)],
    [AT.chest]
  ),

  // Back of the hand rests on the forehead ("hot head").
  FEVER: build([AT.forehead, FLAT, hand(0, 0, -0.4)], [nudge(AT.forehead, 'ForeArm', 'y', 0.12)], [AT.forehead]),
};

// Other words that should play one of the signs above.
export const ALIASES = {
  I: 'ME', MY: 'ME', MINE: 'ME', MYSELF: 'ME',
  HI: 'HELLO', NAMASTE: 'HELLO',
  THANK: 'THANK_YOU', THANKS: 'THANK_YOU', THANKYOU: 'THANK_YOU', 'THANK-YOU': 'THANK_YOU',
  DRINK: 'WATER', FOOD: 'EAT', HUNGRY: 'EAT',
  PHONE: 'CALL', HURT: 'PAIN',
  WAIT: 'STOP', FINE: 'GOOD', OK: 'GOOD', OKAY: 'GOOD',
};

// Make the new words part of WORDS, so every screen that lists or plays words sees them.
Object.assign(WORDS, MORE_WORDS);

// ---- AI-made signs ----
// The server's "AI analyze" route (server/src/featherless/analyze.js) designs signs for words
// without an animation, as recipes: { both, parts: [{ hand, at, move }] }. Keep the names in sync.
const V_HAND = [...curl(['Ring', 'Pinky']), ...curl(['Index', 'Middle'], 0, 0, 0), ...THUMB_IN];
const HANDS = { flat: FLAT, fist: FIST, point: POINT, thumb_up: THUMB_UP, y: Y_HAND, v: V_HAND, bunched: BUNCHED, bent: BENT };

// Each move = list of right-hand poses after the starting pose.
const MOVES = {
  still: (at) => [[nudge(at, 'ForeArm', 'y', 0.05)]],
  tap: (at) => [[nudge(at, 'Arm', 'x', -0.15)], [at], [nudge(at, 'Arm', 'x', -0.15)], [at]],
  circle: (at) => [[nudge(at, 'ForeArm', 'z', -0.25)], [nudge(at, 'Arm', 'x', -0.15)], [at]],
  wave: () => [[hand(0, 0, 0.4)], [hand(0, 0, -0.3)], [hand(0, 0, 0.4)], [hand(0, 0, 0)]],
  nod: () => [[hand(0.7)], [hand(0)], [hand(0.7)], [hand(0)]],
  push: (at) => [[nudge(nudge(at, 'Arm', 'x', -0.35), 'ForeArm', 'y', -0.5)]],
  shake: (at) => [[nudge(at, 'ForeArm', 'z', -0.3)], [nudge(at, 'ForeArm', 'z', 0.2)], [nudge(at, 'ForeArm', 'z', -0.3)], [at]],
  down: (at) => [[nudge(at, 'Arm', 'x', 0.3)]],
};

/** Turn an AI recipe into keyframes. Unknown names fall back to safe defaults. */
export function composeSign(recipe) {
  const poses = [];
  for (const part of recipe?.parts || []) {
    const at = AT[part.at] || AT.front;
    const shape = HANDS[part.hand] || FLAT;
    const move = MOVES[part.move] || MOVES.still;
    poses.push([at, shape, hand(0, 0, 0)], ...move(at));
  }
  if (!poses.length) return null;
  const withLeft = recipe.both ? poses.map((p) => [...p, ...p.map(left)]) : poses;
  return build(...withLeft);
}
