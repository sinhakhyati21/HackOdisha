// "AI analyze": one LLM call that
//   1. turns an English sentence into ISL glosses (ISL word order),
//   2. explains the result in one line,
//   3. designs a simple avatar sign ("recipe") for words that have no animation yet.
// A recipe only uses the building blocks below; the client turns it into keyframes
// (client/src/avatar/moreSigns.js -> composeSign). Keep the two lists in sync.
import { generateJson } from './client.js';
import { cleanGloss } from './translate.js';

export const HANDS = ['flat', 'fist', 'point', 'thumb_up', 'y', 'v', 'bunched', 'bent'];
export const PLACES = ['chest', 'mouth', 'chin', 'temple', 'forehead', 'raised', 'front', 'forward', 'side'];
export const MOVES = ['still', 'tap', 'circle', 'wave', 'nod', 'push', 'shake', 'down'];

const MAX_GLOSSES = 30;
const MAX_NEW_SIGNS = 8;

const SYSTEM = `You help a 3D avatar sign Indian Sign Language (ISL).
Given an English (or Hinglish) sentence:
1. "glosses": translate it to ISL glosses. ISL order: time words first, then subject, object, verb; question words (WHERE, WHAT, WHEN, WHO, WHY, HOW) LAST. Drop a/an/the, is/am/are, do/does and most prepositions. Base forms only. I/my/me -> ME. Uppercase tokens, multi-word signs joined with _ (THANK_YOU). Prefer a gloss from KNOWN SIGNS when it means the same thing.
2. "note": one short sentence explaining the ISL order you used.
3. "signs": for each gloss NOT in KNOWN SIGNS (skip names, numbers and tiny words), design a simple sign the avatar can play, using ONLY these values:
   hand: ${HANDS.join(', ')}
   at: ${PLACES.join(', ')}
   move: ${MOVES.join(', ')}
   both: true if both hands do it, else false
   Use 1 or 2 parts. Base it on the real ISL sign if you know it, otherwise an iconic gesture (e.g. EAT = bunched at mouth, tap).
Reply with JSON only, no other text. Example:
{"glosses":["TOMORROW","ME","MARKET","GO"],"note":"Time first, then who, where, and the action.","signs":{"TOMORROW":{"both":false,"parts":[{"hand":"thumb_up","at":"chin","move":"push"}]},"MARKET":{"both":true,"parts":[{"hand":"flat","at":"front","move":"circle"}]},"GO":{"both":false,"parts":[{"hand":"point","at":"front","move":"push"}]}}}`;

const pick = (value, list, fallback) => (list.includes(String(value).toLowerCase()) ? String(value).toLowerCase() : fallback);

// Keep only valid recipes made of known building blocks.
function cleanRecipe(raw) {
  const parts = (Array.isArray(raw?.parts) ? raw.parts : [raw])
    .filter((p) => p && typeof p === 'object')
    .slice(0, 2)
    .map((p) => ({
      hand: pick(p.hand, HANDS, 'flat'),
      at: pick(p.at, PLACES, 'front'),
      move: pick(p.move, MOVES, 'still'),
    }));
  return parts.length ? { both: raw?.both === true, parts } : null;
}

/**
 * @param {string} text
 * @param {string[]} known glosses the avatar already has animations for
 * @returns {Promise<{ glosses: string[], note: string, signs: Record<string, {both: boolean, parts: object[]}> }>}
 */
export async function analyzeText(text, known = []) {
  const knownSet = new Set(known.map(cleanGloss).filter(Boolean));
  const out = await generateJson({
    system: SYSTEM,
    prompt: `KNOWN SIGNS: ${[...knownSet].join(', ') || '(none)'}\n\nSentence: ${text}`,
    maxTokens: 700,
  });

  const glosses = (Array.isArray(out?.glosses) ? out.glosses : []).map(cleanGloss).filter(Boolean).slice(0, MAX_GLOSSES);
  const signs = {};
  for (const [word, recipe] of Object.entries(out?.signs && typeof out.signs === 'object' ? out.signs : {})) {
    const gloss = cleanGloss(word);
    if (!gloss || knownSet.has(gloss) || !glosses.includes(gloss) || /^\d+$/.test(gloss)) continue;
    const clean = cleanRecipe(recipe);
    if (clean) signs[gloss] = clean;
    if (Object.keys(signs).length >= MAX_NEW_SIGNS) break;
  }
  return { glosses, note: String(out?.note || '').trim().slice(0, 200), signs };
}
