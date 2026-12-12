import express, { Router } from 'express';
import { isConfigured, speechToText, textToSpeech } from '../gnani/index.js';

const router = Router();

// Is Gnani set up? The client uses the browser's own voice when it is not.
router.get('/status', (req, res) => {
  res.json({ provider: 'gnani', configured: isConfigured() });
});

// Body: the recording itself (Content-Type audio/wav from the client), ?lang=auto|hi-IN|en-IN,hi-IN
// -> { text, language }
router.post('/stt', express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '10mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) {
    return res.status(400).json({ error: 'Send the recording as the request body with Content-Type audio/wav' });
  }
  res.json(await speechToText(req.body, req.get('content-type'), req.query.lang));
});

// { text, lang? } -> audio/wav
router.post('/tts', async (req, res) => {
  const { text, lang } = req.body || {};
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'text is required' });
  const { audio, contentType } = await textToSpeech(text, lang);
  res.set('Content-Type', contentType);
  res.set('Cache-Control', 'no-store');
  res.send(audio);
});

export default router;
