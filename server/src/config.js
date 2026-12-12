// All settings come from environment variables (server/.env in development).
// Read once per app instance so tests can pass their own values.

function list(value, fallback) {
  return (value || fallback)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function int(value, fallback) {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(env = process.env) {
  return {
    port: int(env.PORT, 5000),
    clientOrigins: list(env.CLIENT_ORIGIN, 'http://localhost:5173'),

    ml: {
      // Python recognizer (ml/). The browser talks to its WebSocket directly;
      // Express only checks its health and tells the client where it is.
      url: (env.ML_URL || 'http://localhost:8000').replace(/\/$/, ''),
      publicWsUrl: env.ML_PUBLIC_WS_URL || 'ws://localhost:8000/ws/recognize',
    },

    llm: {
      apiKey: env.FEATHERLESS_API_KEY || '',
      baseUrl: (env.FEATHERLESS_BASE_URL || 'https://api.featherless.ai/v1').replace(/\/$/, ''),
      model: env.FEATHERLESS_MODEL || 'Qwen/Qwen2.5-7B-Instruct',
      timeoutMs: int(env.LLM_TIMEOUT_MS, 15000),
    },

    gnani: {
      apiKey: env.GNANI_API_KEY || '',
      sttUrl: env.GNANI_STT_URL || 'https://api.vachana.ai/stt/v3',
      sttModel: env.GNANI_STT_MODEL || 'prisma-v3.0',
      ttsUrl: env.GNANI_TTS_URL || 'https://api.vachana.ai/api/v1/tts/inference',
      ttsModel: env.GNANI_TTS_MODEL || 'timbre-v2.5',
      ttsSampleRate: int(env.GNANI_TTS_SAMPLE_RATE, 48000),
      voices: {
        'hi-IN': env.GNANI_VOICE_HI || 'Nalini',
        'en-IN': env.GNANI_VOICE_EN || 'Kaveri',
        'hi-en': env.GNANI_VOICE_HINGLISH || 'Poorvi',
      },
      timeoutMs: int(env.GNANI_TIMEOUT_MS, 20000),
    },

    // Optional: path to an ffmpeg binary. Needed to convert Chrome's webm
    // recordings to wav for Gnani. Falls back to ffmpeg-static, then PATH.
    ffmpegPath: env.FFMPEG_PATH || '',
  };
}
