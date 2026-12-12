# Sanket: Live ISL ↔ Speech Translator — Build Plan

**Goal:** one screen where a deaf person and a hearing person can talk both ways.

- **Sign → text + voice:** a webcam reads Indian Sign Language (ISL) live, sign by sign, and speaks the sentence.
- **Voice → sign:** speech or typed text becomes captions and is signed by a 3D avatar.

**Time budget:** 10–15 hours, from scratch. Keep it simple: anything not under "Must-have" is optional.

---

## 1. Core idea

We don't train or host a sign-recognition model. Instead:

1. **MediaPipe** (in the browser) tracks both hands and the upper body on every frame.
2. A **segmenter** uses hand motion to find where each sign starts and ends (hands move = sign, hands still or dropped = sign ended).
3. A **feature extractor** turns each sign into a short **text description**: handshape, palm direction, location on the body, movement, one or two hands.
4. An **LLM** compares that description with a small **sign dictionary** (our ~20 demo signs, described in the same words) and returns the sign word (gloss).
5. After a pause, the LLM turns the collected sign words into a natural sentence, which is shown and spoken.

We never send raw coordinates or video to the LLM: about 3,800 numbers per sign would be slow, costly and unreadable to it. A ~60-token description is fast and is what the LLM is good at.

**Latency:** about 1–3 s per sign is acceptable for this project.

For the reverse direction, an LLM rewrites English into ISL word order, and a 3D avatar plays one animation per word. Words with no animation are fingerspelled letter by letter.

---

## 2. Live sign → text pipeline

```
Webcam (30 fps)
  → MediaPipe HandLandmarker (2 hands) + PoseLandmarker lite   [browser, every frame]
  → Segmenter                                                   [browser]
       distances measured in shoulder widths (works at any distance from camera)
       start: speed > 0.02 for 3 frames
       end:   speed < 0.008 for 200 ms, or hands drop below hips / leave frame,
              or (flowing signing) the hands slow down while the handshape or place
              (head / chest / low) has changed for 4+ frames: the next sign starts there
       ignore segments shorter than 250 ms
  → Feature extractor (start / middle / end key frames)          [browser]
       "Right hand: index+middle open, palm facing camera, at forehead,
        moves down, repeated twice. Left hand: not visible."
  → POST /api/sign/recognize { description }                     [server → LLM]
       → { gloss, confidence, alternatives }
       confidence ≥ 0.6 → show the word immediately (e.g. FEVER)
       lower            → greyed out + "Did you mean…"
       UNKNOWN          → ignored
  → hands down for ~1.5 s → POST /api/llm/gloss-to-text
       "ME FEVER TWO DAY" → "I've had a fever for two days."
  → show in chat + text to speech
```

UI hint for users: **"Sign word by word"**: a brief stop or a change of handshape/place separates signs, no long pause needed. The in-browser match is used straight away when it is confident (≥ 0.75). Otherwise a chip appears at once (the local guess greyed out, or "…") and the LLM confirms or corrects it in the background, with the whole dictionary in the prompt (only the 15 closest words once it has more than 25), 2 checks at a time. Answers are cached on the client and server, and the LLM is woken up when the camera turns on. Show a small "reading sign…" indicator while a request is in flight.

### Feature extractor rules

| Feature | How it's computed (MediaPipe point numbers) | Example output |
|---|---|---|
| **Handshape** | Finger is open if its tip (4, 8, 12, 16, 20) is farther from the wrist (0) than its middle joint (2, 6, 10, 14, 18) × 1.1 | `fist`, `index+middle open`, `flat hand, all fingers open` |
| **Palm direction** | Cross product of (5 − 0) and (17 − 0); flip for the left hand | `palm facing camera / body / up / down` |
| **Location** | Hand centre (9) vs nose (0) and shoulders (11, 12), in shoulder widths | `above head`, `forehead`, `chin`, `chest`, `stomach`, `side` |
| **Movement** | Wrist path start → end: main direction, distance, direction reversals | `moves down`, `repeated twice`, `circular`, `held still` |
| **Hands** | Number of hands, symmetric motion, contact | `both hands, symmetric, touching` |

The preview video is mirrored but the points are not: decide once which hand is "right" and use it everywhere.

### Sign dictionary (no training)

- A **developer recording mode** in the app: a team member performs a sign, the app prints its description, and it's pasted into `signs.json`.
- Record each sign 2–3 times, by different people, and keep every version.
- Because the dictionary uses exactly the words the extractor produces, the LLM's matching is much more reliable than a hand-written dictionary.

```json
{
  "HELLO": ["Right hand: flat hand, all fingers open, palm facing camera, at forehead. moves outward."],
  "ME":    ["Right hand: index open, palm facing body, at chest. held still."]
}
```

## 3. Voice → sign pipeline

```
Mic → speech to text (Web Speech API, then Gnani for Hindi/Odia)
  → caption in chat
  → POST /api/llm/text-to-gloss
       "Please wait here for ten minutes" → PLEASE WAIT HERE TEN MINUTE
  → for each gloss: play the 3D avatar animation (from Sign-Kit)
       no animation available → fingerspell letter by letter
```

---

## 4. Tech stack

| Part | Tool |
|---|---|
| Frontend | React 19 + Vite (`client/`), already built (see §6) |
| Hand/body tracking | `@mediapipe/tasks-vision`: HandLandmarker + PoseLandmarker lite, in the browser |
| Segmenter + feature extractor | Plain JavaScript in the browser |
| Sign recognition | LLM matching the description against `signs.json` |
| Backup recogniser | Nearest-match on MediaPipe points against the same recorded samples, in the browser (no network) |
| LLM (sign matching, signs → sentence, English → ISL word order, "Did you mean") | Featherless AI (OpenAI-compatible API, small fast instruct model, `server/src/featherless/`) |
| Speech to text / text to speech | Web Speech API first, then Gnani (Hindi/Odia) |
| 3D avatar | Three.js avatar and animations reused from Sign-Kit |
| Backend | Express (`server/`): keeps API keys hidden, one route per LLM task |
| Storage | `localStorage` (no database) |
| Deploy | Vercel (client), Render (Express). Needs HTTPS for the camera |

No Python service is needed.

### Architecture

```
┌──────────────── Browser (React) ────────────────┐
│ Webcam → MediaPipe → segmenter → feature text ──┼──┐
│ Mic → speech to text ───────────────────────────┼──┤ /api
│ 3D avatar (Three.js) ◄── ISL glosses ◄──────────┼──┤
└─────────────────────────────────────────────────┘  │
                      server/ (Express) ◄────────────┘
                        ├─► Featherless LLM
                        └─► Gnani (speech)
```

### API

| Method | Path | Body → Response |
|---|---|---|
| POST | `/api/sign/recognize` | `{ description, dictionary }` → `{ gloss, confidence, alternatives }` (the client sends `signs.json` + its local recordings) |
| POST | `/api/sign/describe` | `{ glosses }` → `{ signs: { GLOSS: [description] } }`: AI-written descriptions in the extractor's phrases, so signs work without recording |
| POST | `/api/llm/gloss-to-text` | `{ glosses: string[] }` → `{ sentence, alternatives: string[] }` |
| POST | `/api/llm/text-to-gloss` | `{ text, lang }` → `{ glosses: string[] }` |
| POST | `/api/speech/tts` | `{ text, lang }` → audio (Gnani) |
| POST | `/api/speech/stt` | audio → `{ text }` (Gnani) |
| GET | `/api/speech/status` | `{ configured }`: the client uses the browser's voice when Gnani isn't set up |

LLM endpoint: `https://api.featherless.ai/v1/chat/completions`, `temperature: 0`, JSON-only replies (parse defensively: take the text between the first `{` and last `}`).

---

## 5. Features by priority

### Must-have (the demo depends on these)
1. **Live sign → word → sentence → speech** (MediaPipe → description → LLM)
2. **Speech/typed text → captions → 3D avatar signing**
3. **Live conversation screen**: both directions in one chat thread ("Signed by you" / "Spoken by them")

### Should-have (cheap, high value)
4. **Phrases + Emergency**: one-tap buttons grouped by place (Hospital, Bank, Railway station, Police station). No recognition involved, so they're reliable on stage.
5. **"Did you mean…"** suggestions plus a "Confirm and speak" button when confidence is low
6. **Gnani** Hindi/Odia speech

### Nice-to-have (only if ahead)
7. Backup in-browser recogniser for when the network is slow
8. Hearing person joins the live conversation from their own phone by scanning a QR code (Socket.io room): their speech is signed by the avatar on the deaf user's screen, and the deaf user's signs reach their phone as text and voice

### Cut
- Recognising continuous signing without pauses
- Training or hosting our own model (no Python service)
- Sending raw coordinates or video frames to the LLM
- 2D/3D toggle (3D only)
- Accounts, database, native app
- QR message card (dropped: WhatsApp, SMS or typing in a notes app already do the same; our value is sign ↔ speech)

---

## 6. Screens and current status

| Screen | Route | Priority | Status |
|---|---|---|---|
| Home / landing | `#/` | Should | Done |
| Live conversation | `#/talk` | **Must** | Done: webcam preview with MediaPipe point overlay, segmenter + feature extractor, `/api/sign/recognize` (LLM) with in-browser fallback, word chips, "Did you mean", Speak aloud, typed/spoken replies, Watch in ISL, Save chat. Recording mode (`#/talk?record=1`) builds `signs.json`. Recognition is RAG over a built-in knowledge base (~770 ISL signs converted from HamNoSys notation, plus ~140 common and avatar words described by the AI once), so no one has to type meanings; recordings make signs more accurate |
| Text to sign (avatar) | `#/sign` | **Must** | 3D avatar done (Sign-Kit ybot + its animations). Has a "Try a sign" panel. 24 word signs: 4 from Sign-Kit (HOME, PERSON, TIME, YOU) + 20 in `avatar/moreSigns.js` (ME, HELLO, THANK_YOU, PLEASE, SORRY, YES, NO, HELP, WATER, EAT, CALL, DEAF, WRITE, WHERE, GOOD, STOP, PAIN, COME, DOCTOR, FEVER) with aliases (I→ME, PHONE→CALL…), plus A–Z fingerspelling |
| Phrases + Emergency | `#/phrases` | Should | Done |

`client/src/api.js` already calls the LLM routes and falls back to simple rules while they don't exist.

---

## 7. Schedule (4 people)

| Hours | A: Recognition | B: Avatar / frontend | C: Backend / AI | D: Signs / QA |
|---|---|---|---|---|
| **0–2** | MediaPipe running, points drawn over the video | Avatar is done: start writing animations for the demo words (HELLO, ME, FEVER, TWO, DAY, …) in `signs.js` | Express routes + Featherless key working | Pick 15–20 clearly different demo signs, write the demo script |
| **2–5** | Segmenter + feature extractor, descriptions shown on screen | More demo-word animations; check each against the ISLRTC dictionary | `/sign/recognize` prompt, `/llm/gloss-to-text`, `/llm/text-to-gloss` | Recording mode: build `signs.json` (2–3 examples per sign, different people) |
| **5–8** | Connect to Talk (`onSign`), tune thresholds | Finish demo-word animations, polish avatar timing | Speech to text / text to speech | Test every sign, fix weak dictionary entries |
| **8–11** | Accuracy fixes | Polish screens | Gnani integration | Phrase lists, more testing |
| **11–13** | **Everyone:** integrate and deploy | | | |
| **13–15** | **Feature freeze.** Rehearse the demo 5+ times and record a backup demo video | | | |

### Check at hour 5
- **Descriptions look right and the LLM picks the correct sign most of the time** → keep going.
- **It doesn't** → first fix the descriptions (the LLM can't fix wrong input), then swap in the in-browser backup recogniser using the same recordings. The rest of the pipeline stays the same.

---

## 8. Demo script (hospital scenario)

1. Deaf user signs: `HELLO` · `ME` · `FEVER` → app speaks "Hello, I have a fever."
2. Receptionist says: "Since when do you have it?" → caption + avatar signs it
3. Deaf user signs: `TWO` · `DAY` → "Since two days."
4. Show an Emergency button ("I need medical help").

Every demo sign must be in `signs.json` and look clearly different from the others.

---

## 9. Risks

| Risk | Fix |
|---|---|
| Similar signs get confused | Choose distinct signs (different location or handshape); several examples per sign |
| Wrong descriptions | Show descriptions on screen while testing; fix the extractor before blaming the LLM |
| LLM slow or rate-limited | Small fast model, one request per sign (never per frame), backup in-browser recogniser |
| Lighting / camera position | Person ~1 m away, head and upper body in frame, light in front |
| Venue Wi-Fi fails | Phrases screen + backup demo video |
| Camera blocked on HTTP | Deploy over HTTPS early (localhost is fine for dev) |

---

## 10. Reused open-source work (check licenses + hackathon rules, credit in README)

- MediaPipe Tasks Vision — https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker
- Sign-Kit (3D ISL avatar) — https://github.com/spectre900/Sign-Kit-An-Avatar-based-ISL-Toolkit
- Backup avatar: CWASA + text_to_isl SiGML — https://github.com/shoebham/text_to_isl
