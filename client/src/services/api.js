import { localGlossToText, localTextToGloss } from '../data/islData.js';

// Thin fetch wrapper. In dev, Vite proxies /api to the Node server.
const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  health: () => request('/health'),

  /** Convert recognized ISL gloss array -> natural sentence (with local fallback) */
  glossToText: async (glosses) => {
    try {
      const data = await request('/llm/gloss-to-text', {
        method: 'POST',
        body: JSON.stringify({ glosses }),
      });
      return { sentence: data.sentence, source: 'llm' };
    } catch {
      return { sentence: localGlossToText(glosses), source: 'local' };
    }
  },

  /** Convert spoken/typed text -> ISL gloss word order (with local fallback) */
  textToGloss: async (text, lang = 'en') => {
    try {
      const data = await request('/llm/text-to-gloss', {
        method: 'POST',
        body: JSON.stringify({ text, lang }),
      });
      return { glosses: data.glosses || [], source: 'llm' };
    } catch {
      return { glosses: localTextToGloss(text), source: 'local' };
    }
  },

  /** Gnani TTS route (returns Audio Blob) */
  speechTts: async (text, lang = 'en') => {
    const res = await fetch(`${BASE}/speech/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang }),
    });
    if (!res.ok) throw new Error(`TTS failed: ${res.status}`);
    return res.blob();
  },

  /** Gnani STT route (accepts audio FormData/Blob) */
  speechStt: async (audioBlob, lang = 'hi') => {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.webm');
    formData.append('lang', lang);
    const res = await fetch(`${BASE}/speech/stt`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error(`STT failed: ${res.status}`);
    return res.json();
  },
};

/**
 * Speak text aloud: tries Gnani /api/speech/tts for Hindi/Odia when backend is online,
 * and falls back cleanly to browser Web Speech Synthesis.
 */
export async function speakText(text, lang = 'en') {
  if (!text || !text.trim()) return { engine: 'none' };

  if (lang === 'hi' || lang === 'or') {
    try {
      const blob = await api.speechTts(text, lang);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      return { engine: 'gnani' };
    } catch {
      // Fallback to browser SpeechSynthesis below
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'hi' ? 'hi-IN' : lang === 'or' ? 'or-IN' : 'en-IN';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
    return { engine: 'browser' };
  }

  return { engine: 'unsupported' };
}
