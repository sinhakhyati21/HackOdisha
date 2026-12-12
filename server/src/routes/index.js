import { Router } from 'express';
import itemsRouter from './items.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.use('/items', itemsRouter);

export default router;
