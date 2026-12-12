import { Router } from 'express';

// Example resource with an in-memory store. Swap for a real database later.
const router = Router();
let items = [{ id: 1, name: 'First item' }];
let nextId = 2;

router.get('/', (req, res) => {
  res.json(items);
});

router.post('/', (req, res) => {
  const { name } = req.body ?? {};
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ error: 'name is required' });
  }
  const item = { id: nextId++, name: name.trim() };
  items.push(item);
  res.status(201).json(item);
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const before = items.length;
  items = items.filter((i) => i.id !== id);
  if (items.length === before) return res.status(404).json({ error: 'Not found' });
  res.status(204).end();
});

export default router;
