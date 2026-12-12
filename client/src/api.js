// Thin fetch wrapper. In dev, Vite proxies /api to the Node server.
import { matchLocally } from './lib/matcher.js';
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

  // Is the LLM (Featherless) set up on the server? -> { provider, configured, model }
  llmStatus: () => request('/llm/status'),

  // ISL glosses -> natural sentence (Featherless LLM). Falls back to a plain join if the server or LLM is unavailable.
  async glossToText(glosses) {
    try {
      return { ...(await post('/llm/gloss-to-text', { glosses })), source: 'llm' };
    } catch (e) {
      const s = glosses.join(' ').toLowerCase().replace(/_/g, ' ');
      return { sentence: s.charAt(0).toUpperCase() + s.slice(1) + '.', alternatives: [], source: 'fallback', error: e.message };
    }
  },

  // One sign's text description -> { gloss, confidence, alternatives } (Featherless LLM matches it
  // against the dictionary). Falls back to the in-browser nearest match if the server or LLM fails.
  async recognizeSign(description, dictionary) {
    try {
      return { ...(await post('/sign/recognize', { description, dictionary })), source: 'llm' };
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
