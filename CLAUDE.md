# CLAUDE.md

Guidance for Claude Code when working in this repo.

## Project

**Sanket**: a live, two-way Indian Sign Language (ISL) ↔ speech translator for the deaf community, built for HackOdisha in a 10–15 hour window. The full plan, priorities, schedule and current status are in [PLAN.md](PLAN.md); read it before starting a feature.

- **Sign → text/voice:** webcam → MediaPipe hand + body points (browser) → segment signs by motion → feature extractor writes a short text description of each sign → LLM matches it against `signs.json` → sign words (glosses) → LLM → sentence → text to speech.
- **Voice → sign:** speech to text → LLM (English → ISL word order) → 3D avatar (Three.js, reused from Sign-Kit) plays each sign; fingerspell unknown words.

## Priorities (hackathon rules)

- **Simple and working beats complete.** Build the Must-have features in PLAN.md §5 before anything else.
- No database, no auth, no TypeScript migration, no heavy UI libraries, no Python service. Use `localStorage` for persistence.
- Don't train or host models. Recognition = MediaPipe + text description + LLM. The fallback is nearest-match against the same recorded samples, in the browser.
- Never add a feature listed under "Cut" in PLAN.md unless asked (e.g. the QR message card was dropped on purpose).
- Prefer small, self-contained files and plain React state (no Redux).

## Layout

```
client/   React 19 + Vite 7 (port 5173). /api proxied to :5000 in dev. Hash routing (#/talk)
  src/App.jsx            shell + nav + routes
  src/api.js             all backend calls (falls back to simple rules if a route is missing)
  src/lib/router.js      tiny hash router
  src/lib/speech.js      speak() / listen(): Gnani via /api/speech when the server has GNANI_API_KEY, else (or on failure) the browser's Web Speech API; records 16 kHz WAV in the browser for Gnani
  src/components/        Camera.jsx, Avatar.jsx (3D avatar React wrapper; onSign reports the sign being played), Logo.jsx (rolling hand-sign logo),
                         LoadingScreen.jsx (rolling-sign loading card on load / page switch), Tour.jsx (guided spotlight tour), HandSigns.jsx (logo icons)
  src/avatar/SignPlayer.js  Three.js scene, loads /models/ybot.glb, plays sign keyframes
  src/avatar/signs.js    sign animations ported from Sign-Kit (4 words + A–Z + rest pose)
  src/avatar/moreSigns.js  20 more word signs built from hand shapes + positions, and gloss aliases (I→ME)
public/models/ybot.glb   3D character (from Sign-Kit, Mixamo rig)
  src/pages/             Home, Talk (camera + avatar signing the hearing person's reply + editable sentence), Sign, Phrases, How (how it works + live status)
  src/data/phrases.js    emergency + place phrases
  src/lib/tracker.js     MediaPipe HandLandmarker + PoseLandmarker lite (lazy-loaded), point overlay
  src/lib/landmarks.js   MediaPipe point numbers + right/left hand assignment (pose wrists)
  src/lib/segmenter.js   sign start/end detection (speeds in shoulder widths per second)
  src/lib/features.js    points → text description
  src/lib/matcher.js     in-browser backup recogniser (phrase overlap with signs.json)
  src/lib/dictionary.js  signs.json + recordings saved in localStorage
  src/lib/useSignReader.js  hook: camera → tracker → segmenter → description → /api/sign/recognize → onSign
  src/components/RecordPanel.jsx  recording mode (#/talk?record=1, always shown in dev)
  src/data/signs.json    team recordings (gloss → example descriptions), filled from recording mode
  src/data/isl-kb-notation.json  RAG knowledge base: ~770 ISL signs converted from HamNoSys (text_to_isl, GPL-2.0) by server/scripts/build-isl-kb.mjs
  src/data/isl-kb-ai.json  common words described by the LLM (npm run build:ai-kb); vocabulary.json lists them
  test/                  node:test logic tests with synthetic frames (npm test in client/)
server/   Express 5, ES modules (port 5000)
  src/app.js             middleware + routes
  src/routes/            one file per area (sign.js, llm.js, speech.js); mount in routes/index.js
  src/routes/llm.js      /api/llm/status, /api/llm/text-to-gloss, /api/llm/gloss-to-text, /api/llm/analyze
  src/routes/sign.js     /api/sign/recognize { description, dictionary } → { gloss, confidence, alternatives }; /api/sign/describe { glosses } → { signs }; /api/sign/warmup
  src/routes/speech.js   /api/speech/status, /api/speech/stt (raw audio/wav body, ?lang=auto) → { text, language }, /api/speech/tts { text, lang } → audio/wav
  src/gnani/index.js     Gnani Vachana client: Prisma v3.0 STT (English or Hindi, auto-detected), Timbre v2.5 TTS (Kaveri for English, Nalini for Hindi; override with GNANI_VOICE_EN / GNANI_VOICE_HI / GNANI_VOICE_HINGLISH), small TTS cache
  src/featherless/       Featherless LLM client (client.js), translations (translate.js), AI analyze + sign recipes (analyze.js), sign matching (recognize.js), AI sign descriptions (describe.js)
PLAN.md   build plan
```

The `items` route in `server/` is leftover boilerplate; remove it freely.

## Commands

```bash
npm install && npm run install:all   # first-time setup
npm run dev                          # server :5000 + client :5173
npm run build                        # build client
```

## Conventions

- **Secrets:** API keys (Featherless, Gnani) live only in `server/.env`, never in `client/`. Every LLM or speech call goes through Express. Keep `server/.env.example` updated with key names (no values).
- **Server:** ES modules, `async` route handlers, errors passed to the existing `errorHandler`. Respond with JSON `{ error }` on failure.
- **LLM:** Featherless exposes an OpenAI-compatible API (`https://api.featherless.ai/v1/chat/completions`); called with `fetch` from Express in `server/src/featherless/`, only through `generateJson()`. Key `FEATHERLESS_API_KEY`, model from `LLM_MODEL` env var. `temperature: 0`, short prompts, JSON-only replies, parse defensively. 1–3 s latency per call is acceptable. The client falls back to simple rules when the LLM fails and shows a note.
- **Recognition (RAG):** retrieve the 15 closest knowledge-base entries in the browser (`matcher.js`, weighted by handshape, location, movement, palm), then the LLM picks the word or `UNKNOWN`. Send the LLM only text descriptions, never raw coordinates or video. One request per sign, never per frame. Confidence threshold starts at 0.6; `UNKNOWN` is ignored.
- **Feature extractor:** measure distances in shoulder widths so it works at any camera distance. The preview video is mirrored but MediaPipe points are not; handle "right hand" consistently.
- **Sign dictionary:** entries come from the app's recording mode (copy the extractor's own output, 2–3 examples per sign) or from "Describe with AI" (`/api/sign/describe`: the LLM picks only from the extractor's fixed phrases and the server builds the text in the same format). Recordings are more accurate. Don't hand-write descriptions in different wording; if you change a phrase in `features.js`, update `featherless/describe.js` too.
- **Glosses (ISL words):** uppercase tokens (`ME`, `FEVER`, `TWO`, `DAY`). `signs.json` keys and avatar animation names must use the same gloss strings.
- **Avatar animations:** a sign is a list of keyframes; each step is `[boneName, axis, targetRadians, direction]` on the Mixamo rig (`mixamorigRightHand`, `mixamorigRightHandIndex1`, …). Add new words in `src/avatar/moreSigns.js` with `build(pose, pose, …)` (it works out directions and returns to rest); `signs.js` is generated Sign-Kit data. Words without an animation are fingerspelled automatically, unless "AI analyze" is on: then the LLM returns a recipe `{ both, parts: [{ hand, at, move }] }` and `composeSign()` in `moreSigns.js` builds it. The recipe vocabulary lives in both `analyze.js` and `moreSigns.js`; keep them in sync.
- **Talk screen hook:** recognised signs go into `Talk.jsx` via `onSign({ word, confidence })`. Everything after that (word chips, sentence, Speak aloud) already works.
- **Camera/mic:** require HTTPS or localhost. Always handle a denied permission with a visible message. The in-app browser pane blocks the camera; test it in Chrome/Edge.
- **Credits:** reused code (MediaPipe, Sign-Kit, CWASA/SiGML) must keep its license and be credited in README.md.

## Design

The screens follow the "ISL Translator Website Designs" PDF (Home, Live conversation, Text to sign, Phrases/Emergency). The visual style comes from the `Yash` branch: warm paper background with a faint grid, ink-black 2px borders, hard offset shadows, Odisha ikat strip under the header. Brand name: **Sanket** (ସଂକେତ).

- Fonts (Google Fonts, `client/index.html`): Inter for text, Plus Jakarta Sans for headings, Instrument Serif italic for the one accent line, JetBrains Mono for sign words (glosses), Noto Sans Oriya for ସଂକେତ. Base size 18px.
- Colour means who is talking: teal (`--signed`) = deaf user/signed, ochre (`--spoken` for text, `--spoken-fill` for fills) = hearing person/spoken, red (`--sos`) = emergency only. Terracotta is the brand accent only (logo, active tab, headline), never for meaning. Everything else neutral. Tokens are in `client/src/index.css`.
- Accessible: large text, high contrast, 48px+ tap targets, visible focus, captions always visible, reduced motion respected.
