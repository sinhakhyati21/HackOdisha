# Sanket (ସଂକେତ)

**A live, two-way Indian Sign Language ↔ speech translator for the deaf community.**
Built for **HackOdisha**.

A deaf person signs to the webcam and the app speaks the sentence aloud. A hearing person speaks
back and a 3D avatar signs the reply in Indian Sign Language (ISL). Everything runs in an ordinary
browser: no special hardware, no app install.

---

## 📌 Executive Summary

Most conversations between a deaf person and a hearing person in India still need an interpreter, and there are very few of them. The 2011 Census counted about 50 lakh deaf people in India ([ISLRTC](https://islrtc.nic.in/?p=7439)), and the National Association of the Deaf estimates about 18 million ([WGBH](https://www.wgbh.org/news/education-news/2018-01-14/a-mom-fights-to-get-an-education-for-her-deaf-daughters)). Against that, ISLRTC reported only 310 certified interpreters in 2018 ([Devex](https://www.devex.com/news/deaf-and-hearing-impaired-indians-push-for-official-sign-language-recognition-93911)). At a hospital desk, a bank counter or a police station, a deaf person usually has to write notes or wait for help.

Writing is not a real substitute: for many deaf people, Indian Sign Language (ISL) is their first language, with its own grammar, and written English or Hindi is a second language. Most existing tools are built for American Sign Language, work in one direction only, or need special hardware.

**Sanket** puts both people in one conversation on one screen:

| Deaf user → hearing user | Hearing user → deaf user |
| :--- | :--- |
| Sign to the webcam | Speak (English or Hindi) or type |
| Hands and body are tracked in the browser | Speech is turned into text |
| Each sign is recognised as an ISL word | The AI reorders the sentence into ISL word order |
| The AI turns the words into an English sentence | A 3D avatar signs each word |
| The sentence is shown and spoken aloud | Unknown words are fingerspelled letter by letter |

---

## 🛡️ Our Core USP: Two-Way, In-Browser and Private

What makes Sanket different:

1. **Two-way in one conversation.** Sign to voice and voice to sign share one chat thread.
2. **Built for ISL.** A sign model trained on the INCLUDE ISL dataset, plus a knowledge base of about 770 ISL signs.
3. **No video leaves the device.** Tracking and sign recognition run in the browser; only words and short text descriptions reach the server.
4. **No install, no special hardware.** A laptop webcam and Chrome or Edge are enough.

---

## 🏛️ System Architecture

Sanket is a React client and an Express server deployed as **one web service**: Express serves the built app and the API from the same HTTPS address, which the camera and microphone need.

```mermaid
flowchart TD
    subgraph Browser["Browser (React 19 + Vite)"]
        Cam["Webcam"]
        Track["MediaPipe Hand + Pose\n(tracker.js)"]
        Clip["Sign segmenter /\nwhole-sign clips"]
        GRU["GRU model in plain JS\n(gru.js, 20 INCLUDE signs)"]
        KB["Knowledge-base matcher\n(~770 ISL signs)"]
        Chat["Conversation thread"]
        Avatar["Three.js avatar\n(Sign-Kit ybot)"]
        Mic["Microphone"]
    end

    subgraph Server["Express 5 server (Render)"]
        LLM["/api/llm\ntext-to-gloss · gloss-to-text · analyze"]
        Sign["/api/sign\nrecognize · describe · warmup"]
        Speech["/api/speech\nstt · tts"]
    end

    subgraph External["External services"]
        Feather["Featherless AI\n(Qwen2.5-7B-Instruct)"]
        Gnani["Gnani Vachana\n(Prisma STT, Timbre TTS)"]
    end

    Cam --> Track --> Clip
    Clip -->|confident| GRU --> Chat
    Clip -->|not sure| KB --> Sign
    Sign --> Feather
    Chat -->|sign words| LLM --> Feather
    LLM -->|sentence| Speech --> Gnani
    Mic -->|16 kHz WAV| Speech
    Speech -->|text| LLM
    LLM -->|ISL glosses| Avatar
```

---

## 🚀 Key Features & Detailed Breakdown

### 1. Live Conversation (`#/talk`)
The deaf user signs to the camera; recognised words build a sentence that can be edited and spoken aloud, or spoken automatically. The hearing person replies by speaking or typing.

* **Word chips:** each recognised sign appears as a word that the signer can check before speaking.
* **Watch in ISL:** any reply from the hearing person can be played on the avatar.
* **Save chat / Clear:** keep or reset the shared thread.

---

### 2. Sign Recognition in the Browser
Recognition runs entirely on the user's device:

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

* **GRU model in plain JavaScript:** trained by the team in Keras on 20 signs from the INCLUDE dataset and re-implemented in JavaScript. It matches Keras to within 0.0000001, takes about 16 ms per sign, and the weights are 0.4 MB.
* **Same input as training:** 40 frames × 258 values (pose centred on the shoulders and scaled by shoulder width, hands relative to the wrist), with corrections for webcam aspect ratio and mirroring.
* **Whole-sign clips:** the model gets a complete sign (with 0.6 s before and 0.3 s after), like its training videos, so two-part signs such as *Good morning* are not cut in half.
* **Confidence gating:** a word is used only when the model is at least 75% sure and 25 points ahead of its second guess; otherwise it is shown greyed out with "Did you mean" choices.

**Signs the GRU model knows:**

| | | | | |
| :--- | :--- | :--- | :--- | :--- |
| HAPPY | I / ME | YOU | WE | HELLO |
| HOW ARE YOU | ALRIGHT | GOOD MORNING | GOOD AFTERNOON | GOOD EVENING |
| GOOD NIGHT | THANK YOU | BIG | SMALL | SLOW |
| FAST | HOT | COLD | SICK | HEALTHY |

---

### 3. Knowledge-Base Fallback (RAG)
When the model is not sure, the sign is described in words (handshape, place on the body, movement, palm direction) and matched against about 770 ISL signs converted from HamNoSys notation, plus AI-described common words.

* **Retrieval in the browser:** the 15 closest signs, weighted by handshape, location, movement and palm.
* **LLM decides:** it picks one of those signs or answers `UNKNOWN`; one request per sign, never per frame.
* **"Couldn't detect, try again":** shown when the signs do not form a sensible sentence, instead of a made-up one.

---

### 4. Text to Sign with a 3D Avatar (`#/sign`)
Say or type any sentence and watch the avatar sign it.

**Voice → sign:**

```
Microphone
  └─ Speech to text (Gnani: English / Hindi, or browser)
       └─ LLM: English ──► ISL word order (glosses)
            └─ Three.js avatar plays each sign; words without an animation are fingerspelled
               (optional "AI analyze": the LLM describes how to make the sign and the avatar builds it)
```

* **ISL word order:** the AI rearranges English or Hindi into ISL glosses.
* **Avatar signs:** animations from Sign-Kit plus 20 more word signs built from hand shapes and positions.
* **Replay, Slower, Speak aloud** controls.

---

### 5. Phrases & Emergency (`#/phrases`)
* **Phrases by place:** Hospital, Bank, Railway station and Police station, each shown and spoken with one tap.
* **Emergency button** (in the header): "I need medical help.", "Please call my family.", "Please call the police." and "I am deaf. Please write it down.", shown full screen and spoken aloud.

---

### 6. Indian Voices
* **Speech to text:** Gnani Prisma detects English or Hindi automatically. The browser records 16 kHz WAV audio for it.
* **Text to speech:** Gnani Timbre with a separate Indian voice per language (Kaveri for English, Nalini for Hindi).
* **Fallback:** the browser's own speech when no Gnani key is set or a call fails.

---

### 7. Recording Mode (`#/talk?record=1`)
The team can record their own examples of a sign to improve recognition accuracy.

---

### 8. Every AI Step Has a Fallback
If the LLM or speech service is down, the app uses in-browser matching, simple rules and the browser's own speech, and shows a note. Every LLM and speech call goes through Express, so API keys stay on the server.

---

## 🎨 Design System & Visual Identity

* **Look:** warm paper background with a faint grid, ink-black 2px borders, hard offset shadows, and an Odisha ikat strip under the header.
* **Colours:** terracotta for the deaf user's panel, teal for the hearing user and avatar, red only for emergency.
* **Fonts:** Inter (text), Plus Jakarta Sans (headings), Instrument Serif italic (accent line), JetBrains Mono (sign words) and Noto Sans Oriya (ସଂକେତ).
* **Accessible:** large text, high contrast, 48px+ tap targets, visible focus, captions always visible, reduced motion respected.

---

## 🔌 API Reference

| Method | Path | Body → Response |
| :--- | :--- | :--- |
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

---

## 🧰 Tech Stack

| Area | Technology |
| :--- | :--- |
| Frontend | React 19, Vite 7, framer-motion, hash routing |
| Hand and body tracking | MediaPipe Tasks Vision (Hand Landmarker + Pose Landmarker lite) |
| Sign model | GRU trained in Keras on the INCLUDE ISL dataset, run in plain JavaScript |
| 3D avatar | Three.js with a Mixamo rig (from Sign-Kit) |
| Backend | Node.js 22, Express 5 (ES modules) |
| LLM | Featherless AI (OpenAI-compatible API, default `Qwen/Qwen2.5-7B-Instruct`) |
| Speech | Gnani Vachana (Prisma STT, Timbre TTS), Web Speech API fallback |
| Hosting | Render (one web service serves the API and the built app over HTTPS) |

---

## 💻 Local Development & Quick Start

### Prerequisites
* **Node.js 22.9 or newer**
* **Chrome or Edge** (camera and microphone need `localhost` or HTTPS)

### Installation Steps

```bash
git clone https://github.com/sinhakhyati21/HackOdisha.git
cd HackOdisha
npm install && npm run install:all   # installs root, server and client packages
cp server/.env.example server/.env   # then fill in your keys (optional, see below)
npm run dev                          # API on :5000, app on :5173
```

Open <http://localhost:5173>.

### Useful Commands

```bash
npm run build                     # build the client into client/dist
npm start                         # production: Express serves the API and client/dist
npm test --prefix client          # logic tests (segmenter, features, matcher, GRU)
npm run models --prefix client    # save MediaPipe models locally (for offline venues)
npm run build:ai-kb               # let the LLM describe common words for the knowledge base
node client/scripts/eval-gru.mjs X_test.npy y_test.npy  # GRU accuracy on the notebook's test set
```

### Using the App
1. Open **Live conversation** and allow the camera.
2. **Deaf user:** sign one word, lower your hands, then sign the next. Recognised words build a sentence; edit it if needed and press **Speak aloud**.
3. **Hearing user:** press **Speak** and talk, or type a reply. Press **Watch in ISL** on the reply to see the avatar sign it.
4. Use **Phrases** for quick common sentences and **Emergency** for urgent ones.

---

## 🧪 Testing & Verification

The client has a `node:test` suite with synthetic tracking frames. It covers the feature extractor, segmenter, matcher and knowledge-base retrieval, audio encoding, and the GRU model, which is checked against Keras and the training notebook's Python feature code.

```bash
npm test --prefix client
```

### Test Suite Summary
```text
✔ Feature extractor: handshape, palm direction, location, movement, sign descriptions
✔ Segmenter: one sign between pauses, hands dropping, flowing signs, repeated movements
✔ Hand assignment from pose wrists
✔ Local matcher and top-15 knowledge-base retrieval
✔ Speech: 48 kHz → 16 kHz WAV encoding, Hindi / English detection
✔ GRU in JavaScript gives the same probabilities as Keras
✔ GRU features match the notebook's Python code
✔ Confidence gating and whole-sign clips
✔ Webcam normalization with hips out of frame

ℹ tests 23
ℹ pass 23
ℹ fail 0
```

---

## 🔒 Environment Variables

### Server Configuration (`server/.env`)
| Key | Needed? | What it does |
| --- | --- | --- |
| `FEATHERLESS_API_KEY` | Recommended | LLM for recognition, sentence building and ISL word order |
| `LLM_MODEL` | Optional | Featherless model name (default `Qwen/Qwen2.5-7B-Instruct`) |
| `GNANI_API_KEY` | Optional | Indian English / Hindi speech; without it the browser's speech is used |
| `GNANI_STT_LANGUAGES` | Optional | Languages the hearing person may speak (default `en-IN,hi-IN`) |
| `GNANI_VOICE_EN`, `GNANI_VOICE_HI`, `GNANI_VOICE_HINGLISH` | Optional | Override the Timbre voices |
| `PORT`, `CLIENT_ORIGIN` | Optional | Server port and allowed origin |

The app runs without any keys: recognition falls back to in-browser matching and speech to the browser's own voice. Keys live only in `server/.env` (never in `client/`).

---

## 🚢 Deployment (Render)

The app is deployed on [Render](https://render.com) as a single web service, set up by `render.yaml`:

1. Render → **New → Blueprint** → pick this repo.
2. In the service's **Environment** tab, add `FEATHERLESS_API_KEY` and `GNANI_API_KEY`.

Render runs `npm run install:all && npm run build`, then `npm start`, and checks `/api/llm/status` for health. Render provides HTTPS, which the camera and microphone need.

---

## 📂 Project Structure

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

---

## ⚠️ Limitations & Next Steps

* The GRU model knows 20 signs; other signs depend on the knowledge base and the LLM, which is less accurate.
* The model scored about 81% on test clips from the same signers it was trained on; accuracy is lower with a new signer on a laptop webcam.
* The knowledge base was converted from sign notation automatically and has not been checked by a native ISL signer.
* Recognition works best with good lighting, the upper body in view, and a short pause between signs.
* **Next:** record more clips from different people and retrain, train on more INCLUDE signs, add Odia speech, test with deaf users and ISL interpreters, and add facial expressions to the avatar.

---

## 📜 Credits & Licenses
* **ISL knowledge base** (`client/src/data/isl-kb-notation.json`) is converted from the HamNoSys/SiGML sign files of [text_to_isl](https://github.com/shoebham/text_to_isl), licensed **GPL-2.0**. Shipping this file means the project must stay GPL-compatible. Rebuild it with `npm run build:kb -- <path to text_to_isl/static/SignFiles>`.
* **Hand and body tracking:** [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (`@mediapipe/tasks-vision`, Apache 2.0) with Google's Hand Landmarker and Pose Landmarker (lite) models.
* **3D avatar** (`client/public/models/ybot.glb`) and sign animations (`client/src/avatar/signs.js`) are from [Sign-Kit: An Avatar-based ISL Toolkit](https://github.com/spectre900/Sign-Kit-An-Avatar-based-ISL-Toolkit). That repository does not state a license; get the authors' permission before any public or commercial use. The character is a Mixamo (Adobe) model.
* **Sign model training data:** the [INCLUDE](https://zenodo.org/records/4010759) Indian Sign Language dataset (Sridhar et al., ACM Multimedia 2020).
* **Speech:** [Gnani.ai](https://gnani.ai) Vachana APIs. **LLM:** [Featherless AI](https://featherless.ai).