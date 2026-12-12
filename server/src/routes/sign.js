import { Router } from 'express';
import { recognizeSign, cleanGloss } from '../featherless/index.js';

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

export default router;
