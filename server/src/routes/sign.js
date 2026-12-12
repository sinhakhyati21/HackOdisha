import { Router } from 'express';
import { recognizeSign, warmUp, isConfigured, cleanGloss, describeSigns } from '../featherless/index.js';

const router = Router();

const MAX_DESCRIPTION = 600;
const MAX_GLOSSES = 100;
const MAX_EXAMPLES = 5;

const badRequest = (res, error) => res.status(400).json({ error });

// { description, dictionary: { GLOSS: [description, ...] } } -> { gloss, confidence, alternatives }
// Only the text description is sent to the LLM, never coordinates or video (PLAN.md §2).
router.post('/recognize', async (req, res) => {
  const { description, dictionary } = req.body || {};
  if (typeof description !== 'string' || !description.trim()) return badRequest(res, 'description is required');
  if (description.length > MAX_DESCRIPTION) return badRequest(res, `description is too long (max ${MAX_DESCRIPTION} characters)`);
  if (!dictionary || typeof dictionary !== 'object' || Array.isArray(dictionary)) {
    return badRequest(res, 'dictionary must be an object: { GLOSS: [descriptions] }');
  }

  const entries = Object.entries(dictionary).slice(0, MAX_GLOSSES);
  const clean = {};
  for (const [gloss, examples] of entries) {
    const g = cleanGloss(gloss);
    const list = (Array.isArray(examples) ? examples : [])
      .filter((d) => typeof d === 'string' && d.trim() && d.length <= MAX_DESCRIPTION)
      .slice(-MAX_EXAMPLES);
    if (g && list.length) clean[g] = list;
  }

  res.json(await recognizeSign(description.trim(), clean));
});

// AI-written descriptions, so signs are recognised without recording them first.
// { glosses: ["HELLO", ...] } -> { signs: { HELLO: [description] } }
router.post('/describe', async (req, res) => {
  const { glosses } = req.body || {};
  if (!Array.isArray(glosses) || !glosses.length) return badRequest(res, 'glosses must be a non-empty array');
  const words = [...new Set(glosses.filter((g) => typeof g === 'string').map(cleanGloss).filter(Boolean))].slice(0, 60); // the client sends 24 at a time

  // 8 words per LLM call, 2 calls at a time (shorter replies, fewer timeouts).
  const batches = [];
  for (let i = 0; i < words.length; i += 8) batches.push(words.slice(i, i + 8));
  const signs = {};
  for (let i = 0; i < batches.length; i += 2) {
    const results = await Promise.all(batches.slice(i, i + 2).map((b) => describeSigns(b)));
    for (const r of results) Object.assign(signs, r);
  }
  res.json({ signs });
});

// Called when the camera turns on: wakes the LLM up so the first sign isn't slow. Never fails.
router.post('/warmup', async (req, res) => {
  if (!isConfigured()) return res.json({ ok: false, reason: 'not configured' });
  try {
    await warmUp();
    res.json({ ok: true });
  } catch (e) {
    res.json({ ok: false, reason: e.message });
  }
});

export default router;
