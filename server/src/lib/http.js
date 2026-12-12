// Small helpers for calling other services.

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** fetch() with a timeout. Network errors and timeouts become HttpError(502/504). */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 15000, serviceName = 'upstream') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new HttpError(504, `${serviceName} did not respond within ${timeoutMs} ms`);
    }
    throw new HttpError(502, `${serviceName} is unreachable: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

/** Read an error body from an upstream response without throwing. */
export async function upstreamErrorText(res) {
  const text = await res.text().catch(() => '');
  let message = text;
  try {
    const json = JSON.parse(text);
    message = json.error?.message || json.message || json.detail || json.error || text;
  } catch {
    // not JSON; keep the raw text
  }
  message = typeof message === 'string' ? message : JSON.stringify(message);
  return message.slice(0, 300);
}
