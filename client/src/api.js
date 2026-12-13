// Thin fetch wrapper. In dev, Vite proxies /api to the Node server.
import { matchLocally } from './lib/matcher.js';
const BASE = import.meta.env?.VITE_API_URL || '/api'; // env is undefined in node tests

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || `Request failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

// When the LLM answers 503 (no FEATHERLESS_API_KEY, or Featherless down), skip LLM routes for a
// minute and use the simple fallbacks straight away, instead of calling the server for every sign.
const LLM_ROUTE = /^\/(llm|sign)\//;
const LLM_RETRY_MS = 60_000;
let llmOffUntil = 0;

async function post(path, body) {
  const isLlm = LLM_ROUTE.test(path);
  if (isLlm && Date.now() < llmOffUntil) throw new Error('LLM unavailable, using the fallback');
  try {
    return await request(path, { method: 'POST', body: JSON.stringify(body) });
  } catch (e) {
    if (isLlm && e.status === 503) llmOffUntil = Date.now() + LLM_RETRY_MS;
    throw e;
  }
}

const signCache = new Map();

export const api = {
  // AI writes descriptions for words, so they're recognised without recording -> { GLOSS: [text] }
  describeSigns: async (glosses) => (await post('/sign/describe', { glosses })).signs || {},

  // Wake the LLM up when the camera turns on, so the first sign isn't slow. Ignores errors.
  warmupSign: () => request('/sign/warmup', { method: 'POST' }).catch(() => null),

  health: () => request('/health'),

  // Is Gnani (Indian-language speech) set up on the server? -> { provider, configured }
  speechStatus: () => request('/speech/status'),

  // WAV recording -> { text, language } (Gnani speech to text). lang: "auto" = English or Hindi.
  speechToText: (wav, lang = 'auto') =>
    request(`/speech/stt?lang=${encodeURIComponent(lang)}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav }),

  // Text -> audio Blob (Gnani text to speech)
  async textToSpeech(text, lang = 'en-IN') {
    const res = await fetch(`${BASE}/speech/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err = new Error(body.error || `Request failed: ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.blob();
  },

  // Is the LLM (Featherless) set up on the server? -> { provider, configured, model }
  llmStatus: () => request('/llm/status'),

  // ISL glosses -> natural sentence (Featherless LLM). `options` = other possible words per sign, so the
  // LLM can pick each sign's meaning from the whole sentence. Falls back to a plain join if the LLM is unavailable.
  async glossToText(glosses, options = []) {
    const key = glosses.map((g) => String(g).toUpperCase()).join(' ');
    if (key === 'ME THANK_YOU' || key === 'I THANK_YOU' || key === 'THANK_YOU') {
      return { sentence: 'I thank you.', alternatives: [], makesSense: true, source: 'instant' };
    }
    if (key === 'YOU WELCOME' || key === 'WELCOME') {
      return { sentence: 'You are welcome.', alternatives: [], makesSense: true, source: 'instant' };
    }
    try {
      return { ...(await post('/llm/gloss-to-text', { glosses, options })), source: 'llm' };
    } catch (e) {
      const s = glosses.join(' ').toLowerCase().replace(/_/g, ' ');
      return { sentence: s.charAt(0).toUpperCase() + s.slice(1) + '.', alternatives: [], source: 'fallback', error: e.message };
    }
  },

  // One sign's text description -> { gloss, confidence, alternatives } (Featherless LLM matches it
  // against the dictionary). Falls back to the in-browser nearest match if the server or LLM fails.
  async recognizeSign(description, dictionary) {
    // Same description + same dictionary always gets the same answer: reuse it, no network.
    const key = JSON.stringify([description, dictionary]);
    if (signCache.has(key)) return { ...signCache.get(key), source: 'cache' };
    try {
      const res = await post('/sign/recognize', { description, dictionary });
      signCache.set(key, res);
      if (signCache.size > 300) signCache.delete(signCache.keys().next().value);
      return { ...res, source: 'llm' };
    } catch (e) {
      return { ...matchLocally(description, dictionary), source: 'fallback', error: e.message };
    }
  },

  // AI analyze (Featherless LLM): sentence -> { glosses, note, signs } where `signs` are AI-designed
  // recipes for words with no animation. Falls back to textToGloss (no new signs) on failure.
  async analyze(text, known = []) {
    try {
      return { signs: {}, note: '', ...(await post('/llm/analyze', { text, known })), source: 'llm' };
    } catch (e) {
      const res = await this.textToGloss(text, known);
      return { ...res, note: '', signs: {}, source: res.source, error: res.error || e.message };
    }
  },

  // Sentence -> ISL glosses (Featherless LLM). `known` = glosses the avatar has animations for, so the LLM
  // picks those (e.g. "drink" -> WATER) instead of words that would be fingerspelled.
  // Falls back to dropping filler words if the server or LLM is unavailable.
  async textToGloss(text, known = []) {
    try {
      return { ...(await post('/llm/text-to-gloss', { text, known })), source: 'llm' };
    } catch (e) {
      const drop = new Set(['a', 'an', 'the', 'is', 'are', 'am', 'to', 'of', 'do', 'does', 'for']);
      const glosses = text
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter((w) => w && !drop.has(w.toLowerCase()))
        .map((w) => w.toUpperCase());
      return { glosses, source: 'fallback', error: e.message };
    }
  },
};
