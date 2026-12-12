import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function App() {
  const [status, setStatus] = useState('checking…');
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.health().then((h) => setStatus(h.status)).catch(() => setStatus('offline'));
    api.getItems().then(setItems).catch((e) => setError(e.message));
  }, []);

  async function handleAdd(e) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const item = await api.addItem(name);
      setItems((prev) => [...prev, item]);
      setName('');
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteItem(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <main className="container">
      <h1>HackOdisha</h1>
      <p>
        API status: <strong className={status === 'ok' ? 'ok' : 'bad'}>{status}</strong>
      </p>

      <form onSubmit={handleAdd}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New item" />
        <button type="submit">Add</button>
      </form>

      {error && <p className="bad">{error}</p>}

      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.name}
            <button onClick={() => handleDelete(item.id)}>×</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
