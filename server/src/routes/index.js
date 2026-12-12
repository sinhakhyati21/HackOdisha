import { Router } from 'express';
import itemsRouter from './items.js';
import llmRouter from './llm.js';
import signRouter from './sign.js';
import speechRouter from './speech.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.use('/items', itemsRouter);
router.use('/llm', llmRouter);
router.use('/sign', signRouter);
router.use('/speech', speechRouter);

export default router;
