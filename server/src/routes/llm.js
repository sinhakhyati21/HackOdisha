import { Router } from 'express';

export default function llmRouter(llm) {
  const router = Router();

  // { glosses: ["I","SICK","YESTERDAY"] } -> { sentence: "I have been sick since yesterday." }
  // The client shows this for the user to confirm before it is spoken (plan §2).
  router.post('/gloss-to-text', async (req, res) => {
    res.json(await llm.glossToText(req.body?.glosses));
  });

  // { text, lang, vocab? } -> { glosses: ["PLEASE","WAIT", ...] }
  // vocab (optional): words the avatar can sign, so the LLM prefers them.
  router.post('/text-to-gloss', async (req, res) => {
    const { text, lang = 'en', vocab } = req.body ?? {};
    res.json(await llm.textToGloss(text, lang, vocab));
  });

  return router;
}
