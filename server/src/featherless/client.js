// Minimal Featherless AI client. Featherless exposes an OpenAI-compatible API, called with fetch.
// Keys come from server/.env only. Docs: https://featherless.ai/docs

const API_URL = 'https://api.featherless.ai/v1/chat/completions';
const DEFAULT_MODEL = 'Qwen/Qwen2.5-7B-Instruct'; // not gated on Featherless
const TIMEOUT_MS = 20000;

export const config = () => ({
  key: process.env.FEATHERLESS_API_KEY,
  model: process.env.LLM_MODEL || DEFAULT_MODEL,
});

export const isConfigured = () => Boolean(config().key);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Ask the LLM for a JSON reply.
 * @param {object} opts
 * @param {string} opts.system  system prompt (describe the JSON shape here)
 * @param {string} opts.prompt  user message
 * @param {number} [opts.maxTokens] reply length cap
 * @param {number} [opts.retries429] retries after a 429 "at capacity" reply (default 2)
 * @param {number} [opts.timeoutMs] per-call timeout (default 20 s)
 * @returns {Promise<object>} parsed JSON
 */
export async function generateJson(opts) {
  // Featherless answers 429 "at capacity" now and then: wait and retry (up to twice by default).
  // A reply that is not valid JSON is retried once.
  const retries429 = opts.retries429 ?? 2;
  for (let attempt = 0; ; attempt++) {
    try {
      return await callOnce(opts);
    } catch (e) {
      const retry = (e.status === 429 && attempt < retries429) || (e.badJson && attempt < 1);
      if (!retry) throw e;
      if (e.status === 429) await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

async function callOnce({ system, prompt, maxTokens = 300, timeoutMs = TIMEOUT_MS }) {
  const { key, model } = config();
  if (!key) throw httpError(503, 'Featherless is not set up: add FEATHERLESS_API_KEY to server/.env');

  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw httpError(504, e.name === 'TimeoutError' ? 'Featherless took too long to reply' : `Could not reach Featherless: ${e.message}`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || res.statusText;
    throw httpError(res.status === 429 ? 429 : 502, `Featherless error (${res.status}): ${msg}`);
  }

  return parseJson(data?.choices?.[0]?.message?.content || '');
}

// Defensive parse: strips code fences, falls back to the first {...} block, then repairs
// unbalanced braces (the 7B model sometimes closes an object too early or too late).
export function parseJson(text) {
  const clean = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  const block = clean.match(/\{[\s\S]*\}/)?.[0];
  for (const candidate of [clean, block, block && repairBraces(block)]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      /* try the next one */
    }
  }
  const err = httpError(502, 'The LLM did not return valid JSON');
  err.badJson = true;
  console.warn('LLM reply was not JSON:', text.slice(0, 300));
  throw err;
}

// Drops a "}" or "]" that closes nothing (outside strings) and adds the ones still missing at the end.
// {"signs": {"A": {...}}, "B": {...}}}  ->  {"signs": {"A": {...}}, "B": {...}}
export function repairBraces(text) {
  const stack = [];
  let out = '';
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']');
    else if (ch === '}' || ch === ']') {
      if (stack.at(-1) !== ch) continue; // closes nothing: drop it
      stack.pop();
    }
    out += ch;
  }
  return out.replace(/,\s*$/, '') + stack.reverse().join('');
}
