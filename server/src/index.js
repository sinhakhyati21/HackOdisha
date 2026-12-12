import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const app = createApp(config);

app.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
  if (!config.llm.apiKey) console.warn('FEATHERLESS_API_KEY not set: LLM routes will use the simple fallback');
  if (!config.gnani.apiKey) console.warn('GNANI_API_KEY not set: /api/speech routes will return 503');
});
