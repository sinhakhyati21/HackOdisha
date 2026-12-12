// Sign dictionary (the RAG knowledge base) =
//   data/isl-kb-notation.json  ~770 ISL signs converted from HamNoSys notation (text_to_isl, GPL-2.0)
//   data/isl-kb-ai.json        common words described by the LLM ahead of time (build-ai-kb script)
//   AI descriptions made in this browser (when isl-kb-ai.json is empty)
//   data/signs.json            team recordings (committed)
//   recordings saved in this browser
// For each sign, the closest entries are retrieved (matcher.js) and the LLM picks the word.
// Recording mode adds examples here; "Copy signs.json" exports everything so it can be
// pasted into client/src/data/signs.json and shared with the team.
import base from '../data/signs.json';
import notationKb from '../data/isl-kb-notation.json';
import aiKb from '../data/isl-kb-ai.json';
import vocabulary from '../data/vocabulary.json';

const KEY = 'sanket.recordings';
const AI_KEY = 'sanket.ai-signs'; // descriptions written by the LLM (no recording needed)
const AI_DONE_KEY = 'sanket.ai-vocab-done';
const MAX_EXAMPLES = 5;

// Same rule as the server's cleanGloss: "thank you" -> "THANK_YOU"
export const cleanGloss = (g) => String(g).toUpperCase().trim().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');

function read(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

const readLocal = () => read(KEY);
const writeLocal = (data) => localStorage.setItem(KEY, JSON.stringify(data));

/** Save AI-written descriptions ({ GLOSS: [text] }); replaces older AI text for those words. */
export function addAiSigns(signs) {
  const ai = read(AI_KEY);
  for (const [gloss, examples] of Object.entries(signs || {})) {
    const g = cleanGloss(gloss);
    if (g && Array.isArray(examples) && examples.length) ai[g] = examples.slice(0, 2);
  }
  localStorage.setItem(AI_KEY, JSON.stringify(ai));
  return loadDictionary();
}

export function removeAiSign(gloss, description) {
  const ai = read(AI_KEY);
  ai[gloss] = (ai[gloss] || []).filter((d) => d !== description);
  if (!ai[gloss].length) delete ai[gloss];
  localStorage.setItem(AI_KEY, JSON.stringify(ai));
  return loadDictionary();
}

export const isAiSign = (gloss, description) => (read(AI_KEY)[gloss] || []).includes(description);

/** Merged dictionary: gloss -> unique example descriptions. */
export function loadDictionary() {
  const local = readLocal();
  const out = {};
  for (const src of [notationKb, aiKb, read(AI_KEY), base, local]) {
    for (const [gloss, examples] of Object.entries(src)) {
      if (!Array.isArray(examples)) continue;
      const list = (out[gloss] ||= []);
      for (const ex of examples) if (typeof ex === 'string' && ex && !list.includes(ex)) list.push(ex);
    }
  }
  return out;
}

/** Save one recorded description under a gloss (keeps the newest few). */
export function addRecording(gloss, description) {
  const g = cleanGloss(gloss);
  if (!g || !description) return loadDictionary();
  const local = readLocal();
  const list = (local[g] ||= []);
  if (!list.includes(description)) list.push(description);
  local[g] = list.slice(-MAX_EXAMPLES);
  writeLocal(local);
  return loadDictionary();
}

/** Remove one example recorded in this browser (signs.json entries stay). */
export function removeRecording(gloss, description) {
  const local = readLocal();
  local[gloss] = (local[gloss] || []).filter((d) => d !== description);
  if (!local[gloss].length) delete local[gloss];
  writeLocal(local);
  return loadDictionary();
}

export const isLocalRecording = (gloss, description) => (readLocal()[gloss] || []).includes(description);

/** Pretty JSON of the merged dictionary, sorted by gloss, ready for signs.json. */
export function exportDictionary() {
  const dict = loadDictionary();
  const sorted = Object.fromEntries(Object.keys(dict).sort().map((k) => [k, dict[k]]));
  return `${JSON.stringify(sorted, null, 2)}\n`;
}

// ---- AI vocabulary (words the notation files don't cover) ----

/** True if nobody has generated the AI vocabulary yet (no committed file, not done in this browser). */
export const needsAiVocabulary = () => !Object.keys(aiKb).length && !localStorage.getItem(AI_DONE_KEY);
export const markAiVocabularyDone = () => localStorage.setItem(AI_DONE_KEY, '1');

/** The avatar's words (so both directions agree) + common words missing from the notation files. */
export function aiVocabularyWords(avatarWords = []) {
  const words = [...avatarWords, ...vocabulary.filter((w) => !notationKb[w])].map(cleanGloss).filter(Boolean);
  return [...new Set(words)];
}

export const knowledgeBaseSize = () => Object.keys(loadDictionary()).length;
