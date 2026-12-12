import multer from 'multer';

export function notFound(req, res) {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Internal server error';

  if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Audio file is too large (max 10 MB)' : message;
  } else if (err.type === 'entity.too.large') {
    message = 'Request body is too large';
  } else if (err.type === 'entity.parse.failed') {
    message = 'Request body is not valid JSON';
  }

  if (!err.status && status >= 500) console.error(err); // unexpected: full stack
  else if (status >= 500 && process.env.NODE_ENV !== 'test') console.warn(`${req.method} ${req.originalUrl}: ${message}`);
  res.status(status).json({ error: status >= 500 && !err.status ? 'Internal server error' : message });
}
