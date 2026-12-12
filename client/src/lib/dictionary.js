// Sign dictionary = data/signs.json (committed) + recordings saved in this browser.
// Recording mode adds examples here; "Copy signs.json" exports everything so it can be
// pasted into client/src/data/signs.json and shared with the team.
import base from '../data/signs.json';

const KEY = 'sanket.recordings';
const MAX_EXAMPLES = 5;

// Same rule as the server's cleanGloss: "thank you" -> "THANK_YOU"
export const cleanGloss = (g) => String(g).toUpperCase().trim().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '');

function readLocal() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

const writeLocal = (data) => localStorage.setItem(KEY, JSON.stringify(data));

/** Merged dictionary: gloss -> unique example descriptions. */
export function loadDictionary() {
  const local = readLocal();
  const out = {};
  for (const src of [base, local]) {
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
