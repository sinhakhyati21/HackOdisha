// Gnani (Vachana) speech, called with fetch. Key GNANI_API_KEY lives only in server/.env.
//   speechToText: Prisma v3.0 REST, one recording of up to 30 s -> text
//   textToSpeech: Timbre v2.5 REST -> WAV audio
// Docs: https://docs.gnani.ai/api/introduction/quick-start

const STT_URL = 'https://api.vachana.ai/stt/v3';
const TTS_URL = 'https://api.vachana.ai/api/v1/tts/inference';
const TIMEOUT_MS = 20000;
const MAX_TTS_TEXT = 500;

// Languages Gnani understands. STT can take a list of up to 4 and works out which one was spoken.
const LANGS = ['en-IN', 'hi-IN', 'bn-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'pa-IN', 'ta-IN', 'te-IN'];
const TTS_LANGS = new Set([...LANGS, 'hi-en']);
// Default Timbre v2.5 voice for each language we speak in. Override per language in server/.env
// with GNANI_VOICE_EN, GNANI_VOICE_HI and GNANI_VOICE_HINGLISH.
const VOICES = { 'en-IN': 'Kaveri', 'hi-IN': 'Nalini', 'hi-en': 'Poorvi' };
const VOICE_ENV = { 'en-IN': 'GNANI_VOICE_EN', 'hi-IN': 'GNANI_VOICE_HI', 'hi-en': 'GNANI_VOICE_HINGLISH' };

export const config = () => ({
  key: process.env.GNANI_API_KEY,
  // What the hearing person may speak. Default: English or Hindi, detected automatically.
  sttLanguages: process.env.GNANI_STT_LANGUAGES || 'en-IN,hi-IN',
});

/** The voice for a language: its .env setting if there is one, else our default. */
export function voiceFor(language) {
  const custom = process.env[VOICE_ENV[language]]?.trim();
  return custom || VOICES[language] || VOICES['en-IN'];
}

export const isConfigured = () => Boolean(config().key);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function requireKey() {
  const { key } = config();
  if (!key) throw httpError(503, 'Gnani is not set up: add GNANI_API_KEY to server/.env');
  return key;
}

async function call(url, options, what) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      let message = body;
      try {
        const json = JSON.parse(body);
        message = json.error?.message || json.detail?.message || json.message || body;
      } catch {
        /* not JSON */
      }
      // 401/403: bad key or no credit. Report as 503 so the client falls back to the browser voice.
      const status = [401, 402, 403].includes(res.status) ? 503 : 502;
      throw httpError(status, `${what} failed (${res.status}): ${String(message).slice(0, 200)}`);
    }
    return res;
  } catch (e) {
    if (e.status) throw e;
    throw httpError(502, e.name === 'AbortError' ? `${what} took too long` : `${what} is unreachable: ${e.message}`);
  } finally {
    clearTimeout(timer);
  }
}

/** "auto" or "hi-IN" or "en-IN,hi-IN" -> a language_code Prisma v3.0 accepts. */
function sttLanguage(lang) {
  const raw = !lang || lang === 'auto' ? config().sttLanguages : String(lang);
  if (raw === 'indic-auto') return raw;
  const codes = raw.split(',').map((c) => c.trim()).filter((c) => LANGS.includes(c));
  if (!codes.length) throw httpError(400, `Unsupported language "${raw}". Use auto or: ${LANGS.join(', ')}`);
  return codes.slice(0, 4).join(',');
}

/**
 * @param {Buffer} audio WAV, MP3, OGG, FLAC, AAC or M4A, at most 30 s (the client sends 16 kHz WAV)
 * @param {string} contentType e.g. "audio/wav"
 * @param {string} [lang] "auto" (default), one code, or a comma-separated list
 * @returns {Promise<{ text: string, language: string }>}
 */
export async function speechToText(audio, contentType = 'audio/wav', lang = 'auto') {
  const key = requireKey();
  const language = sttLanguage(lang);
  const type = contentType.split(';')[0].trim() || 'audio/wav';
  const ext = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/aac': 'aac', 'audio/mp4': 'm4a' }[type];
  if (!ext) throw httpError(415, `Gnani can't read ${type}. Send WAV, MP3, OGG, FLAC, AAC or M4A.`);

  const form = new FormData();
  form.append('audio_file', new Blob([audio], { type }), `speech.${ext}`);
  form.append('language_code', language);
  form.append('model', 'prisma-v3.0');
  const res = await call(STT_URL, { method: 'POST', headers: { 'X-API-Key-ID': key }, body: form }, 'Gnani speech to text');
  const data = await res.json();
  if (data.success === false) {
    throw httpError(502, `Gnani speech to text failed: ${data.error?.message || data.error || 'unknown error'}`);
  }
  return { text: String(data.transcript || '').trim(), language: data.detected_language_code || language };
}

// The same few sentences (phrases, "Thank you") are spoken again and again: keep recent audio.
const CACHE_MAX = 100;
const cache = new Map();

/**
 * @param {string} text  at most 500 characters
 * @param {string} [lang] "en-IN" (default), "hi-IN", "hi-en" (Hinglish), …
 * @returns {Promise<{ audio: Buffer, contentType: string }>}
 */
export async function textToSpeech(text, lang = 'en-IN') {
  const key = requireKey();
  const clean = String(text || '').trim();
  if (!clean) throw httpError(400, 'text is required');
  if (clean.length > MAX_TTS_TEXT) throw httpError(400, `text is too long (max ${MAX_TTS_TEXT} characters)`);
  const language = TTS_LANGS.has(lang) ? lang : 'en-IN';
  const voice = voiceFor(language);

  const cacheKey = JSON.stringify([clean, language, voice]);
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const res = await call(
    TTS_URL,
    {
      method: 'POST',
      headers: { 'X-API-Key-ID': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: clean,
        voice,
        model: 'timbre-v2.5',
        language,
        speed: 1.0,
        // 24 kHz mono WAV: clear speech, small enough (about 48 KB a second), plays in every browser.
        audio_config: { sample_rate: 24000, num_channels: 1, sample_width: 2, encoding: 'linear_pcm', container: 'wav' },
      }),
    },
    'Gnani text to speech',
  );
  const result = { audio: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') || 'audio/wav' };
  cache.set(cacheKey, result);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); // drop the oldest
  return result;
}
