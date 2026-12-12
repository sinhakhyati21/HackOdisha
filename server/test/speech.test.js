import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { UPSTREAM, json, mockUpstream, restoreFetch, startApp, testConfig } from './helpers.js';
import { normaliseLang } from '../src/services/gnani.js';

function wavBytes() {
  // 0.1 s of silence, 16 kHz mono 16-bit
  const samples = 1600;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16000, 24);
  buf.writeUInt32LE(32000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples * 2, 40);
  return buf;
}

function audioForm(bytes, type, lang) {
  const form = new FormData();
  form.append('audio', new Blob([bytes], { type }), 'clip');
  if (lang) form.append('lang', lang);
  return form;
}

describe('speech routes', () => {
  let app;
  before(async () => {
    app = await startApp();
  });
  after(() => app.close());
  afterEach(restoreFetch);

  test('stt forwards wav to Gnani with the right fields', async () => {
    let sent;
    const calls = mockUpstream({
      [UPSTREAM.stt]: async (url, init) => {
        sent = init.body; // FormData
        return json({ success: true, transcript: ' कब से है? ', detected_language_code: 'hi-IN' });
      },
    });
    const res = await app.request('/speech/stt', { method: 'POST', body: audioForm(wavBytes(), 'audio/wav', 'hi') });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { text: 'कब से है?', language: 'hi-IN' });
    assert.equal(calls[0].init.headers['X-API-Key-ID'], 'gk-test');
    assert.equal(sent.get('language_code'), 'hi-IN');
    assert.equal(sent.get('model'), 'prisma-v3.0');
    assert.equal(sent.get('audio_file').type, 'audio/wav');
  });

  test('stt converts browser webm to wav with ffmpeg', async (t) => {
    const ffmpeg = (await import('ffmpeg-static').catch(() => ({}))).default;
    if (!ffmpeg) return t.skip('ffmpeg-static not installed');
    const webm = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.3',
      '-c:a', 'libopus', '-f', 'webm', 'pipe:1'], { maxBuffer: 10 * 1024 * 1024 });
    if (webm.status !== 0) return t.skip('this ffmpeg build cannot encode opus');

    let audioFile;
    mockUpstream({
      [UPSTREAM.stt]: async (url, init) => {
        audioFile = init.body.get('audio_file');
        return json({ success: true, transcript: 'hello' });
      },
    });
    const res = await app.request('/speech/stt', {
      method: 'POST',
      body: audioForm(webm.stdout, 'audio/webm;codecs=opus', 'en'),
    });
    assert.equal(res.status, 200);
    assert.equal(audioFile.type, 'audio/wav');
    const head = Buffer.from(await audioFile.arrayBuffer()).subarray(0, 4).toString();
    assert.equal(head, 'RIFF');
  });

  test('stt errors', async () => {
    const noFile = await app.request('/speech/stt', { method: 'POST', body: new FormData() });
    assert.equal(noFile.status, 400);

    const odia = await app.request('/speech/stt', { method: 'POST', body: audioForm(wavBytes(), 'audio/wav', 'or') });
    assert.equal(odia.status, 422);
    assert.match((await odia.json()).error, /Odia/);

    mockUpstream({ [UPSTREAM.stt]: () => json({ detail: 'Audio longer than 30 seconds' }, 400) });
    const upstream = await app.request('/speech/stt', { method: 'POST', body: audioForm(wavBytes(), 'audio/wav') });
    assert.equal(upstream.status, 502);
    assert.match((await upstream.json()).error, /30 seconds/);
  });

  test('tts returns wav audio from Gnani', async () => {
    const calls = mockUpstream({
      [UPSTREAM.tts]: () => new Response(wavBytes(), { headers: { 'Content-Type': 'audio/wav' } }),
    });
    const res = await app.request('/speech/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello, I am sick.', lang: 'en' }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'audio/wav');
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0, 4).toString(), 'RIFF');
    const body = JSON.parse(calls[0].init.body);
    assert.equal(body.language, 'en-IN');
    assert.equal(body.voice, 'Kaveri');
    assert.equal(body.audio_config.container, 'wav');
  });

  test('speech routes return 503 without a Gnani key', async () => {
    const noKey = await startApp(testConfig({ GNANI_API_KEY: '' }));
    try {
      const res = await noKey.request('/speech/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'hi', lang: 'hi' }),
      });
      assert.equal(res.status, 503);
    } finally {
      await noKey.close();
    }
  });
});

test('normaliseLang', () => {
  assert.equal(normaliseLang('hi'), 'hi-IN');
  assert.equal(normaliseLang('EN-in'), 'en-IN');
  assert.equal(normaliseLang('auto', { allowAuto: true }), 'indic-auto');
  assert.equal(normaliseLang('hinglish', { tts: true }), 'hi-en');
  assert.throws(() => normaliseLang('fr'), /Unsupported/);
  assert.throws(() => normaliseLang('or-IN'), /Odia/);
});
