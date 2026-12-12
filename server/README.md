# server/ — Express API (plan §4)

Keeps API keys out of the browser and wraps the LLM and speech services.
Sign recognition does **not** go through here: the browser talks to `ml/` over
WebSocket directly (plan §4 architecture).

## Run

```bash
cd server
npm install
cp .env.example .env     # add FEATHERLESS_API_KEY and GNANI_API_KEY
npm run dev              # http://localhost:5000
npm test
```

Node 22.9+ (for `--env-file-if-exists`).

## Endpoints

| Method | Path | Body → Response |
|---|---|---|
| GET | `/api/health` | → `{ status: "ok", time, services: { ml: {ok, ...}, llm: {configured, model}, gnani: {configured} } }` |
| GET | `/api/config` | → `{ mlWsUrl }`: where the browser should open the recognizer WebSocket |
| POST | `/api/llm/gloss-to-text` | `{ glosses: ["I","SICK","YESTERDAY"] }` → `{ sentence }` |
| POST | `/api/llm/text-to-gloss` | `{ text, lang?, vocab? }` → `{ glosses: ["PLEASE","WAIT",...] }` |
| POST | `/api/speech/stt` | multipart: `audio` file + `lang` → `{ text, language }` (Gnani) |
| POST | `/api/speech/tts` | `{ text, lang }` → `audio/wav` (Gnani) |
| GET/POST/DELETE | `/api/items` | starter-template example, kept because the current client uses it |

Errors are always `{ "error": "message" }` with a 4xx/5xx status.

### LLM (Featherless)

- Temperature 0; the gloss-to-text prompt forbids adding facts that weren't signed.
  The client still has to show the sentence for confirmation before speaking it (plan §2).
- `text-to-gloss` accepts an optional `vocab` array (the avatar's available signs) so the
  LLM prefers words the avatar can sign.
- If the key is missing or Featherless fails, both routes still answer `200` with a simple
  fallback and `"fallback": true, "error": "..."`: words joined into a sentence, or the
  text with helper words removed. The demo keeps working; show the fallback as editable.

### Speech (Gnani)

- `lang`: `hi` / `hi-IN`, `en` / `en-IN`, other Gnani codes (`ta-IN`, `bn-IN`, …), `auto`
  (STT only), `hinglish` (TTS only).
- **Odia (`or`) isn't supported by Gnani** (STT or TTS); the API returns `422`. Use the
  browser's Web Speech API for Odia.
- STT clips must be at most 30 seconds (Gnani REST limit); upload limit 10 MB.
- Chrome records `audio/webm`, which Gnani doesn't accept. The server converts it to
  16 kHz mono WAV with ffmpeg (bundled via `ffmpeg-static`, or set `FFMPEG_PATH`).
  WAV, MP3, OGG, FLAC, AAC and M4A are sent as they are.
- Without `GNANI_API_KEY`, both routes return `503`: fall back to the Web Speech API
  (plan §4: Web Speech first, then Gnani).

### Example calls

```bash
curl -s localhost:5000/api/llm/gloss-to-text -H 'Content-Type: application/json' \
  -d '{"glosses":["I","SICK","YESTERDAY"]}'

curl -s localhost:5000/api/llm/text-to-gloss -H 'Content-Type: application/json' \
  -d '{"text":"Please wait, the doctor will come","lang":"en"}'

curl -s localhost:5000/api/speech/stt -F audio=@clip.wav -F lang=hi

curl -s localhost:5000/api/speech/tts -H 'Content-Type: application/json' \
  -d '{"text":"Hello, I am sick.","lang":"en"}' -o hello.wav
```

## Layout

```
src/
  index.js            starts the server
  app.js              createApp(config): middleware + routes
  config.js           env variables
  lib/http.js         HttpError, fetch with timeout
  services/llm.js     Featherless prompts + parsing + fallbacks
  services/gnani.js   Gnani STT / TTS
  services/audio.js   webm -> wav conversion (ffmpeg)
  services/ml.js      health check for ml/
  routes/             health, config, llm, speech, items
  middleware/error.js 404 + JSON errors
test/                 node:test suites (upstream APIs are mocked)
```
