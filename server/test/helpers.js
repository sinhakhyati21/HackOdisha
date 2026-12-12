// Test helpers: start the app on a random port and fake upstream services.
process.env.NODE_ENV = 'test';

import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const realFetch = globalThis.fetch;

export const UPSTREAM = {
  llm: 'https://llm.test/v1',
  ml: 'http://ml.test:8000',
  stt: 'https://gnani.test/stt/v3',
  tts: 'https://gnani.test/tts',
};

export function testConfig(env = {}) {
  return loadConfig({
    FEATHERLESS_API_KEY: 'fk-test',
    FEATHERLESS_BASE_URL: UPSTREAM.llm,
    GNANI_API_KEY: 'gk-test',
    GNANI_STT_URL: UPSTREAM.stt,
    GNANI_TTS_URL: UPSTREAM.tts,
    ML_URL: UPSTREAM.ml,
    ...env,
  });
}

/**
 * Replace global fetch for upstream hosts only. `routes` maps a URL prefix to
 * (url, init) => Response. Calls are recorded in the returned array.
 */
export function mockUpstream(routes) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const match = Object.keys(routes).find((prefix) => u.startsWith(prefix));
    if (!match) return realFetch(url, init);
    calls.push({ url: u, init });
    return routes[match](u, init);
  };
  return calls;
}

export function restoreFetch() {
  globalThis.fetch = realFetch;
}

export async function startApp(config = testConfig()) {
  const app = createApp(config);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return {
    base,
    request: (path, init) => realFetch(`${base}${path}`, init),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const chatReply = (content) => json({ choices: [{ message: { role: 'assistant', content } }] });
