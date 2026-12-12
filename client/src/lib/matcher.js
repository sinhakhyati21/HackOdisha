// In-browser backup recogniser (PLAN.md §4 "Backup recogniser"): nearest match between a
// sign description and the descriptions in the dictionary, with no network.
// Descriptions come from the same extractor, so comparing their phrases works well enough
// as a fallback when the LLM is slow, rate-limited or not configured.

/** "Right hand: fist, palm down, at chest, held still. Left hand: not visible." -> Set of "right:fist", ... */
export function phrases(description) {
  const out = new Set();
  let section = 'both';
  for (const sentence of String(description).split(/\.\s*/)) {
    const m = sentence.match(/^(Right hand|Left hand|Both hands)\s*:?\s*(.*)$/i);
    let body = sentence;
    if (m) {
      section = m[1].split(' ')[0].toLowerCase();
      body = m[2];
    }
    for (const part of body.split(',')) {
      const p = part.trim().toLowerCase();
      if (p) out.add(`${section}:${p}`);
    }
  }
  return out;
}

export function similarity(a, b) {
  const A = phrases(a);
  const B = phrases(b);
  let shared = 0;
  for (const p of A) if (B.has(p)) shared++;
  const union = A.size + B.size - shared;
  return union ? shared / union : 0;
}

/**
 * @param {string} description  the sign just performed
 * @param {Record<string, string[]>} dictionary  gloss -> example descriptions
 * @returns {{ gloss: string, confidence: number, alternatives: string[] }}
 */
export function matchLocally(description, dictionary, minScore = 0.3) {
  const scores = Object.entries(dictionary || {})
    .map(([gloss, examples]) => ({
      gloss,
      score: Math.max(0, ...(examples || []).map((ex) => similarity(description, ex))),
    }))
    .sort((a, b) => b.score - a.score);
  const best = scores[0];
  if (!best || best.score < minScore) return { gloss: 'UNKNOWN', confidence: 0, alternatives: scores.slice(0, 2).map((s) => s.gloss) };
  return {
    gloss: best.gloss,
    confidence: Math.round(best.score * 100) / 100,
    alternatives: scores.slice(1, 3).filter((s) => s.score >= minScore / 2).map((s) => s.gloss),
  };
}
