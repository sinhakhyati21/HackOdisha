// Logic tests for the sign reader, with synthetic MediaPipe frames (no camera needed).
// Run: npm test (from client/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignHands, POSE } from '../src/lib/landmarks.js';
import { createSegmenter } from '../src/lib/segmenter.js';
import { describeSign, handshape, palmDirection, location, movement, countReversals, bodyFrame } from '../src/lib/features.js';
import { matchLocally, similarity, topCandidates } from '../src/lib/matcher.js';

// ---- Synthetic signer, in pixels of a 640×480 un-mirrored image ----
// Shoulder width 160 px. The signer's right side is the image's LEFT.
const SW = 160;
const NOSE = { x: 320, y: 140 };

function pose({ rWrist = { x: 200, y: 460 }, lWrist = { x: 440, y: 460 } } = {}) {
  const p = Array.from({ length: 33 }, () => ({ x: 320, y: 300, z: 0, v: 0.1 }));
  const set = (i, x, y, v = 0.99) => (p[i] = { x, y, z: 0, v });
  set(POSE.NOSE, NOSE.x, NOSE.y);
  set(POSE.R_SHOULDER, 240, 260);
  set(POSE.L_SHOULDER, 400, 260);
  set(POSE.R_WRIST, rWrist.x, rWrist.y);
  set(POSE.L_WRIST, lWrist.x, lWrist.y);
  return p;
}

/**
 * A hand with fingers pointing up, palm facing the camera.
 * open: which fingers are extended. side decides where the thumb is
 * (toward the midline: +x for the right hand, -x for the left).
 */
function hand(side, at, open = ['thumb', 'index', 'middle', 'ring', 'pinky'], s = 1) {
  const dir = side === 'right' ? 1 : -1;
  const pts = Array.from({ length: 21 }, () => ({ x: at.x, y: at.y, z: 0 }));
  const put = (i, dx, dy) => (pts[i] = { x: at.x + dir * dx * s, y: at.y + dy * s, z: 0 });
  // knuckles (MCP): index 5, middle 9, ring 13, pinky 17 — index nearest the thumb
  const cols = { index: [5, 15], middle: [9, 5], ring: [13, -5], pinky: [17, -15] };
  for (const [name, [mcp, x]] of Object.entries(cols)) {
    put(mcp, x, -40);
    const extended = open.includes(name);
    put(mcp + 1, x, -55); // PIP (joint used by the extractor)
    put(mcp + 2, x, extended ? -70 : -45);
    put(mcp + 3, x, extended ? -85 : -30); // tip
  }
  put(1, 15, -10);
  put(2, 25, -20);
  const thumbOpen = open.includes('thumb');
  put(3, thumbOpen ? 40 : 22, thumbOpen ? -30 : -30);
  put(4, thumbOpen ? 55 : 12, thumbOpen ? -40 : -38); // tip: far from / near the index knuckle
  put(0, 0, 0);
  return pts;
}

function frame(t, { right, left } = {}) {
  return {
    t,
    w: 640,
    h: 480,
    pose: pose({ rWrist: right?.[0], lWrist: left?.[0] }),
    right: right || null,
    left: left || null,
  };
}

// ---- Features ----

test('handshape names', () => {
  assert.equal(handshape(hand('right', { x: 200, y: 200 })), 'flat hand, all fingers open');
  assert.equal(handshape(hand('right', { x: 200, y: 200 }, ['index', 'middle'])), 'index+middle open');
  assert.equal(handshape(hand('right', { x: 200, y: 200 }, [])), 'fist');
  assert.equal(handshape(hand('right', { x: 200, y: 200 }, ['thumb'])), 'fist, thumb out');
  assert.equal(handshape(hand('left', { x: 440, y: 200 }, ['index'])), 'index open');
});

test('palm facing camera for both hands, and toward the body when flipped', () => {
  assert.equal(palmDirection(hand('right', { x: 200, y: 200 }), 'right'), 'palm facing camera');
  assert.equal(palmDirection(hand('left', { x: 440, y: 200 }), 'left'), 'palm facing camera');
  // Back of the right hand to the camera = its knuckles appear in the other order.
  assert.equal(palmDirection(hand('left', { x: 200, y: 200 }), 'right'), 'palm facing body');
});

test('location relative to face and shoulders', () => {
  const body = bodyFrame([frame(0)]);
  assert.equal(body.sw, SW);
  const at = (y, x = 300) => location(hand('right', { x, y: y + 40 }), 'right', body); // centre = knuckle 9 (40 px above wrist)
  assert.equal(at(NOSE.y - 0.5 * SW), 'at forehead');
  assert.equal(at(NOSE.y - 1.2 * SW), 'above head');
  assert.equal(at(NOSE.y + 0.35 * SW), 'at chin');
  assert.equal(at(300), 'at chest');
  assert.equal(at(300, 320 - 1.3 * SW), 'at chest, to the side');
  assert.equal(at(300, 320 + 0.6 * SW), 'at chest, across the body');
});

test('movement: direction, repeats, still, circle', () => {
  const line = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const sizes = (n) => Array(n).fill(40);
  assert.equal(movement(line(10, (k) => ({ x: 200, y: 200 + k * 100 })), sizes(10), 'right', SW), 'moves down');
  assert.equal(movement(line(10, (k) => ({ x: 200 - k * 100, y: 200 })), sizes(10), 'right', SW), 'moves outward');
  assert.equal(movement(line(10, (k) => ({ x: 200 + k * 100, y: 200 })), sizes(10), 'right', SW), 'moves inward');
  assert.equal(movement(line(10, () => ({ x: 200, y: 200 })), sizes(10), 'right', SW), 'held still');
  // down-up-down-up tap
  const tap = line(25, (k) => ({ x: 200, y: 200 + 40 * Math.abs(Math.sin(k * 2 * Math.PI)) }));
  assert.equal(movement(tap, sizes(25), 'right', SW), 'moves down, repeated twice');
  const circle = line(30, (k) => ({ x: 300 + 60 * Math.cos(k * 2 * Math.PI), y: 250 + 60 * Math.sin(k * 2 * Math.PI) }));
  assert.equal(movement(circle, sizes(30), 'right', SW), 'moves in a circle');
  assert.equal(countReversals([0, 1, 0, 1, 0], 0.5), 3);
});

test('describeSign: one-hand sign text', () => {
  const frames = Array.from({ length: 12 }, (_, i) => frame(i * 33, { right: hand('right', { x: 300, y: 60 + i * 8 }) }));
  const sign = describeSign(frames);
  assert.equal(
    sign.text,
    'Right hand: flat hand, all fingers open, palm facing camera, at forehead, moves down. Left hand: not visible.',
  );
});

test('describeSign: two hands, symmetric, touching', () => {
  const frames = Array.from({ length: 12 }, (_, i) =>
    frame(i * 33, {
      right: hand('right', { x: 290, y: 330 - i * 8 }, []),
      left: hand('left', { x: 350, y: 330 - i * 8 }, []),
    }),
  );
  const text = describeSign(frames).text;
  assert.match(text, /^Both hands, symmetric, touching\. Right hand: fist, palm facing camera, at chest, moves up\. Left hand: fist/);
});

test('describeSign: nothing visible', () => {
  assert.equal(describeSign([frame(0), frame(33)]), null);
});

// ---- Segmenter ----

test('segmenter finds one sign between pauses', () => {
  const seg = createSegmenter();
  const events = [];
  let t = 0;
  const step = (right) => {
    const e = seg.push(frame(t, { right }));
    t += 33;
    if (e) events.push(e);
  };
  for (let i = 0; i < 10; i++) step(null); // hands down, nothing visible
  for (let i = 0; i < 10; i++) step(hand('right', { x: 300, y: 250 })); // raised, still
  for (let i = 0; i < 15; i++) step(hand('right', { x: 300, y: 250 + i * 10 })); // moving down ~2 SW/s
  for (let i = 0; i < 15; i++) step(hand('right', { x: 300, y: 390 })); // pause
  assert.deepEqual(events.map((e) => e.type), ['start', 'end']);
  assert.equal(events[1].reason, 'pause');
  assert.ok(events[1].frames.length >= 15);
  assert.ok(describeSign(events[1].frames).text.includes('moves down'));
});

test('segmenter ends when hands drop and ignores tiny twitches', () => {
  const seg = createSegmenter();
  let t = 0;
  const events = [];
  const step = (right) => {
    const e = seg.push(frame(t, { right }));
    t += 33;
    if (e) events.push(e);
  };
  step(hand('right', { x: 300, y: 250 }));
  for (let i = 1; i <= 4; i++) step(hand('right', { x: 300, y: 250 + i * 12 })); // starts
  step(null); // hand gone -> ends immediately, < 250 ms -> cancelled
  assert.deepEqual(events.map((e) => e.type), ['start', 'cancel']);
});

// ---- Hands + matcher ----

test('assignHands uses the pose wrists, whatever the labels say', () => {
  const p = pose({ rWrist: { x: 200, y: 300 }, lWrist: { x: 440, y: 300 } });
  const a = hand('right', { x: 205, y: 300 });
  const b = hand('left', { x: 435, y: 300 });
  const out = assignHands([b, a], ['Right', 'Left'], p);
  assert.equal(out.right, a);
  assert.equal(out.left, b);
  // without a pose, fall back to MediaPipe's labels
  const noPose = assignHands([a], ['Left'], null);
  assert.equal(noPose.left, a);
});

test('matchLocally picks the closest dictionary entry', () => {
  const dict = {
    HELLO: ['Right hand: flat hand, all fingers open, palm facing camera, at forehead, moves outward. Left hand: not visible.'],
    ME: ['Right hand: index open, palm facing body, at chest, held still. Left hand: not visible.'],
  };
  const r = matchLocally('Right hand: flat hand, all fingers open, palm facing camera, at forehead, moves outward slightly. Left hand: not visible.', dict);
  assert.equal(r.gloss, 'HELLO');
  assert.ok(r.confidence > 0.6);
  assert.equal(matchLocally('Both hands, symmetric. Right hand: fist, palm down, at stomach, moves in a circle. Left hand: fist, palm down, at stomach, moves in a circle.', dict).gloss, 'UNKNOWN');
  assert.equal(matchLocally('anything', {}).gloss, 'UNKNOWN');
  assert.equal(similarity(dict.ME[0], dict.ME[0]), 1);
});

// ---- Flowing signing (no pause between signs) ----

function run(seg, steps) {
  const events = [];
  let t = 0;
  for (const right of steps) {
    const e = seg.push(frame(t, { right }));
    t += 33;
    if (e) events.push(e);
  }
  return events;
}

test('segmenter splits two signs that flow into each other (shape + place change)', () => {
  const steps = [];
  for (let i = 0; i < 6; i++) steps.push(hand('right', { x: 300, y: 300 })); // raised, still
  // sign 1: flat hand at chest, moving down
  for (let i = 0; i < 12; i++) steps.push(hand('right', { x: 300, y: 300 + i * 10 }));
  // flow: fist travelling up to the head, slowing as it arrives (no pause)
  const path = [380, 320, 260, 205, 160, 125, 100, 85, 76, 72, 70];
  for (const y of path) steps.push(hand('right', { x: 300, y }, []));
  // sign 2: small fast taps at the head, then a real pause
  for (let i = 0; i < 10; i++) steps.push(hand('right', { x: 300, y: 70 + (i % 2) * 30 }, []));
  for (let i = 0; i < 12; i++) steps.push(hand('right', { x: 300, y: 70 }, []));

  const events = run(createSegmenter(), steps);
  const ends = events.filter((e) => e.type === 'end');
  assert.deepEqual(events.map((e) => e.type), ['start', 'end', 'end']);
  assert.equal(ends[0].continues, true);
  assert.equal(ends[0].reason, 'change');
  assert.equal(ends[1].reason, 'pause');
  assert.match(describeSign(ends[0].frames).text, /flat hand/);
  assert.match(describeSign(ends[1].frames).text, /fist/);
});

test('segmenter keeps a repeated movement (same shape and place) as one sign', () => {
  const steps = [];
  for (let i = 0; i < 6; i++) steps.push(hand('right', { x: 300, y: 300 }, ['index']));
  // tap down-up three times at the chest
  for (let i = 0; i < 24; i++) steps.push(hand('right', { x: 300, y: 300 + 40 * Math.abs(Math.sin((i / 8) * Math.PI)) }, ['index']));
  for (let i = 0; i < 12; i++) steps.push(hand('right', { x: 300, y: 300 }, ['index']));
  const events = run(createSegmenter(), steps);
  assert.deepEqual(events.map((e) => e.type), ['start', 'end']);
  assert.match(describeSign(events[1].frames).text, /repeated/);
});

test('topCandidates keeps only the closest glosses for the LLM prompt', () => {
  const dict = {
    HELLO: ['Right hand: flat hand, all fingers open, palm facing camera, at forehead, moves outward. Left hand: not visible.'],
    ME: ['Right hand: index open, palm facing body, at chest, held still. Left hand: not visible.'],
    YOU: ['Right hand: index open, palm facing camera, at chest, moves outward. Left hand: not visible.'],
  };
  const top = topCandidates('Right hand: index open, palm facing body, at chest, held still. Left hand: not visible.', dict, 2);
  assert.deepEqual(Object.keys(top), ['ME', 'YOU']);
  assert.deepEqual(top.ME, dict.ME);
});

// ---- RAG knowledge base ----

test('knowledge base: a slightly different live sign still retrieves the right word in the top 15 sent to the LLM', async () => {
  const { readFileSync } = await import('node:fs');
  const { rankGlosses } = await import('../src/lib/matcher.js');
  const kb = JSON.parse(readFileSync(new URL('../src/data/isl-kb-notation.json', import.meta.url), 'utf8'));
  assert.ok(Object.keys(kb).length > 500);
  const noisy = kb.WATER[0].replace('thumb in', 'all fingers open').replace('held still', 'moves toward body');
  const top = rankGlosses(noisy, kb).slice(0, 15).map((r) => r.gloss);
  assert.ok(top.includes('WATER'), top.join(','));
});

// ---- Voice: WAV recording for Gnani ----

test('toWav: 48 kHz float samples become a valid 16 kHz 16-bit mono WAV', async () => {
  const { toWav } = await import('../src/lib/speech.js');
  const tone = new Float32Array(48000).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / 48000)); // 1 s
  const blob = toWav([tone.subarray(0, 20000), tone.subarray(20000)], 48000, 16000);
  const view = new DataView(await blob.arrayBuffer());
  const tag = (at) => String.fromCharCode(...new Uint8Array(view.buffer, at, 4));
  assert.equal(tag(0), 'RIFF');
  assert.equal(tag(8), 'WAVE');
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(40, true), 16000 * 2); // 1 s of 16-bit samples
  let peak = 0;
  for (let i = 44; i < view.byteLength; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i, true)));
  assert.ok(peak > 15000 && peak < 16500, `peak ${peak}`); // ~0.5 of full scale survives
});

test('languageOf: Devanagari text is spoken in Hindi, everything else in Indian English', async () => {
  const { languageOf } = await import('../src/lib/speech.js');
  assert.equal(languageOf('मुझे बुखार है'), 'hi-IN');
  assert.equal(languageOf('Mujhe bukhar hai'), 'en-IN');
  assert.equal(languageOf('I have a fever.'), 'en-IN');
});

// ---- GRU sign model (trained in gru_model.ipynb) ----

test('GRU in JavaScript gives the same probabilities as Keras', async () => {
  const { readFileSync } = await import('node:fs');
  const { createGru } = await import('../src/lib/gru.js');
  const model = createGru(JSON.parse(readFileSync(new URL('../public/models/gru/model.json', import.meta.url), 'utf8')));
  const { input, expected } = JSON.parse(readFileSync(new URL('./fixtures/gru-keras.json', import.meta.url), 'utf8'));
  const got = model.predict(input);
  assert.equal(got.length, 20);
  got.forEach((p, i) => assert.ok(Math.abs(p - expected[i]) < 1e-5, `class ${i}: ${p} vs ${expected[i]}`));
});

test('GRU features match the notebook\'s Python code (pose/hand normalisation, zeros, clipping)', async () => {
  const { readFileSync } = await import('node:fs');
  const { frameVector, sampleEvenly, labelToGloss } = await import('../src/lib/gruFeatures.js');
  const cases = JSON.parse(readFileSync(new URL('./fixtures/gru-features.json', import.meta.url), 'utf8'));
  for (const [n, c] of cases.entries()) {
    const got = frameVector(c.raw, 16 / 9);
    c.expected.forEach((v, i) => assert.ok(Math.abs(got[i] - v) < 1e-4, `case ${n}, value ${i}: ${got[i]} vs ${v}`));
  }
  // np.linspace(0, 82, 40, dtype=int)
  const idx = sampleEvenly([...Array(83).keys()]);
  assert.deepEqual([idx[0], idx[1], idx[20], idx[39]], [0, 2, 42, 82]);
  assert.equal(labelToGloss('45. we'), 'WE');
  assert.equal(labelToGloss('83. big large'), 'BIG');
  assert.equal(labelToGloss('40. I'), 'ME');
  assert.equal(labelToGloss('49. How are you'), 'HOW_ARE_YOU');
  assert.equal(labelToGloss('51. Good Morning'), 'GOOD_MORNING');
  assert.equal(labelToGloss('46. you (plural)'), 'YOU_PLURAL');
});

test('classifySign: uses the model only with enough hand frames, and says when it is sure', async () => {
  const { readFileSync } = await import('node:fs');
  const { createGru } = await import('../src/lib/gru.js');
  const { classifySign } = await import('../src/lib/gruFeatures.js');
  const json = JSON.parse(readFileSync(new URL('../public/models/gru/model.json', import.meta.url), 'utf8'));
  const names = Object.fromEntries([...Array(20).keys()].map((i) => [String(i), `${40 + i}. sign ${i}`]));
  const model = createGru({ ...json, labels: names });
  const [withHands, noHands] = JSON.parse(readFileSync(new URL('./fixtures/gru-features.json', import.meta.url), 'utf8')).map((c) => c.raw).filter((r, i) => i === 0 || i === 5);
  const frames = (raw, n) => Array.from({ length: n }, (_, i) => ({ t: i * 33, w: 640, h: 360, raw }));
  assert.equal(classifySign(model, frames(noHands, 40)), null); // no hands at all
  assert.equal(classifySign(model, frames(withHands, 5)), null); // too short
  const v = classifySign(model, frames(withHands, 50));
  assert.equal(v.top.length, 3);
  assert.match(v.top[0].gloss, /^SIGN_\d+$/);
  assert.ok(v.top[0].confidence >= v.top[1].confidence);
  assert.equal(classifySign(model, frames(withHands, 50), { trust: 0, margin: 0 }).sure, true);
  assert.equal(classifySign(model, frames(withHands, 50), { trust: 1.01 }).sure, false);
});

test('GRU clips: a two-part sign with a short pause stays one clip; hands down ends it', async () => {
  const { GRU_CLIP } = await import('../src/lib/gruFeatures.js');
  const steps = [];
  for (let i = 0; i < 6; i++) steps.push(hand('right', { x: 300, y: 300 })); // raised, still
  for (let i = 0; i < 12; i++) steps.push(hand('right', { x: 300, y: 300 + i * 10 })); // part 1: flat hand moves down
  for (let i = 0; i < 12; i++) steps.push(hand('right', { x: 300, y: 410 })); // 0.4 s pause
  steps.push(null); // hand lost for one frame
  const path = [380, 320, 260, 205, 160, 125, 100, 85, 76, 72, 70];
  for (const y of path) steps.push(hand('right', { x: 300, y }, [])); // part 2: fist up to the head
  for (let i = 0; i < 10; i++) steps.push(hand('right', { x: 300, y: 70 + (i % 2) * 30 }, []));
  for (let i = 0; i < 15; i++) steps.push(null); // hands down / out of frame

  const clip = run(createSegmenter(GRU_CLIP), steps);
  assert.deepEqual(clip.map((e) => e.type), ['start', 'end']);
  assert.equal(clip[1].reason, 'hands down');
  // The description path still splits it (pause), as before.
  assert.ok(run(createSegmenter(), steps).filter((e) => e.type === 'end').length >= 2);
});

test('GRU clips: holding still for a second ends the clip', async () => {
  const { GRU_CLIP } = await import('../src/lib/gruFeatures.js');
  const steps = [];
  for (let i = 0; i < 6; i++) steps.push(hand('right', { x: 300, y: 300 }, ['index']));
  for (let i = 0; i < 12; i++) steps.push(hand('right', { x: 300, y: 300 - i * 12 }, ['index'])); // point up
  for (let i = 0; i < 40; i++) steps.push(hand('right', { x: 300, y: 168 }, ['index'])); // hold 1.3 s
  const clip = run(createSegmenter(GRU_CLIP), steps);
  assert.deepEqual(clip.map((e) => e.type), ['start', 'end']);
  assert.equal(clip[1].reason, 'pause');
});

test('GRU webcam normalization: close-up pose with hips out of frame does not collapse to small/big', async () => {
  const { readFileSync } = await import('node:fs');
  const { createGru } = await import('../src/lib/gru.js');
  const { sequenceFromFrames } = await import('../src/lib/gruFeatures.js');
  const json = JSON.parse(readFileSync(new URL('../public/models/gru/model.json', import.meta.url), 'utf8'));
  const labels = JSON.parse(readFileSync(new URL('../public/models/gru/labels.json', import.meta.url), 'utf8'));
  const model = createGru({ ...json, labels });

  const webcamPose = Array.from({ length: 33 }, (_, i) => {
    if (i === 11) return { x: 0.65, y: 0.52, z: 0, visibility: 0.99 };
    if (i === 12) return { x: 0.35, y: 0.52, z: 0, visibility: 0.99 };
    if (i >= 23) return { x: 0.5, y: 1.4, z: 0, visibility: 0.01 }; // out of frame
    return { x: 0.5, y: 0.35, z: 0, visibility: 0.95 };
  });
  const handPts = Array.from({ length: 21 }, (_, j) => ({
    x: 0.42 + (j % 5) * 0.012,
    y: 0.25 + Math.floor(j / 5) * 0.025,
    z: 0,
  }));
  const frames = Array.from({ length: 20 }, () => ({
    w: 640,
    h: 480,
    raw: { pose: webcamPose, hands: [{ label: 'Right', points: handPts }] },
  }));
  const top = model.top(sequenceFromFrames(frames), 1)[0];
  assert.notEqual(top.label, '84. small little');
  assert.notEqual(top.label, '83. big large');
});
