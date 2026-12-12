// Splits the sentence the avatar signs into one spoken chunk per sign, so "Speak aloud" can
// voice each part as its sign starts. English word order is kept: ISL often puts words in a
// different order, so a word whose sign comes earlier is said with the next sign instead.
//
//   alignSpeech("Doctor, I have a fever.", ["DOCTOR", "ME", "FEVER", "HAVE"])
//   -> ["Doctor,", "I", "", "have a fever."]

// Words that a gloss stands for besides its own name.
const ALSO = {
  ME: ['i', 'me', 'my', 'mine', 'myself', 'im', 'ive', 'id', 'ill'],
  YOU: ['you', 'your', 'yours', 'yourself', 'youre', 'youve'],
  WE: ['we', 'us', 'our', 'ours'],
  HE: ['he', 'him', 'his'],
  SHE: ['she', 'her', 'hers'],
  THEY: ['they', 'them', 'their'],
  NO: ['no', 'not', 'dont', 'cant', 'never'],
  YES: ['yes', 'yeah', 'ok', 'okay'],
};

const norm = (word) => word.toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/g, '');

/** Does this (normalised) word belong to this gloss? Handles plurals and -ing/-ed. */
function matches(word, gloss) {
  if (!word) return false;
  const names = [...gloss.toLowerCase().split('_'), ...(ALSO[gloss] || [])];
  const stem = word.replace(/(ing|ed|es|s)$/, ''); // days -> day, fevers -> fever
  return names.some((name) => {
    if (word === name) return true;
    if (stem.length >= 3 && stem === name) return true; // but "is" is not "i"
    // Longer words may carry an ending we didn't strip (helped -> help); "the" never matches "they".
    return name.length >= 4 && word.startsWith(name) && word.length - name.length <= 3;
  });
}

/**
 * @param {string} sentence what is said aloud (English, or Hindi)
 * @param {string[]} units the glosses in the order the avatar signs them (one per sign)
 * @returns {string[]} one chunk per unit; some chunks may be empty
 */
export function alignSpeech(sentence, units) {
  const words = String(sentence).trim().split(/\s+/).filter(Boolean);
  const n = units.length;
  if (!n) return [];
  const chunks = units.map(() => []);
  if (!words.length) return chunks.map(() => '');

  // Which sign does each word go with? Never earlier than the word before it (keeps word order).
  const used = new Set();
  let current = 0;
  let matchedAny = false;
  const placed = words.map((word) => {
    const w = norm(word);
    let at = -1;
    for (let j = 0; j < n; j++) {
      if (!used.has(j) && matches(w, units[j])) {
        at = j;
        break;
      }
    }
    if (at >= 0) {
      used.add(at);
      matchedAny = true;
      current = Math.max(current, at);
    }
    return current;
  });

  // Nothing matched (e.g. a Hindi sentence): spread the words evenly over the signs.
  words.forEach((word, i) => {
    const k = matchedAny ? placed[i] : Math.floor((i * n) / words.length);
    chunks[k].push(word);
  });
  return chunks.map((c) => c.join(' '));
}
