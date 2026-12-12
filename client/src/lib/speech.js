// Voice in and out: speak() and listen().
// Uses Gnani (Indian-language speech, through our server) when the server has GNANI_API_KEY,
// and the browser's Web Speech API when it hasn't, or when a Gnani call fails.
import { api } from '../api.js';

const hasWindow = typeof window !== 'undefined'; // false in node tests

// ---- Is Gnani available? Asked once; after a failure, use the browser for a minute. ----

const RETRY_MS = 60_000;
let status = null; // Promise<boolean>
let offUntil = 0;

function gnaniReady() {
  if (Date.now() < offUntil) return Promise.resolve(false);
  if (!status) status = api.speechStatus().then((s) => Boolean(s?.configured)).catch(() => false);
  return status;
}

function gnaniFailed(e) {
  console.warn('Gnani speech failed, using the browser instead:', e?.message || e);
  offUntil = Date.now() + RETRY_MS;
}

// ---- Speaking ----

/** "hi-IN" for text in Devanagari (Hindi), else "en-IN". */
export const languageOf = (text) => (/[\u0900-\u097F]/.test(String(text)) ? 'hi-IN' : 'en-IN');

const audioCache = new Map(); // "lang|text" -> Promise of an object URL of the audio
const AUDIO_CACHE_MAX = 80;
let playing = null;
let speakId = 0; // bumped by stopSpeaking(): anything queued before that is dropped
let queue = Promise.resolve();

/** Stop talking now and forget anything still queued. */
export function stopSpeaking() {
  speakId++;
  queue = Promise.resolve();
  if (playing) {
    playing.pause();
    playing = null;
  }
  if (hasWindow && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

// Resolves when the browser voice has finished (or after a safety timeout: Chrome sometimes
// never fires onend).
function browserSay(text, lang) {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.95;
    u.onend = u.onerror = () => resolve();
    setTimeout(resolve, 2000 + text.length * 120);
    window.speechSynthesis.speak(u);
  });
}

// Says one text and resolves when it has finished: Gnani if available, else the browser voice.
async function sayOnce(text, lang, id) {
  if (await gnaniReady()) {
    try {
      const url = await gnaniAudioUrl(text, lang);
      if (id !== speakId) return;
      const audio = new Audio(url);
      playing = audio;
      await new Promise((resolve, reject) => {
        audio.onended = resolve;
        audio.onpause = resolve; // stopSpeaking()
        audio.onerror = () => reject(new Error('could not play the audio'));
        audio.play().catch(reject);
      });
      return;
    } catch (e) {
      if (e?.name !== 'NotAllowedError') gnaniFailed(e); // NotAllowedError: autoplay, not Gnani's fault
    }
  }
  if (id === speakId) await browserSay(text, lang);
}

/** Say `text` after whatever is being said now finishes. */
export function speakInOrder(text, lang = 'en-IN') {
  if (!text) return;
  const id = speakId;
  queue = queue.then(() => (id === speakId ? sayOnce(text, lang, id) : null)).catch(() => {});
}

// Cached as a promise, so a word that is still being fetched isn't asked for twice.
function gnaniAudioUrl(text, lang) {
  const key = `${lang}|${text}`;
  if (!audioCache.has(key)) {
    const url = api.textToSpeech(text, lang).then((blob) => URL.createObjectURL(blob));
    url.catch(() => audioCache.delete(key));
    audioCache.set(key, url);
    if (audioCache.size > AUDIO_CACHE_MAX) {
      const [oldKey, old] = audioCache.entries().next().value;
      audioCache.delete(oldKey);
      old.then(URL.revokeObjectURL, () => {});
    }
  }
  return audioCache.get(key);
}

/** Say `text` aloud. A new call stops whatever is being said. */
export function speak(text, lang = 'en-IN') {
  if (!text) return;
  stopSpeaking();
  speakInOrder(text, lang);
}

// ---- Listening ----

const Recognition = hasWindow ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const canRecord = hasWindow && Boolean(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
export const canListen = Boolean(Recognition) || canRecord;

/**
 * Starts one listening session. Returns a stop() function.
 * onResult(text, isFinal): the browser gives words as they are said; Gnani gives the whole
 * sentence once the person stops talking (a pause of about a second) or presses Stop.
 */
export function listen(opts) {
  let stopped = false;
  let stop = null;
  // Gnani handles English and Hindi; other languages (e.g. Odia, or-IN) use the browser.
  const gnaniLang = !opts.lang || ['auto', 'en-IN', 'hi-IN'].includes(opts.lang);
  gnaniReady().then((ok) => {
    if (stopped) return opts.onEnd?.();
    if (ok && canRecord && gnaniLang) stop = gnaniListen(opts);
    else stop = browserListen(opts);
  });
  return () => {
    stopped = true;
    stop?.();
  };
}

function browserListen({ lang = 'en-IN', onResult, onEnd, onError }) {
  if (!Recognition) {
    onError?.('Speech input is not supported in this browser. Use Chrome or Edge, or type instead.');
    onEnd?.();
    return () => {};
  }
  const rec = new Recognition();
  rec.lang = lang;
  rec.interimResults = true;
  rec.onresult = (e) => {
    const res = e.results[e.results.length - 1];
    onResult?.(res[0].transcript, res.isFinal);
  };
  rec.onerror = (e) =>
    onError?.(e.error === 'not-allowed' ? 'Microphone access is blocked. Allow it in the browser address bar.' : `Speech input stopped: ${e.error}`);
  rec.onend = () => onEnd?.();
  rec.start();
  return () => rec.stop();
}

const SILENCE_MS = 1100; // this long quiet after speech = done
const NO_SPEECH_MS = 8000; // give up if nothing is said
const MAX_MS = 25000; // Gnani takes up to 30 s per recording
const CALIBRATE_MS = 300; // first moments: measure the room's noise

// Records the microphone as 16 kHz WAV in the browser (Gnani can't read Chrome's webm),
// stops by itself after a pause, then sends it to /api/speech/stt.
function gnaniListen({ lang = 'auto', onResult, onEnd, onError }) {
  const chunks = [];
  let ctx;
  let stream;
  let source;
  let node;
  let done = false;
  let heard = false;
  let noise = 0;
  let noiseFrames = 0;
  const startedAt = performance.now();
  let lastLoud = startedAt;

  const release = () => {
    node?.disconnect();
    source?.disconnect();
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
  };

  async function finish(reason) {
    if (done) return;
    done = true;
    release();
    if (!heard) {
      if (reason !== 'stop') onError?.("Didn't hear anything. Check the microphone and try again, or type instead.");
      return onEnd?.();
    }
    try {
      const wav = toWav(chunks, ctx.sampleRate, 16000);
      const { text } = await api.speechToText(wav, lang === 'en-IN' ? 'auto' : lang);
      if (text) onResult?.(text, true);
      else onError?.("Didn't catch that. Please say it again.");
    } catch (e) {
      gnaniFailed(e);
      onError?.(`Speech input failed (${e.message}). Try again: the browser's speech recognition will be used.`);
    }
    onEnd?.();
  }

  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
    .then((s) => {
      stream = s;
      if (done) return release();
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      source = ctx.createMediaStreamSource(s);
      // ScriptProcessor is old but simple and works in every browser; 4096 samples ≈ 85 ms.
      node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (e) => {
        if (done) return;
        const data = e.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(data));
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        const now = performance.now();
        if (now - startedAt < CALIBRATE_MS) {
          noise = (noise * noiseFrames + rms) / ++noiseFrames;
          return;
        }
        const loud = rms > Math.max(0.012, noise * 2.5);
        if (loud) {
          heard = true;
          lastLoud = now;
        }
        if (heard && now - lastLoud > SILENCE_MS) finish('pause');
        else if (!heard && now - startedAt > NO_SPEECH_MS) finish('silence');
        else if (now - startedAt > MAX_MS) finish('max');
      };
      source.connect(node);
      node.connect(ctx.destination); // needed for onaudioprocess to run; the output is silent
    })
    .catch((e) => {
      done = true;
      onError?.(
        e.name === 'NotAllowedError'
          ? 'Microphone access is blocked. Allow it in the browser address bar.'
          : `Could not start the microphone: ${e.message}`,
      );
      onEnd?.();
    });

  return () => finish('stop');
}

/** Float32 chunks at `fromRate` -> 16-bit mono WAV Blob at `toRate`. */
export function toWav(chunks, fromRate, toRate = 16000) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const input = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    input.set(c, offset);
    offset += c.length;
  }
  // Downsample by averaging each block of input samples (a simple low-pass).
  const ratio = fromRate / toRate;
  const length = Math.floor(total / ratio);
  const pcm = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(total, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const v = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const text = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, toRate, true);
  view.setUint32(28, toRate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  new Int16Array(buffer, 44).set(pcm);
  return new Blob([buffer], { type: 'audio/wav' });
}
