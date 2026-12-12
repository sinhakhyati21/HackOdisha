// Sanket's two LLM tasks, done with Featherless:
//   textToGloss: English sentence -> ISL glosses the avatar can play
//   glossToText: recognised ISL glosses -> natural English sentence
import { generateJson } from './client.js';

const MAX_GLOSSES = 30;

// "fever!" -> "FEVER", "thank you" -> "THANK_YOU". Keeps A-Z, digits and _.
export const cleanGloss = (g) =>
  String(g).toUpperCase().trim().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');

const TEXT_TO_GLOSS_SYSTEM = `You translate English, Hindi or Hinglish (Hindi may be in Devanagari script) into Indian Sign Language (ISL) glosses for a signing avatar.
Rules:
- Output ISL word order: time words first, then topic/subject, object, verb. Question words (WHAT, WHERE, WHEN, WHO, WHY, HOW) go at the end.
- Drop articles (a, an, the), forms of "be" (is, am, are, was), "do/does" helpers and most prepositions.
- Use the base form of words: no -ing/-ed/-s endings. Pronouns: I/my/me -> ME, you/your -> YOU.
- PREFER a gloss from the KNOWN SIGNS list whenever one has the same meaning (e.g. "drink" -> WATER, "physician" -> DOCTOR, "thanks" -> THANK_YOU).
- Glosses are always English words, also for Hindi input (पानी -> WATER).
- If no known sign fits, keep the plain English word in uppercase; the avatar will fingerspell it. Keep names and places as one word each.
- Numbers as words (TWO, TEN).
- Each gloss is one uppercase token; join multi-word signs with _ (THANK_YOU).
Reply with JSON only, no other text: {"glosses": ["ME", "FEVER"]}`;

/**
 * @param {string} text   what the hearing person said or typed
 * @param {string[]} known glosses that have an avatar animation (sent by the client)
 * @returns {Promise<{ glosses: string[] }>}
 */
export async function textToGloss(text, known = []) {
  const knownList = known.map(cleanGloss).filter(Boolean);
  const prompt = `KNOWN SIGNS: ${knownList.join(', ') || '(none)'}\n\nSentence: ${text}`;
  const out = await generateJson({ system: TEXT_TO_GLOSS_SYSTEM, prompt });
  const glosses = (Array.isArray(out?.glosses) ? out.glosses : [])
    .map(cleanGloss)
    .filter(Boolean)
    .slice(0, MAX_GLOSSES);
  return { glosses };
}

const GLOSS_TO_TEXT_SYSTEM = `You turn Indian Sign Language (ISL) glosses, signed by a deaf person, into one short natural English sentence in first person, as they would say it.
Add the missing small words (is, a, the, have) and fix the word order. Do not add new facts.
One ISL sign can mean different things, so each sign may come with OPTIONS (best guess first, separated by "/").
For each sign pick the option that makes the most sensible sentence together with the other signs.
Also give up to 2 alternative readings if the sentence is still ambiguous.
The signs come from a camera and can be misread. If no choice of options gives a sentence a person would
really say (random unrelated words), do not invent one: set "makes_sense" to false and "sentence" to "".
Reply with JSON only, no other text: {"sentence": "I have a fever.", "alternatives": [], "makes_sense": true}`;

/**
 * @param {string[]} glosses e.g. ["ME", "FEVER", "TWO", "DAY"]
 * @param {string[][]} [options] per sign, other possible words (from recognition), e.g. [[], ["HOT"], [], []]
 * @returns {Promise<{ sentence: string, alternatives: string[] }>}
 */
export async function glossToText(glosses, options = []) {
  const signs = glosses.map((g, i) => {
    const alts = (Array.isArray(options[i]) ? options[i] : []).map(cleanGloss).filter((a) => a && a !== cleanGloss(g)).slice(0, 2);
    return [cleanGloss(g), ...alts].join('/');
  });
  const out = await generateJson({
    system: GLOSS_TO_TEXT_SYSTEM,
    prompt: `Signs in order: ${signs.join(' ')}`,
  });
  const sentence = String(out?.sentence || '').trim();
  return {
    sentence,
    makesSense: out?.makes_sense !== false && sentence.length > 0,
    alternatives: (Array.isArray(out?.alternatives) ? out.alternatives : []).map(String).slice(0, 2),
  };
}
