// Thin fetch wrapper. In dev, Vite proxies /api to the Node server.
const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  health: () => request('/health'),

  // ISL glosses -> natural sentence. Falls back to a plain join until the LLM route exists.
  async glossToText(glosses) {
    try {
      return await post('/llm/gloss-to-text', { glosses });
    } catch {
      const s = glosses.join(' ').toLowerCase();
      return { sentence: s.charAt(0).toUpperCase() + s.slice(1) + '.', alternatives: [] };
    }
  },

  // Sentence -> ISL glosses. Falls back to dropping filler words until the LLM route exists.
  async textToGloss(text) {
    try {
      return await post('/llm/text-to-gloss', { text });
    } catch {
      const drop = new Set(['a', 'an', 'the', 'is', 'are', 'am', 'to', 'of', 'do', 'does', 'for']);
      const glosses = text
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter((w) => w && !drop.has(w.toLowerCase()))
        .map((w) => w.toUpperCase());
      return { glosses };
    }
  },
};
