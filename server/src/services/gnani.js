// Gnani (Vachana) speech APIs: Prisma STT (REST, clips up to 30 s) and Timbre TTS.
// Docs: https://docs.gnani.ai/api/introduction/quick-start
import { HttpError, fetchWithTimeout, upstreamErrorText } from '../lib/http.js';
import { prepareAudio } from './audio.js';

// Gnani's supported language codes (STT and TTS). Odia is not supported.
const STT_LANGS = new Set(['bn-IN', 'en-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'pa-IN', 'ta-IN', 'te-IN']);
const TTS_LANGS = new Set([...STT_LANGS, 'hi-en']);
const SHORT = { hi: 'hi-IN', en: 'en-IN', bn: 'bn-IN', gu: 'gu-IN', kn: 'kn-IN', ml: 'ml-IN', mr: 'mr-IN', pa: 'pa-IN', ta: 'ta-IN', te: 'te-IN', hinglish: 'hi-en' };

const MAX_TTS_TEXT = 500;

export function normaliseLang(lang, { allowAuto = false, tts = false } = {}) {
  const raw = String(lang || 'hi-IN').trim();
  const lower = raw.toLowerCase();
  if (lower === 'or' || lower === 'or-in') {
    throw new HttpError(422, "Odia isn't supported by Gnani. Use the browser's speech recognition / voice for Odia.");
  }
  if (allowAuto && (lower === 'auto' || lower === 'indic-auto')) return 'indic-auto';
  const code = SHORT[lower] || (lower === 'hi-en' ? 'hi-en' : raw.replace(/^(\w{2})-(\w{2})$/, (_, a, b) => `${a.toLowerCase()}-${b.toUpperCase()}`));
  const allowed = tts ? TTS_LANGS : STT_LANGS;
  if (!allowed.has(code)) {
    throw new HttpError(400, `Unsupported language "${raw}". Use one of: ${[...allowed].join(', ')}`);
  }
  return code;
}

export function createGnaniService(config, { ffmpegPath = '' } = {}) {
  function requireKey() {
    if (!config.apiKey) {
      throw new HttpError(503, 'Gnani is not configured: set GNANI_API_KEY in server/.env');
    }
  }

  return {
    configured: Boolean(config.apiKey),

    /** Audio buffer -> { text, language } (plan: /api/speech/stt) */
    async stt(buffer, mimetype, lang) {
      requireKey();
      const language = normaliseLang(lang, { allowAuto: config.sttModel === 'prisma-v3.0' });
      const audio = await prepareAudio(buffer, mimetype, ffmpegPath);

      const form = new FormData();
      form.append('audio_file', new Blob([audio.buffer], { type: audio.mimetype }), `speech.${audio.extension}`);
      form.append('language_code', language);
      if (config.sttModel) form.append('model', config.sttModel);

      const res = await fetchWithTimeout(
        config.sttUrl,
        { method: 'POST', headers: { 'X-API-Key-ID': config.apiKey }, body: form },
        config.timeoutMs,
        'Gnani STT',
      );
      if (!res.ok) {
        throw new HttpError(502, `Gnani STT failed (${res.status}): ${await upstreamErrorText(res)}`);
      }
      const data = await res.json();
      if (data.success === false) {
        throw new HttpError(502, `Gnani STT failed: ${data.error || data.message || 'unknown error'}`);
      }
      return {
        text: (data.transcript || '').trim(),
        language: data.detected_language_code || language,
      };
    },

    /** Text -> WAV buffer (plan: /api/speech/tts) */
    async tts(text, lang) {
      requireKey();
      if (typeof text !== 'string' || !text.trim()) throw new HttpError(400, 'text must be a non-empty string');
      if (text.length > MAX_TTS_TEXT) throw new HttpError(400, `text must be at most ${MAX_TTS_TEXT} characters`);
      const language = normaliseLang(lang, { tts: true });

      const res = await fetchWithTimeout(
        config.ttsUrl,
        {
          method: 'POST',
          headers: { 'X-API-Key-ID': config.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: text.trim(),
            voice: config.voices[language] || config.voices['hi-IN'],
            model: config.ttsModel,
            language,
            speed: 1.0,
            audio_config: {
              sample_rate: config.ttsSampleRate,
              num_channels: 1,
              sample_width: 2,
              encoding: 'linear_pcm',
              container: 'wav',
            },
          }),
        },
        config.timeoutMs,
        'Gnani TTS',
      );
      if (!res.ok) {
        throw new HttpError(502, `Gnani TTS failed (${res.status}): ${await upstreamErrorText(res)}`);
      }
      return {
        audio: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get('content-type') || 'audio/wav',
      };
    },
  };
}
