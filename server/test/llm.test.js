import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { UPSTREAM, chatReply, json, mockUpstream, restoreFetch, startApp, testConfig } from './helpers.js';
import { naiveGlosses, parseGlosses } from '../src/services/llm.js';

const post = (app, path, body) =>
  app.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('LLM routes', () => {
  let app;
  before(async () => {
    app = await startApp();
  });
  after(() => app.close());
  afterEach(restoreFetch);

  test('gloss-to-text returns the model sentence and sends the right request', async () => {
    const calls = mockUpstream({ [UPSTREAM.llm]: () => chatReply('"I have been sick since yesterday."') });
    const res = await post(app, '/llm/gloss-to-text', { glosses: ['i', 'SICK', 'YESTERDAY'] });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { sentence: 'I have been sick since yesterday.' });

    const [call] = calls;
    assert.equal(call.url, `${UPSTREAM.llm}/chat/completions`);
    assert.equal(call.init.headers.Authorization, 'Bearer fk-test');
    const body = JSON.parse(call.init.body);
    assert.equal(body.temperature, 0);
    assert.equal(body.messages.at(-1).content, 'I SICK YESTERDAY');
  });

  test('gloss-to-text validates input', async () => {
    for (const bad of [{}, { glosses: [] }, { glosses: ['ok', 5] }, { glosses: Array(21).fill('A') }]) {
      const res = await post(app, '/llm/gloss-to-text', bad);
      assert.equal(res.status, 400, JSON.stringify(bad));
    }
  });

  test('gloss-to-text falls back to the plain words when the LLM fails', async () => {
    mockUpstream({ [UPSTREAM.llm]: () => json({ error: { message: 'rate limited' } }, 429) });
    const res = await post(app, '/llm/gloss-to-text', { glosses: ['HELLO', 'I', 'SICK'] });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.sentence, 'Hello I sick.');
    assert.equal(body.fallback, true);
    assert.match(body.error, /429/);
  });

  test('text-to-gloss parses JSON from the model and passes the avatar vocab', async () => {
    const calls = mockUpstream({
      [UPSTREAM.llm]: () => chatReply('Sure! {"glosses": ["please", "WAIT", "ten", "minute."]}'),
    });
    const res = await post(app, '/llm/text-to-gloss', {
      text: 'Please wait for ten minutes',
      lang: 'en',
      vocab: ['please', 'wait', 'ten'],
    });
    assert.deepEqual(await res.json(), { glosses: ['PLEASE', 'WAIT', 'TEN', 'MINUTE'] });
    assert.match(JSON.parse(calls[0].init.body).messages[0].content, /PLEASE, WAIT, TEN/);
  });

  test('text-to-gloss falls back to simple word dropping without an API key', async () => {
    const noKey = await startApp(testConfig({ FEATHERLESS_API_KEY: '' }));
    try {
      const res = await post(noKey, '/llm/text-to-gloss', { text: 'The doctor will see you today.' });
      const body = await res.json();
      assert.deepEqual(body.glosses, ['DOCTOR', 'SEE', 'YOU', 'TODAY']);
      assert.equal(body.fallback, true);
      assert.match(body.error, /FEATHERLESS_API_KEY/);
    } finally {
      await noKey.close();
    }
  });

  test('text-to-gloss validates input', async () => {
    assert.equal((await post(app, '/llm/text-to-gloss', { text: '' })).status, 400);
    assert.equal((await post(app, '/llm/text-to-gloss', { text: 'x'.repeat(501) })).status, 400);
    assert.equal((await post(app, '/llm/text-to-gloss', { text: 'hi', vocab: 'HELLO' })).status, 400);
  });
});

test('parseGlosses handles plain text and junk', () => {
  assert.deepEqual(parseGlosses('PLEASE, WAIT'), ['PLEASE', 'WAIT']);
  assert.deepEqual(parseGlosses('{"glosses": []}'), []);
  assert.deepEqual(parseGlosses('{"glosses": ["a", 3, "?"]}'), ['A', '3']);
  assert.deepEqual(naiveGlosses('Is the bank open?'), ['BANK', 'OPEN']);
});
