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

Voice: with `GNANI_API_KEY` in `server/.env`, spoken sentences use Gnani's Indian English voice and the hearing person can speak English or Hindi (Gnani detects which). Without it, or if a Gnani call fails, the browser's own speech is used (Chrome or Edge for listening).

## API

| Method | Path             | Description        |
| ------ | ---------------- | ------------------ |
| GET    | /api/health      | Health check       |
| GET    | /api/items       | List items         |
| POST   | /api/items       | Create `{ name }`  |
| DELETE | /api/items/:id   | Delete an item     |

Items are kept in memory, so swap in a real database (MongoDB, Postgres, …) when you need persistence.

## Sign recognition (MediaPipe)

The Live conversation screen tracks hands and body with MediaPipe in the browser, cuts the video
into single signs, describes each sign in words and asks the LLM which dictionary word it is
(PLAN.md §2). Use Chrome or Edge on `localhost` or HTTPS.

0. **No setup needed.** Recognition uses a built-in knowledge base of ~770 ISL signs, and the first time the camera is used the AI describes ~140 more common words in the background (about a minute). To skip that on every new browser, run `npm run build:ai-kb` once and commit `client/src/data/isl-kb-ai.json`.
1. **Optional: record signs for accuracy.** Open `#/talk?record=1` (the "Record signs" button is always there in
   dev), turn on the camera, type a sign word (same name as the avatar animation, e.g. `HELLO`),
   do the sign, pause, check the description and press **Save**. Record each sign 2–3 times, by
   different people. Recordings are kept in this browser.
2. **Share it.** Press **Copy signs.json** and paste into `client/src/data/signs.json`, then commit.
3. **Use it.** Leave recording mode and sign: word → pause → word. Recognised words appear as chips.
   Without `FEATHERLESS_API_KEY` (or if the LLM fails) the app matches descriptions in the browser.
4. **Offline venue?** `npm run models --prefix client` saves the two MediaPipe models into
   `client/public/models/mediapipe/`; the app uses them instead of Google's servers.

Logic tests (segmenter, feature extractor, matcher): `npm test --prefix client`.

## Credits

- ISL sign knowledge base (`client/src/data/isl-kb-notation.json`) is converted from the HamNoSys/SiGML sign files of [text_to_isl](https://github.com/shoebham/text_to_isl), licensed **GPL-2.0**. Shipping this file means the project must stay GPL-compatible. The signs have not been checked by an ISL signer, and the conversion to our phrases is approximate. Rebuild it with `npm run build:kb -- <path to text_to_isl/static/SignFiles>`.
- Hand and body tracking: [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (`@mediapipe/tasks-vision`, Apache 2.0) with Google's Hand Landmarker and Pose Landmarker (lite) models.

- 3D avatar model (`client/public/models/ybot.glb`) and sign animations (`client/src/avatar/signs.js`) are taken from [Sign-Kit: An Avatar-based ISL Toolkit](https://github.com/spectre900/Sign-Kit-An-Avatar-based-ISL-Toolkit). That repository does not state a license; get the authors' permission before any public or commercial use. The character itself is a Mixamo (Adobe) model.
