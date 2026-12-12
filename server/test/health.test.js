import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { UPSTREAM, json, mockUpstream, restoreFetch, startApp, testConfig } from './helpers.js';

afterEach(restoreFetch);

test('health reports each service', async () => {
  mockUpstream({ [UPSTREAM.ml]: () => json({ status: 'ok', model_loaded: true, vocab_size: 263 }) });
  const app = await startApp();
  try {
    const body = await (await app.request('/health')).json();
    assert.equal(body.status, 'ok');
    assert.equal(body.services.ml.ok, true);
    assert.equal(body.services.ml.vocab_size, 263);
    assert.equal(body.services.llm.configured, true);
    assert.equal(body.services.gnani.configured, true);
  } finally {
    await app.close();
  }
});

test('health stays ok when the ML service is down', async () => {
  const app = await startApp(testConfig({ ML_URL: 'http://127.0.0.1:9' }));
  try {
    const body = await (await app.request('/health')).json();
    assert.equal(body.status, 'ok');
    assert.equal(body.services.ml.ok, false);
    assert.ok(body.services.ml.error);
  } finally {
    await app.close();
  }
});

test('config exposes the recognizer WebSocket URL', async () => {
  const app = await startApp(testConfig({ ML_PUBLIC_WS_URL: 'wss://ml.example.com/ws/recognize' }));
  try {
    assert.deepEqual(await (await app.request('/config')).json(), { mlWsUrl: 'wss://ml.example.com/ws/recognize' });
  } finally {
    await app.close();
  }
});

test('existing items route still works', async () => {
  const app = await startApp();
  try {
    const res = await app.request('/items');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(await res.json()));
  } finally {
    await app.close();
  }
});

test('bad JSON gives a clear 400', async () => {
  const app = await startApp();
  try {
    const res = await app.request('/llm/gloss-to-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /not valid JSON/);
  } finally {
    await app.close();
  }
});
