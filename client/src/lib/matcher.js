// Retrieval for sign recognition (the "R" in RAG), also used as the offline backup recogniser.
// Compares a live sign description with the knowledge-base descriptions part by part
// (handshape, location, movement, palm, one or two hands), with partial credit for near misses.
// Descriptions all come from the same fixed phrases (features.js / server describe.js).

const ZONES = ['above head', 'at forehead', 'at face', 'at chin', 'at chest', 'at stomach'];
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
const W = { shape: 3, place: 3, move: 2, palm: 1, repeat: 0.5 };

/** "Right hand: index open, palm facing body, at chest, held still." -> fields */
function parseHand(text) {
  if (!text || /not visible/.test(text)) return null;
  const h = { shape: '', change: '', palm: '', place: '', side: '', move: '', repeat: '' };
  // "changes from flat hand, all fingers open to fist" contains commas itself: take it out first.
  const change = text.match(/,\s*(changes from .+? to .+?)(?=,\s*palm )/);
  if (change) {
    h.change = change[1];
    text = text.replace(change[0], '');
  }
  const shape = [];
  for (const raw of text.split(',')) {
    const t = raw.trim().replace(/\.$/, '');
    if (!t) continue;
    if (t.startsWith('palm ')) h.palm = t;
    else if (t.startsWith('at ') || t === 'above head') h.place = t;
    else if (t === 'to the side' || t === 'across the body') h.side = t;
    else if (t.startsWith('moves') || t === 'held still') h.move = t;
    else if (t.startsWith('repeated')) h.repeat = t;
    else if (!h.palm) shape.push(t);
  }
  h.shape = shape.join(', ');
  return h;
}

/** Whole description -> { both, symmetric, touching, right, left } */
export function parseDescription(description) {
  const text = String(description);
  const header = text.match(/Both hands([^.]*)\./);
  const right = text.match(/Right hand:([^]*?)(?=Left hand:|$)/);
  const left = text.match(/Left hand:([^]*)$/);
  return {
    both: Boolean(header),
    symmetric: Boolean(header && /symmetric/.test(header[1])),
    touching: Boolean(header && /touching/.test(header[1])),
    right: parseHand(right?.[1]),
    left: parseHand(left?.[1]),
  };
}

function fingersOf(shape) {
  if (shape.startsWith('flat hand')) return new Set(shape.includes('thumb in') ? FINGERS.slice(1) : FINGERS);
  if (shape.startsWith('fist')) return new Set(shape.includes('thumb out') ? ['thumb'] : []);
  return new Set(shape.replace(' open', '').split('+'));
}

function shapeScore(a, b) {
  if (a === b) return 1;
  const A = fingersOf(a);
  const B = fingersOf(b);
  let shared = 0;
  for (const f of A) if (B.has(f)) shared++;
  const union = A.size + B.size - shared;
  return union ? 0.8 * (shared / union) : 0.8; // two fists that differ only by the thumb
}

function placeScore(a, b) {
  if (a.place === b.place) return a.side === b.side ? 1 : 0.7;
  const gap = Math.abs(ZONES.indexOf(a.place) - ZONES.indexOf(b.place));
  return gap === 1 ? 0.4 : 0;
}

const moveCore = (m) => m.replace(/ slightly| and back/g, '');

function moveScore(a, b) {
  if (a === b) return 1;
  if (moveCore(a) === moveCore(b)) return 0.7;
  const still = (m) => m === 'held still' || m.endsWith('slightly');
  if (still(a) && still(b)) return 0.5;
  const dirs = (m) => new Set(moveCore(m).replace('moves ', '').split(' and '));
  const A = dirs(a);
  for (const d of dirs(b)) if (A.has(d)) return 0.4;
  return 0;
}

function handScore(a, b) {
  const total = W.shape + W.place + W.move + W.palm + W.repeat;
  const s =
    W.shape * shapeScore(a.shape, b.shape) +
    W.place * placeScore(a, b) +
    W.move * moveScore(a.move, b.move) +
    W.palm * (a.palm === b.palm ? 1 : 0) +
    W.repeat * (a.repeat === b.repeat ? 1 : 0) +
    (a.change || b.change ? 1.5 * (a.change === b.change ? 1 : 0) : 0);
  return s / (total + (a.change || b.change ? 1.5 : 0));
}

const parsedCache = new Map(); // the knowledge base has ~1,000 descriptions: parse each once
function parsed(text) {
  let p = parsedCache.get(text);
  if (!p) {
    p = parseDescription(text);
    parsedCache.set(text, p);
  }
  return p;
}

/** 0..1: how alike two sign descriptions are. */
export function similarity(a, b) {
  if (a === b) return 1;
  const A = parsed(a);
  const B = parsed(b);
  const domA = A.right || A.left;
  const domB = B.right || B.left;
  if (!domA || !domB) return 0;
  let score = handScore(domA, domB);
  const twoA = Boolean(A.right && A.left);
  const twoB = Boolean(B.right && B.left);
  if (twoA !== twoB) return score * 0.45; // one hand vs two hands: very different signs
  if (twoA) {
    const rel = (A.symmetric === B.symmetric ? 0.5 : 0) + (A.touching === B.touching ? 0.5 : 0);
    score = 0.65 * score + 0.25 * handScore(A.left, B.left) + 0.1 * rel;
  }
  return score;
}

// Core everyday conversational & medical words get a small tie-breaker prior over obscure
// 771-word HamNoSys entries (e.g. FIVE_HUNDRED) when geometric similarity is close.
const CORE_GLOSSES = new Set([
  'HELLO', 'BYE', 'THANK_YOU', 'PLEASE', 'SORRY', 'YES', 'NO', 'OK', 'GOOD', 'BAD',
  'WELCOME', 'NAMASTE', 'ME', 'YOU', 'WE', 'THEY', 'NAME', 'WHAT', 'WHERE', 'WHEN',
  'WHY', 'HOW', 'HELP', 'STOP', 'WAIT', 'COME', 'GO', 'GIVE', 'TAKE', 'WANT', 'NEED',
  'DOCTOR', 'NURSE', 'HOSPITAL', 'MEDICINE', 'PAIN', 'FEVER', 'COLD', 'COUGH',
  'HEADACHE', 'SICK', 'EMERGENCY', 'WATER', 'FOOD', 'EAT', 'DRINK', 'HOME', 'TWO',
  'ONE', 'THREE', 'FOUR', 'FIVE', 'TEN', 'TODAY', 'TOMORROW', 'YESTERDAY', 'MORNING',
]);

/** All glosses ranked by their best example's similarity to the description. */
export function rankGlosses(description, dictionary) {
  return Object.entries(dictionary || {})
    .map(([gloss, examples]) => {
      const raw = Math.max(0, ...(examples || []).map((ex) => similarity(description, ex)));
      const boost = raw >= 0.45 && CORE_GLOSSES.has(gloss) ? 0.06 : 0;
      return { gloss, score: raw + boost };
    })
    .sort((a, b) => b.score - a.score);
}

/** Only the `k` closest glosses: the retrieved context for the LLM. */
export function topCandidates(description, dictionary, k = 10) {
  return Object.fromEntries(rankGlosses(description, dictionary).slice(0, k).map(({ gloss }) => [gloss, dictionary[gloss]]));
}

/** Nearest match. `margin` = how far ahead of the runner-up it is (small = ambiguous). */
export function matchLocally(description, dictionary, minScore = 0.58) {
  const scores = rankGlosses(description, dictionary);
  const best = scores[0];
  const margin = best ? best.score - (scores[1]?.score ?? 0) : 0;
  if (!best || best.score < minScore) {
    return { gloss: 'UNKNOWN', confidence: 0, margin: 0, alternatives: scores.slice(0, 2).map((s) => s.gloss) };
  }
  return {
    gloss: best.gloss,
    confidence: Math.min(1, Math.round(best.score * 100) / 100),
    margin: Math.round(margin * 100) / 100,
    alternatives: scores.slice(1, 3).filter((s) => s.score >= minScore - 0.1).map((s) => s.gloss),
  };
}
