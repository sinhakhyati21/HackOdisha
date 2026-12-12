import { Router } from 'express';
import { isConfigured, config, textToGloss, glossToText, analyzeText } from '../featherless/index.js';

const router = Router();

const badRequest = (res, error) => res.status(400).json({ error });

// Is the LLM ready? The client uses this to show a hint when it is not.
router.get('/status', (req, res) => {
  res.json({ provider: 'featherless', configured: isConfigured(), model: config().model });
});

// { text, known?: string[] } -> { glosses: string[] }
router.post('/text-to-gloss', async (req, res) => {
  const { text, known } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return badRequest(res, 'text is required');
  if (text.length > 500) return badRequest(res, 'text is too long (max 500 characters)');
  const list = Array.isArray(known) ? known.filter((k) => typeof k === 'string').slice(0, 300) : [];
  res.json(await textToGloss(text.trim(), list));
});

// AI analyze: { text, known?: string[] } -> { glosses, note, signs: { GLOSS: recipe } }
// Recipes describe new signs for words without an animation (see featherless/analyze.js).
router.post('/analyze', async (req, res) => {
  const { text, known } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return badRequest(res, 'text is required');
  if (text.length > 500) return badRequest(res, 'text is too long (max 500 characters)');
  const list = Array.isArray(known) ? known.filter((k) => typeof k === 'string').slice(0, 300) : [];
  res.json(await analyzeText(text.trim(), list));
});

// { glosses: string[] } -> { sentence, alternatives }
router.post('/gloss-to-text', async (req, res) => {
  const { glosses, options } = req.body || {};
  if (!Array.isArray(glosses) || !glosses.length) return badRequest(res, 'glosses must be a non-empty array');
  res.json(await glossToText(glosses.slice(0, 30), Array.isArray(options) ? options.slice(0, 30) : []));
});

export default router;
