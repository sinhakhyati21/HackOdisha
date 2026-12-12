import { Router } from 'express';
import itemsRouter from './items.js';
import llmRouter from './llm.js';
import speechRouter from './speech.js';

export default function apiRouter({ llm, gnani, ml }) {
  const router = Router();

  // `status` stays "ok" while Express is up (the client's existing check uses it);
  // `services` tells the UI which features to enable.
  router.get('/health', async (req, res) => {
    res.json({
      status: 'ok',
      time: new Date().toISOString(),
      services: {
        ml: await ml.health(),
        llm: { configured: llm.configured, model: llm.model },
        gnani: { configured: gnani.configured },
      },
    });
  });

  // Where the browser should open the recognizer WebSocket.
  router.get('/config', (req, res) => {
    res.json({ mlWsUrl: ml.publicWsUrl });
  });

  router.use('/llm', llmRouter(llm));
  router.use('/speech', speechRouter(gnani));

  // Example resource from the starter template (used by the current client).
  router.use('/items', itemsRouter);

  return router;
}
