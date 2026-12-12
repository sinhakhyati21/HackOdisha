// Thin fetch wrapper. In dev, Vite proxies /api to the Node server.
const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  health: () => request('/health'),
  getItems: () => request('/items'),
  addItem: (name) => request('/items', { method: 'POST', body: JSON.stringify({ name }) }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),
};
