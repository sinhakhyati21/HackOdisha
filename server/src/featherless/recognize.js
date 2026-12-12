// Sign recognition (PLAN.md §2): match one sign's text description against the sign dictionary.
// The client sends the dictionary (client/src/data/signs.json + recordings made in the browser),
// so new recordings work immediately without restarting the server.
import { generateJson } from './client.js';
import { cleanGloss } from './translate.js';

export const UNKNOWN = 'UNKNOWN';

const SYSTEM = `You recognise Indian Sign Language signs from text descriptions made by a hand-tracking program.
You get a DICTIONARY of candidate words retrieved from an ISL knowledge base (word -> example descriptions)
and one SIGN description. The examples are approximate, so look for the best overall fit.
Pick the dictionary word whose examples best match the SIGN. The descriptions use the same fixed phrases,
so compare them part by part: handshape and location matter most, then movement, then palm direction,
then whether one or both hands are used. Small differences in one part are normal between people.
If no word matches reasonably, answer "UNKNOWN".
confidence: 0 to 1, how sure you are. alternatives: up to 2 other likely dictionary words, best first.
Reply with JSON only: {"gloss": "HELLO", "confidence": 0.8, "alternatives": ["ME"]}`;

/**
 * @param {string} description  e.g. "Right hand: flat hand, all fingers open, palm facing camera, at forehead, moves outward. Left hand: not visible."
 * @param {Record<string, string[]>} dictionary  gloss -> example descriptions
 * @returns {Promise<{ gloss: string, confidence: number, alternatives: string[] }>}
 */
// Same description + same dictionary = same answer (temperature 0), so remember recent answers.
const CACHE_MAX = 300;
const cache = new Map();

export async function recognizeSign(description, dictionary) {
  const glosses = Object.keys(dictionary);
  if (!glosses.length) return { gloss: UNKNOWN, confidence: 0, alternatives: [] };

  const key = JSON.stringify([description, dictionary]);
  if (cache.has(key)) return { ...cache.get(key), cached: true };
  const result = await askLlm(description, dictionary, glosses);
  cache.set(key, result);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); // drop the oldest
  return result;
}

/** A tiny request that wakes the model up, so the first real sign isn't slow. */
export async function warmUp() {
  await generateJson({ system: 'Reply with JSON only.', prompt: 'Return {"ok": true}', maxTokens: 8, retries429: 0, timeoutMs: 15000 });
}

async function askLlm(description, dictionary, glosses) {
  const lines = glosses.map((g) => `${g}:\n${dictionary[g].map((d, i) => `  ${i + 1}) ${d}`).join('\n')}`);
  const out = await generateJson({
    system: SYSTEM,
    prompt: `DICTIONARY:\n${lines.join('\n')}\n\nSIGN: ${description}`,
    maxTokens: 80,
    // The client already shows a guess, so don't sit through long retries: fail fast to the fallback.
    retries429: 1,
    timeoutMs: 8000,
  });

  // Only accept words that are really in the dictionary.
  const known = new Set(glosses);
  const gloss = cleanGloss(out?.gloss || '');
  const confidence = Math.min(1, Math.max(0, Number(out?.confidence) || 0));
  const alternatives = (Array.isArray(out?.alternatives) ? out.alternatives : [])
    .map(cleanGloss)
    .filter((g) => known.has(g) && g !== gloss)
    .slice(0, 2);
  if (!known.has(gloss)) return { gloss: UNKNOWN, confidence: 0, alternatives };
  return { gloss, confidence, alternatives };
}
