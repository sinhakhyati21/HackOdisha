export function notFound(req, res) {
  res.status(404).json({ error: `Not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Expected errors (they carry a status, e.g. 503 "Featherless is not set up") get one line;
  // only unexpected crashes print the full stack.
  if (err.status) console.warn(`${req.method} ${req.originalUrl} -> ${err.status}: ${err.message}`);
  else console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
}
