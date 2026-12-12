import { Router } from 'express';
import multer from 'multer';
import { HttpError } from '../lib/http.js';

// Gnani REST STT accepts clips up to 30 s; 10 MB is plenty for that.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

export default function speechRouter(gnani) {
  const router = Router();

  // multipart/form-data: one audio file (field name "audio"), lang=hi-IN|en-IN|auto
  // -> { text, language }
  router.post('/stt', upload.any(), async (req, res) => {
    const file = req.files?.[0];
    if (!file?.buffer?.length) {
      throw new HttpError(400, 'Send the recording as multipart/form-data with an audio file field named "audio"');
    }
    res.json(await gnani.stt(file.buffer, file.mimetype, req.body?.lang));
  });

  // { text, lang } -> audio/wav
  router.post('/tts', async (req, res) => {
    const { text, lang } = req.body ?? {};
    const { audio, contentType } = await gnani.tts(text, lang);
    res.set('Content-Type', contentType);
    res.set('Cache-Control', 'no-store');
    res.send(audio);
  });

  return router;
}
