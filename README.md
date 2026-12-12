# HackOdisha

React (Vite) frontend + Node.js (Express) backend.

## Structure

```
.
├── client/              # React app (Vite)
│   ├── src/
│   │   ├── App.jsx      # Example UI (health check + items CRUD)
│   │   ├── api.js       # fetch wrapper for the backend
│   │   ├── main.jsx
│   │   └── index.css
│   └── vite.config.js   # proxies /api -> http://localhost:5000
├── server/              # Express API
│   └── src/
│       ├── index.js     # starts the server
│       ├── app.js       # middleware + routes
│       ├── routes/      # /api/health, /api/items
│       └── middleware/  # 404 + error handler
└── package.json         # root scripts to run both
```

## Getting started

```bash
npm install          # installs root tool (concurrently)
npm run install:all  # installs server + client deps
npm run dev          # runs API on :5000 and React on :5173
```

Open http://localhost:5173.

Optional: copy `server/.env.example` to `server/.env` to change the port / allowed origin.

## API

| Method | Path             | Description        |
| ------ | ---------------- | ------------------ |
| GET    | /api/health      | Health check       |
| GET    | /api/items       | List items         |
| POST   | /api/items       | Create `{ name }`  |
| DELETE | /api/items/:id   | Delete an item     |

Items are kept in memory, so swap in a real database (MongoDB, Postgres, …) when you need persistence.
