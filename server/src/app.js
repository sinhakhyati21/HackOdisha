import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';

import apiRouter from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '256kb' })); // sign dictionary can be a few dozen KB
app.use(morgan('dev'));

app.use('/api', apiRouter);

// Production (one server for everything): serve the built client (npm run build → client/dist).
// The app uses hash routes (#/talk), so only index.html and its files are needed.
const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
if (existsSync(dist)) app.use(express.static(dist, { maxAge: '1h', index: 'index.html' }));

app.use(notFound);
app.use(errorHandler);

export default app;
