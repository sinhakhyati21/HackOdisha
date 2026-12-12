import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

import { loadConfig } from './config.js';
import apiRouter from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';
import { createLlmService } from './services/llm.js';
import { createGnaniService } from './services/gnani.js';
import { createMlService } from './services/ml.js';

export function createApp(config = loadConfig(), overrides = {}) {
  const services = {
    llm: overrides.llm || createLlmService(config.llm),
    gnani: overrides.gnani || createGnaniService(config.gnani, { ffmpegPath: config.ffmpegPath }),
    ml: overrides.ml || createMlService(config.ml),
  };

  const app = express();
  app.disable('x-powered-by');

  app.use(cors({ origin: config.clientOrigins }));
  app.use(express.json({ limit: '1mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.use('/api', apiRouter(services));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export default createApp;
