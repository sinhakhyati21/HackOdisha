# Sanket (ସଂକେତ)

**A live, two-way Indian Sign Language ↔ speech translator for the deaf community.**
Built for **HackOdisha**.

A deaf person signs to the webcam and the app speaks the sentence aloud. A hearing person speaks
back and a 3D avatar signs the reply in Indian Sign Language (ISL). Everything runs in an ordinary
browser: no special hardware, no app install.

---

## The problem

India has millions of deaf people and only a few hundred certified ISL interpreters. At a hospital
desk, a bank counter or a police station, a deaf person usually has to write notes or wait for help.
Most sign language tools are one-way, built for American Sign Language, or need expensive hardware.

## Our solution

Sanket puts both people in one conversation on one screen:

| Deaf user → hearing user | Hearing user → deaf user |
| --- | --- |
| Sign to the webcam | Speak (English or Hindi) or type |
| Hands and body are tracked in the browser | Speech is turned into text |
| Each sign is recognised as an ISL word | The AI reorders the sentence into ISL word order |
| The AI turns the words into an English sentence | A 3D avatar signs each word |
| The sentence is shown and spoken aloud | Unknown words are fingerspelled letter by letter |

## Features

- **Live conversation** (`#/talk`): the deaf user signs to the camera and recognised words build a
  sentence that can be edited and spoken aloud (or spoken automatically). The hearing person replies
  by speaking or typing, and **Watch in ISL** on any reply opens it on the avatar. Both sides share
  one chat thread.
- **Sign recognition in the browser**: MediaPipe hand and body tracking, automatic cutting of the
  video into single signs, and a GRU neural network trained by the team on 20 signs from the
  INCLUDE dataset, run in plain JavaScript.
- **Knowledge-base fallback**: when the model isn't sure, the sign is described in words and
  matched against ~770 ISL signs plus AI-described common words (retrieval + LLM).
- **Text to sign** (`#/sign`): say or type any sentence and watch the avatar sign it, with an
  optional **AI analyze** mode that builds signs for words the avatar has no animation for.
- **Phrases** (`#/phrases`): ready-made sentences for the hospital, bank, railway station and
  police station, each spoken aloud with one tap.
- **Emergency button** (in the header): urgent phrases such as "I need medical help" and
  "Please call the police", one tap away.
- **Indian voices**: Gnani speech-to-text (English and Hindi, detected automatically) and
  text-to-speech, with the browser's own speech as a fallback.
- **Recording mode** (`#/talk?record=1`): the team can record their own examples of a sign to
  improve accuracy.
- **Accessible design**: large text, high contrast, 48px+ tap targets, visible focus, captions
  always visible, reduced motion respected.

## How it works

### Sign → text → voice

```
Webcam
  └─ MediaPipe Hand + Pose Landmarker (in the browser)
       └─ Segmenter: finds where each sign starts and ends (hands up → hands down)
            ├─ GRU model (20 INCLUDE signs, plain JS) ── confident? ──► sign word
            └─ otherwise: feature extractor writes a text description of the sign
                  └─ 15 closest signs from the knowledge base (in the browser)
                        └─ LLM picks the word, or UNKNOWN ──► sign word
Sign words (ME SICK YESTERDAY)
  └─ LLM ──► "I was sick yesterday."
       └─ Text to speech (Gnani or browser)
```

### Voice → sign

```
Microphone
  └─ Speech to text (Gnani: English / Hindi, or browser)
       └─ LLM: English ──► ISL word order (glosses)
            └─ Three.js avatar plays each sign; words without an animation are fingerspelled
               (optional "AI analyze": the LLM describes how to make the sign and the avatar builds it)
```

Design choices:

- **No video leaves the device.** Tracking runs in the browser; only short text descriptions of a
  sign are sent to the AI, one request per sign, never per frame.
- **Distances are measured in shoulder widths**, so recognition works at any distance from the camera.
- **Every AI step has a fallback.** If the LLM or speech service is down, the app uses in-browser
  matching, simple rules and the browser's own speech, and shows a note.
- **API keys stay on the server.** Every LLM and speech call goes through the Express backend.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, Vite 7, framer-motion, hash routing |
| Hand and body tracking | MediaPipe Tasks Vision (Hand Landmarker + Pose Landmarker lite) |
| Sign model | GRU trained in Keras on the INCLUDE ISL dataset, run in plain JavaScript |
| 3D avatar | Three.js with a Mixamo rig (from Sign-Kit) |
| Backend | Node.js 22, Express 5 (ES modules) |
| LLM | Featherless AI (OpenAI-compatible API, default `Qwen/Qwen2.5-7B-Instruct`) |
| Speech | Gnani Vachana (Prisma STT, Timbre TTS), Web Speech API fallback |
| Hosting | Render (one web service serves the API and the built app over HTTPS) |

## Getting started

Requirements: **Node.js 22.9 or newer**, and **Chrome or Edge** (camera and microphone need
`localhost` or HTTPS).

```bash
git clone https://github.com/sinhakhyati21/HackOdisha.git
cd HackOdisha
npm install && npm run install:all   # installs root, server and client packages
cp server/.env.example server/.env   # then fill in your keys (optional, see below)
npm run dev                          # API on :5000, app on :5173
```

Open <http://localhost:5173>.

### Environment variables (`server/.env`)

| Key | Needed? | What it does |
| --- | --- | --- |
| `FEATHERLESS_API_KEY` | Recommended | LLM for recognition, sentence building and ISL word order |
| `LLM_MODEL` | Optional | Featherless model name (default `Qwen/Qwen2.5-7B-Instruct`) |
| `GNANI_API_KEY` | Optional | Indian English / Hindi speech; without it the browser's speech is used |
| `GNANI_STT_LANGUAGES` | Optional | Languages the hearing person may speak (default `en-IN,hi-IN`) |
| `GNANI_VOICE_EN`, `GNANI_VOICE_HI`, `GNANI_VOICE_HINGLISH` | Optional | Override the Timbre voices |
| `PORT`, `CLIENT_ORIGIN` | Optional | Server port and allowed origin |

The app runs without any keys: recognition falls back to in-browser matching and speech to the
browser's own voice.

### Useful commands

```bash
npm run dev                       # run server + client for development
npm run build                     # build the client into client/dist
npm start                         # production: Express serves the API and client/dist
npm test --prefix client          # logic tests (segmenter, features, matcher, GRU)
npm run models --prefix client    # save MediaPipe models locally (for offline venues)
npm run build:ai-kb               # let the LLM describe common words for the knowledge base
node client/scripts/eval-gru.mjs X_test.npy y_test.npy  # GRU accuracy on the notebook's test set
```

### Deploying (Render)

The app is deployed on [Render](https://render.com) as a single web service, set up by `render.yaml`:

1. Render → **New → Blueprint** → pick this repo.
2. In the service's **Environment** tab, add `FEATHERLESS_API_KEY` and `GNANI_API_KEY`.

Render runs `npm run install:all && npm run build`, then `npm start`, and checks
`/api/llm/status` for health. Render provides HTTPS, which the camera and microphone need.

## Using the app

1. Open **Live conversation** and allow the camera.
2. **Deaf user:** sign one word, lower your hands, then sign the next. Recognised words build a
   sentence; edit it if needed and press **Speak aloud**.
3. **Hearing user:** press **Speak** and talk, or type a reply. Press **Watch in ISL** on the reply
   to see the avatar sign it.
4. Use **Phrases** for quick common sentences and **Emergency** for urgent ones.

Signs the GRU model knows: HAPPY, I/ME, YOU, WE, HELLO, HOW ARE YOU, ALRIGHT, GOOD MORNING,
GOOD AFTERNOON, GOOD EVENING, GOOD NIGHT, THANK YOU, BIG, SMALL, SLOW, FAST, HOT, COLD, SICK,
HEALTHY. Other signs go through the knowledge base and the LLM.

## Project structure

```
client/                      React + Vite app
  src/App.jsx                shell: entrance animation, header, tabs, Emergency button
  src/pages/                 Home, Talk (live conversation), Sign (text to sign), Phrases
  src/api.js                 all backend calls (with simple-rule fallbacks)
  src/components/            Camera, RecordPanel, SignAvatar3D, Logo, EntranceOverlay, …
  src/lib/tracker.js         MediaPipe tracking + point overlay
  src/lib/segmenter.js       sign start/end detection
  src/lib/features.js        points → text description of a sign
  src/lib/gru.js             GRU model in plain JavaScript
  src/lib/gruFeatures.js     model input (40 frames × 258 values) + confidence gating
  src/lib/matcher.js         in-browser knowledge-base matcher
  src/lib/useSignReader.js   camera → tracker → segmenter → GRU or LLM → word
  src/lib/speech.js          speak() / listen() with Gnani or the browser
  src/avatar/                Three.js player, Sign-Kit animations, extra word signs
  src/data/                  ISL knowledge base, recordings, phrases
  public/models/             ybot.glb avatar, GRU weights and labels
  scripts/                   GRU weight export + evaluation, MediaPipe model download
  test/                      node:test logic tests
server/                      Express API
  src/routes/llm.js          /api/llm/status, text-to-gloss, gloss-to-text, analyze
  src/routes/sign.js         /api/sign/recognize, describe, warmup
  src/routes/speech.js       /api/speech/status, stt, tts
  src/featherless/           LLM client and prompts
  src/gnani/                 Gnani speech client
  scripts/                   knowledge-base builders
render.yaml                  Render deployment
```

## API

| Method | Path | Body → Response |
| --- | --- | --- |
| GET | `/api/health` | health check |
| GET | `/api/llm/status` | whether the LLM is configured |
| POST | `/api/llm/text-to-gloss` | `{ text }` → ISL glosses |
| POST | `/api/llm/gloss-to-text` | `{ glosses }` → English sentence |
| POST | `/api/llm/analyze` | words → sign recipes for the avatar |
| POST | `/api/sign/recognize` | `{ description, dictionary }` → `{ gloss, confidence, alternatives }` |
| POST | `/api/sign/describe` | `{ glosses }` → `{ signs }` (AI descriptions) |
| POST | `/api/sign/warmup` | warms up the LLM |
| GET | `/api/speech/status` | whether Gnani is configured |
| POST | `/api/speech/stt` | WAV audio → `{ text, language }` |
| POST | `/api/speech/tts` | `{ text, lang }` → WAV audio |

## Limitations and next steps

- The GRU model knows 20 signs; other signs depend on the knowledge base and the LLM, which is
  less accurate.
- The knowledge base was converted from sign notation automatically and has not been checked by a
  native ISL signer.
- Recognition works best with good lighting, the upper body in view, and a short pause between signs.
- Next: train on more INCLUDE signs, add Odia speech, test with deaf users and ISL interpreters,
  and add facial expressions to the avatar.

## Team

Built at HackOdisha by the Sanket team (Khyati, Harsh, Yash).

## Credits and licenses

- **ISL knowledge base** (`client/src/data/isl-kb-notation.json`) is converted from the
  HamNoSys/SiGML sign files of [text_to_isl](https://github.com/shoebham/text_to_isl), licensed
  **GPL-2.0**. Shipping this file means the project must stay GPL-compatible. Rebuild it with
  `npm run build:kb -- <path to text_to_isl/static/SignFiles>`.
- **Hand and body tracking:** [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)
  (`@mediapipe/tasks-vision`, Apache 2.0) with Google's Hand Landmarker and Pose Landmarker (lite) models.
- **3D avatar** (`client/public/models/ybot.glb`) and sign animations (`client/src/avatar/signs.js`)
  are from [Sign-Kit: An Avatar-based ISL Toolkit](https://github.com/spectre900/Sign-Kit-An-Avatar-based-ISL-Toolkit).
  That repository does not state a license; get the authors' permission before any public or
  commercial use. The character is a Mixamo (Adobe) model.
- **Sign model training data:** the [INCLUDE](https://zenodo.org/records/4010759) Indian Sign
  Language dataset (Sridhar et al., ACM Multimedia 2020).
- **Speech:** [Gnani.ai](https://gnani.ai) Vachana APIs. **LLM:** [Featherless AI](https://featherless.ai).
