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

app.use(notFound);
app.use(errorHandler);

export default app;
