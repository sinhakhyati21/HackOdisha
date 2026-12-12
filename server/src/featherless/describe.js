// AI-written sign descriptions (no recording needed).
// The LLM describes how each ISL word is signed, but may only pick from the fixed phrases the
// feature extractor produces (client/src/lib/features.js). The server then assembles the text
// in exactly the extractor's format, so it can be matched against live signs.
// If you change a phrase or the format in features.js, change it here too.
import { generateJson } from './client.js';
import { cleanGloss } from './translate.js';

export const SHAPES = [
  'flat hand, all fingers open',
  'flat hand, thumb in',
  'fist',
  'fist, thumb out',
  'index open',
  'thumb+index open',
  'index+middle open',
  'thumb+index+middle open',
  'index+middle+ring open',
  'index+pinky open',
  'thumb+pinky open',
  'thumb+index+pinky open',
  'pinky open',
];
export const PALMS = ['palm facing camera', 'palm facing body', 'palm up', 'palm down', 'palm facing inward', 'palm facing outward'];
export const PLACES = ['above head', 'at forehead', 'at face', 'at chin', 'at chest', 'at stomach'];
export const SIDES = ['', 'to the side', 'across the body'];
export const MOVES = [
  'held still',
  'moves up',
  'moves down',
  'moves outward',
  'moves inward',
  'moves up and outward',
  'moves up and inward',
  'moves down and outward',
  'moves down and inward',
  'moves in a circle',
  'moves toward camera',
  'moves toward body',
];
const TIMES = { 2: 'twice', 3: 'three times' };

// How the app's own avatar performs these words (client/src/avatar/moreSigns.js), as hints.
const HINTS = {
  ME: 'Index finger points to own chest, taps twice.',
  HELLO: 'Open palm raised beside the head, waves.',
  THANK_YOU: 'Flat hand at the chin moves forward and down.',
  PLEASE: 'Flat hand rubs a circle on the chest.',
  SORRY: 'Fist circles on the chest.',
  YES: 'Fist in front nods down twice.',
  NO: 'Index finger raised, wags side to side.',
  HELP: 'Thumbs-up fist on the open left palm, both hands lift together.',
  WATER: '"Drink": thumb at the mouth, hand tips back.',
  EAT: 'Bunched fingertips tap the mouth twice.',
  CALL: 'Y hand (thumb and little finger) held at the ear like a phone.',
  DEAF: 'Index finger touches the ear, then the mouth.',
  WRITE: 'Pinched fingers "write" across the open left palm.',
  WHERE: 'Both palms up in front, small shake.',
  GOOD: 'Thumbs up pushed forward.',
  STOP: 'Open palm pushed out towards the other person.',
  PAIN: 'Two index fingers jab towards each other in front of the chest.',
  COME: 'Palm up in front, fingers beckon twice.',
  DOCTOR: '"Pulse": right fingers press on the left wrist.',
  FEVER: 'Back of the hand rests on the forehead ("hot head").',
};

const list = (xs) => xs.filter(Boolean).map((x) => `"${x}"`).join(', ');

const SYSTEM = `You know Indian Sign Language (ISL). For each word, describe how it is usually signed,
as seen by a camera facing the signer, using ONLY the allowed values below (copy them exactly).
"right" is the signer's dominant right hand. Use "left": null for one-handed signs.
- shape: ${list(SHAPES)}
- palm: ${list(PALMS)}
- place (where the hand is, mostly): ${list(PLACES)}
- side: ${list(SIDES)} or "" (use "to the side" only if the hand is well outside the body)
- move: ${list(MOVES)}  (outward/inward = away from / toward the body's middle line)
- repeat: 1, 2 or 3 (how many times the movement is done)
- back: true if the hand returns to where it started (e.g. a nod or a wag)
- symmetric: true if both hands make the same movement mirrored; touching: true if the hands touch
If HOW THE APP SIGNS IT is given, follow it. Pick the closest values; never invent new words.
Reply with JSON only:
{"signs": {"ME": {"right": {"shape": "index open", "palm": "palm facing body", "place": "at chest", "side": "", "move": "moves inward", "repeat": 2, "back": true}, "left": null, "symmetric": false, "touching": false}}}`;

function pick(value, allowed, fallback) {
  const v = String(value ?? '').trim().toLowerCase();
  return allowed.includes(v) ? v : fallback;
}

function handText(label, h) {
  if (!h) return `${label}: not visible.`;
  let shape = pick(h.shape, SHAPES, 'flat hand, all fingers open');
  const changeTo = pick(h.changeTo, SHAPES, '');
  if (changeTo && changeTo !== shape) shape += `, changes from ${shape} to ${changeTo}`;
  const palm = pick(h.palm, PALMS, 'palm facing camera');
  let place = pick(h.place, PLACES, 'at chest');
  const side = pick(h.side, SIDES, '');
  if (side) place += `, ${side}`;
  let move = pick(h.move, MOVES, 'held still');
  const repeat = Number(h.repeat) || 1;
  if (move !== 'held still' && move !== 'moves in a circle') {
    if (repeat >= 2) move += `, repeated ${TIMES[Math.min(3, repeat)]}`;
    else if (h.back) move += ' and back';
    else if (h.small && !move.startsWith('moves toward')) move += ' slightly';
  }
  return `${label}: ${[shape, palm, place, move].join(', ')}.`;
}

/** Turn one validated sign object into the extractor's exact text format. */
export function buildDescription(sign) {
  const right = sign?.right || null;
  const left = sign?.left || null;
  if (!right && !left) return null;
  const lines = [];
  if (right && left) {
    const rel = [sign.symmetric && 'symmetric', sign.touching && 'touching'].filter(Boolean);
    lines.push(['Both hands', ...rel].join(', ') + '.');
  }
  lines.push(handText('Right hand', right), handText('Left hand', left));
  return lines.join(' ');
}

/**
 * @param {string[]} glosses e.g. ["HELLO", "FEVER"]
 * @returns {Promise<Record<string, string[]>>} gloss -> [description]
 */
export async function describeSigns(glosses) {
  const words = [...new Set(glosses.map(cleanGloss).filter(Boolean))];
  if (!words.length) return {};
  try {
    return await describeBatch(words);
  } catch (e) {
    if (e.status === 503) throw e; // no key: nothing to retry
    // A bad reply (often broken JSON) would lose the whole batch. Temperature 0 repeats the same
    // reply, so retry in halves instead; a single word that still fails is skipped.
    if (words.length === 1) {
      console.warn(`Describe with AI skipped ${words[0]}: ${e.message}`);
      return {};
    }
    const mid = Math.ceil(words.length / 2);
    const [a, b] = await Promise.all([describeSigns(words.slice(0, mid)), describeSigns(words.slice(mid))]);
    return { ...a, ...b };
  }
}

async function describeBatch(words) {
  const lines = words.map((g) => (HINTS[g] ? `${g} (HOW THE APP SIGNS IT: ${HINTS[g]})` : g));
  const out = await generateJson({
    system: SYSTEM,
    prompt: `Words:\n${lines.join('\n')}`,
    maxTokens: 140 * words.length + 50,
    retries429: 1,
  });
  // Words the model put next to "signs" instead of inside it still count.
  const signs = { ...out, ...(out?.signs && typeof out.signs === 'object' ? out.signs : {}) };
  const result = {};
  for (const g of words) {
    const text = buildDescription(signs[g] || signs[g.toLowerCase()]);
    if (text) result[g] = [text];
  }
  return result;
}
