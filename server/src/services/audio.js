// Converts browser recordings into a format Gnani accepts.
// Gnani STT takes WAV, MP3, OGG, FLAC, AAC and M4A. Chrome's MediaRecorder
// produces webm/opus, so that (or anything unknown) is converted to 16 kHz mono WAV.
import { spawn } from 'node:child_process';
import { HttpError } from '../lib/http.js';

const ACCEPTED = new Map([
  ['audio/wav', 'wav'],
  ['audio/x-wav', 'wav'],
  ['audio/wave', 'wav'],
  ['audio/mpeg', 'mp3'],
  ['audio/mp3', 'mp3'],
  ['audio/ogg', 'ogg'],
  ['audio/flac', 'flac'],
  ['audio/x-flac', 'flac'],
  ['audio/aac', 'aac'],
  ['audio/mp4', 'm4a'],
  ['audio/x-m4a', 'm4a'],
  ['audio/m4a', 'm4a'],
]);

let cachedFfmpeg;

async function findFfmpeg(configuredPath) {
  if (configuredPath) return configuredPath;
  if (cachedFfmpeg !== undefined) return cachedFfmpeg;
  try {
    const mod = await import('ffmpeg-static');
    cachedFfmpeg = mod.default || 'ffmpeg';
  } catch {
    cachedFfmpeg = 'ffmpeg'; // hope it's on PATH
  }
  return cachedFfmpeg;
}

function runFfmpeg(binary, input) {
  return new Promise((resolve, reject) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-f', 'wav', 'pipe:1'];
    const proc = spawn(binary, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const out = [];
    let err = '';
    const timer = setTimeout(() => proc.kill('SIGKILL'), 20000);
    proc.stdout.on('data', (chunk) => out.push(chunk));
    proc.stderr.on('data', (chunk) => {
      err += chunk;
    });
    proc.on('error', (e) => {
      clearTimeout(timer);
      reject(
        e.code === 'ENOENT'
          ? new HttpError(415, 'This audio format needs ffmpeg to convert it. Install ffmpeg or set FFMPEG_PATH, or record WAV/OGG.')
          : e,
      );
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && out.length) resolve(Buffer.concat(out));
      else reject(new HttpError(400, `Could not read the audio file${err ? `: ${err.trim().slice(0, 200)}` : ''}`));
    });
    proc.stdin.on('error', () => {}); // ffmpeg may close stdin early on bad input
    proc.stdin.end(input);
  });
}

/** Returns { buffer, mimetype, extension } ready to send to Gnani. */
export async function prepareAudio(buffer, mimetype = '', ffmpegPath = '') {
  const base = mimetype.split(';')[0].trim().toLowerCase();
  if (ACCEPTED.has(base)) {
    return { buffer, mimetype: base, extension: ACCEPTED.get(base) };
  }
  const wav = await runFfmpeg(await findFfmpeg(ffmpegPath), buffer);
  return { buffer: wav, mimetype: 'audio/wav', extension: 'wav' };
}
