// Health check for the Python recognizer (ml/). Recognition itself goes
// browser -> ml over WebSocket (plan §4), not through Express.
import { fetchWithTimeout } from '../lib/http.js';

export function createMlService(config) {
  return {
    publicWsUrl: config.publicWsUrl,

    async health() {
      try {
        const res = await fetchWithTimeout(`${config.url}/health`, {}, 1500, 'ML service');
        const body = await res.json().catch(() => ({}));
        return { ok: res.ok && body.model_loaded === true, url: config.url, ...body };
      } catch (err) {
        return { ok: false, url: config.url, error: err.message };
      }
    },
  };
}
