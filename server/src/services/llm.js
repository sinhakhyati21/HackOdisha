// Featherless AI (OpenAI-compatible chat completions) for the two LLM tasks in plan §2–§3.
import { HttpError, fetchWithTimeout, upstreamErrorText } from '../lib/http.js';

const GLOSS_TO_TEXT_PROMPT = `You turn Indian Sign Language (ISL) glosses into one short, natural English sentence.
The glosses were recognised one sign at a time, in ISL word order.

Rules:
- Use ONLY the meaning of the given glosses. Never add facts that are not there: no new symptoms, times, numbers, names, places or feelings.
- Add only small grammar words (I, am, have, the, a, is, since, to) needed to make it read naturally.
- "I" or "ME" means the signer is speaking about themselves.
- If the glosses don't form a clear sentence, keep it close to the words.
- Reply with the sentence only. No quotes, no explanation.

Examples:
HELLO I SICK -> Hello, I am sick.
I SICK YESTERDAY -> I have been sick since yesterday.
DOCTOR WHERE -> Where is the doctor?
THANK YOU -> Thank you.`;

const TEXT_TO_GLOSS_PROMPT = `You convert English or Hindi text into Indian Sign Language (ISL) glosses for a signing avatar.

ISL grammar rules:
- Time words first (YESTERDAY, TODAY, TOMORROW), then subject, object, and the verb at the end.
- Question words (WHAT, WHERE, WHEN, WHO, HOW) go at the end.
- Drop articles and helper words: a, an, the, is, am, are, was, were, be, will, do, does, did, to, of.
- Use base forms: "minutes" -> MINUTE, "coming" -> COME. Keep numbers as words (TEN).
- One English word per gloss, UPPERCASE.
{{VOCAB}}
Reply with JSON only, exactly like: {"glosses": ["PLEASE", "WAIT", "HERE", "TEN", "MINUTE"]}

Examples:
"Please wait here for ten minutes" -> {"glosses": ["PLEASE", "WAIT", "HERE", "TEN", "MINUTE"]}
"When did it start?" -> {"glosses": ["START", "WHEN"]}
"The doctor will see you today" -> {"glosses": ["TODAY", "DOCTOR", "YOU", "SEE"]}`;

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'will', 'shall',
  'do', 'does', 'did', 'to', 'of', 'for', 'it', 'its',
]);

const MAX_GLOSSES_IN = 20;
const MAX_GLOSSES_OUT = 30;
const MAX_TEXT = 500;

export function createLlmService(config) {
  async function chat(messages, { maxTokens = 120 } = {}) {
    if (!config.apiKey) {
      throw new HttpError(503, 'LLM is not configured: set FEATHERLESS_API_KEY in server/.env');
    }
    const res = await fetchWithTimeout(
      `${config.baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: 0,
          max_tokens: maxTokens,
        }),
      },
      config.timeoutMs,
      'Featherless LLM',
    );
    if (!res.ok) {
      throw new HttpError(502, `LLM request failed (${res.status}): ${await upstreamErrorText(res)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new HttpError(502, 'LLM returned an empty response');
    }
    return content.trim();
  }

  return {
    configured: Boolean(config.apiKey),
    model: config.model,

    /** ["I","SICK","YESTERDAY"] -> { sentence } (plan: /api/llm/gloss-to-text) */
    async glossToText(rawGlosses) {
      const glosses = validateGlosses(rawGlosses);
      try {
        const content = await chat(
          [
            { role: 'system', content: GLOSS_TO_TEXT_PROMPT },
            { role: 'user', content: glosses.join(' ') },
          ],
          { maxTokens: 60 },
        );
        return { sentence: cleanSentence(content) || naiveSentence(glosses) };
      } catch (err) {
        // The user confirms every sentence before it is spoken (plan §2), so a
        // plain join of the words is a safe fallback when the LLM is down.
        return { sentence: naiveSentence(glosses), fallback: true, error: err.message };
      }
    },

    /** "Please wait here" -> { glosses } (plan: /api/llm/text-to-gloss) */
    async textToGloss(rawText, lang = 'en', vocab) {
      const text = validateText(rawText);
      const vocabList = validateVocab(vocab);
      const vocabRule = vocabList.length
        ? `- The avatar can only sign these words: ${vocabList.join(', ')}. Prefer them, using a synonym from the list when one fits. Words not in the list will be fingerspelled, so keep them few and short.`
        : '';
      try {
        const content = await chat(
          [
            { role: 'system', content: TEXT_TO_GLOSS_PROMPT.replace('{{VOCAB}}', vocabRule) },
            { role: 'user', content: `Language: ${lang}\nText: ${text}` },
          ],
          { maxTokens: 150 },
        );
        const glosses = parseGlosses(content);
        if (!glosses.length) throw new HttpError(502, 'LLM returned no glosses');
        return { glosses };
      } catch (err) {
        return { glosses: naiveGlosses(text), fallback: true, error: err.message };
      }
    },
  };
}

function validateGlosses(glosses) {
  if (!Array.isArray(glosses) || glosses.length === 0) {
    throw new HttpError(400, 'glosses must be a non-empty array of strings');
  }
  if (glosses.length > MAX_GLOSSES_IN) {
    throw new HttpError(400, `at most ${MAX_GLOSSES_IN} glosses per sentence`);
  }
  return glosses.map((g) => {
    if (typeof g !== 'string' || !g.trim() || g.length > 40) {
      throw new HttpError(400, 'each gloss must be a non-empty string of at most 40 characters');
    }
    return g.trim().toUpperCase();
  });
}

function validateText(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new HttpError(400, 'text must be a non-empty string');
  }
  if (text.length > MAX_TEXT) throw new HttpError(400, `text must be at most ${MAX_TEXT} characters`);
  return text.trim();
}

function validateVocab(vocab) {
  if (vocab === undefined || vocab === null) return [];
  if (!Array.isArray(vocab) || vocab.length > 2000 || vocab.some((w) => typeof w !== 'string')) {
    throw new HttpError(400, 'vocab must be an array of strings (at most 2000)');
  }
  return vocab.map((w) => w.trim().toUpperCase()).filter(Boolean);
}

function cleanSentence(content) {
  const line = content.split('\n').find((l) => l.trim()) || '';
  return line
    .replace(/^(sentence|output|answer)\s*:\s*/i, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim()
    .slice(0, 300);
}

function normaliseGloss(word) {
  return String(word)
    .toUpperCase()
    .replace(/[^\p{L}\p{N}' -]/gu, '')
    .trim();
}

export function parseGlosses(content) {
  const match = content.match(/\{[\s\S]*\}/);
  let list = null;
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed.glosses)) list = parsed.glosses;
    } catch {
      // fall through to plain-text parsing
    }
  }
  if (list === null) {
    list = content.replace(/[[\]{}"]/g, ' ').split(/[\s,]+/);
  }
  return list.map(normaliseGloss).filter(Boolean).slice(0, MAX_GLOSSES_OUT);
}

export function naiveSentence(glosses) {
  const text = glosses.map((g) => (g === 'I' ? 'I' : g.toLowerCase())).join(' ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

export function naiveGlosses(text) {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}']/gu, ''))
    .filter((w) => w && !STOPWORDS.has(w))
    .map(normaliseGloss)
    .filter(Boolean)
    .slice(0, MAX_GLOSSES_OUT);
}
