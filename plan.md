# Sanket: Live ISL ↔️ Speech Translator — Build Plan

**Goal:** one screen where a deaf person and a hearing person can talk both ways.

- **Sign → text + voice:** a webcam reads Indian Sign Language (ISL) live, word by word, and speaks the sentence.
- **Voice → sign:** speech or typed text becomes captions and is signed by a 3D avatar.

**Time budget:** 10–15 hours, from scratch. Keep it simple: anything not under "Must-have" is optional.

---

## 1. Core idea

There is no model that follows free-flowing ISL conversation. We make it work live by:

1. **Segmenting** the live stream into single signs using hand motion (hands move = sign, hands pause = sign ended).
2. **Classifying** each segment with a **pretrained** ISL model (OpenHands with its INCLUDE checkpoint, 263 words). No training.
3. **Joining** the recognised words into a natural sentence with an LLM. The user confirms it, then it is spoken.

For the reverse direction, an LLM rewrites English into ISL word order, and a 3D avatar plays one animation per word. Words with no animation are fingerspelled letter by letter.

---

## 2. Live sign → text pipeline

```
Webcam (30 fps)
  → MediaPipe Holistic/Hands (browser) → hand + body points per frame
       map to the same 27-point layout OpenHands was trained on (mediapipe_holistic_minimal_27);
       fix left/right hands for the mirrored camera
  → Sign segmenter (browser)
       start: hands raised and moving
       end:   hands still or dropped for ~600 ms (tunable); keep ~10 frames of padding at both ends
  → send the segment's points over WebSocket (numbers, not video)
  → Python service (FastAPI + OpenHands) → { word, confidence, top3 }
       normalise the points with OpenHands' own transforms (from the checkpoint config)
       confidence ≥ 0.6 → show word immediately (e.g. SICK)
       confidence < 0.6 → show greyed out / "Did you mean…" (from top3)
  → hands down for ~1.5 s → word list sent to the LLM
       "I SICK YESTERDAY" → "I have been sick since yesterday."
  → user taps "Confirm and speak" (or edits)
  → show in chat + text to speech
```

UI hint for users: **"Sign → pause → sign"**.

## 3. Voice → sign pipeline

```
Mic → speech to text (Web Speech API, then Gnani for Hindi/Odia)
  → caption in chat
  → LLM: English → ISL word order ("Please wait here for ten minutes" → PLEASE WAIT HERE TEN MINUTE)
  → for each word: play the 3D avatar animation (CWASA + SiGML signs from text_to_isl)
       no animation available → fingerspell letter by letter
```

---

## 4. Tech stack

| Part | Tool |
|---|---|
| Frontend | React + Vite (`client/`) |
| Hand/body tracking | `@mediapipe/tasks-vision`, runs in the browser |
| Sign recognition | Python, FastAPI, WebSocket, **OpenHands** (`openhands_sl`, Apache 2.0) with INCLUDE ISL checkpoints (`include_metadata.zip` + `include_lstm.zip` from the OpenHands GitHub release) (`ml/`) |
| Backup recogniser | Matching against ~5 self-recorded samples per sign per person, in the browser (no training) |
| LLM (words → sentence, English → ISL word order) | Featherless AI (OpenAI-compatible API), through the AI gateway only if a sponsor requires it |
| Speech to text / text to speech | Web Speech API first, then Gnani (Hindi/Odia) |
| 3D avatar | CWASA avatar + SiGML signs from text_to_isl (~850 signs) |
| Backend | Express (`server/`): keeps API keys hidden, one route per LLM task |
| Extras | `qrcode` npm package, `localStorage` (no database) |
| Deploy | Vercel (client). Express + Python on a team laptop behind an HTTPS tunnel (Render optional). Needs HTTPS for the camera and `wss://` for the WebSocket |

### Architecture

```
┌──────────── Browser (React) ────────────┐
│ Webcam → MediaPipe → segmenter ─────────┼──WSS──► ml/ (FastAPI + OpenHands) → word
│ Mic → speech to text                    │
│ 3D avatar (CWASA) ◄── ISL words         │
└───────────────┬─────────────────────────┘
                │ /api
        server/ (Express) ──► Featherless LLM / Gnani
```

### Planned API

| Method | Path | Body → Response |
|---|---|---|
| WS | `ml:8000/ws/recognize` | `{ frames: number[T][27][3] }` → `{ word, confidence, top3 }` |
| POST | `/api/llm/gloss-to-text` | `{ glosses: string[] }` → `{ sentence }` |
| POST | `/api/llm/text-to-gloss` | `{ text, lang }` → `{ glosses: string[] }` |
| POST | `/api/speech/tts` | `{ text, lang }` → audio (Gnani) |
| POST | `/api/speech/stt` | audio → `{ text }` (Gnani) |

---

## 5. Features by priority

### Must-have (the demo depends on these)
1. **Live sign → word → sentence → confirm → speech**
2. **Speech/typed text → captions → 3D avatar signing**
3. **Live conversation screen**: both directions in one chat thread ("Signed by you" / "Spoken by …")

### Should-have (cheap, high value)
4. **Phrases + Emergency**: one-tap buttons grouped by place (Hospital, Bank, Railway station, Police station). No recognition involved, so they're reliable on stage.
5. **"Did you mean…"** suggestions (from the model's top3) when confidence is low
6. **Gnani** Hindi/Odia speech
7. **QR card**: name + message + emergency contact (optional, off by default) → QR code → a page the hearing person opens, with Reply and Call family buttons

### Nice-to-have (only if ahead)
8. Save/download chat (`localStorage`)
9. Avatar Replay and Slower controls
10. Hearing person joins from their own phone (Socket.io room)

### Cut
- Recognising continuous signing without pauses
- Training our own model
- 2D/3D toggle (3D only)
- Accounts, database, native app

---

## 6. Screens (from the design PDF)

| Screen | Route | Priority |
|---|---|---|
| Home / landing | `/` | Should |
| Live conversation | `/talk` | **Must** |
| Text to sign (avatar) | `/sign` | **Must** |
| Phrases + Emergency | `/phrases` | Should |
| QR card maker + viewer | `/qr`, `/card` | Should |

---

## 7. Schedule (4 people)

| Hours | A: ML | B: Frontend | C: Backend/AI | D: Content/QA |
|---|---|---|---|---|
| **0–2** | OpenHands predicts from keypoints recorded in the browser **(go/no-go)** | CWASA avatar renders in React **(go/no-go)** | Express + Featherless routes | Pick 15–20 demo signs in both the model's word list and the avatar's sign list, write the demo script |
| **2–5** | `ml/` WebSocket service | MediaPipe + segmenter in the browser | LLM prompts (both directions) | Map demo words to avatar animations |
| **5–8** | Tune confidence and pause timing | Live conversation screen | Speech to text / text to speech | Test with every team member signing |
| **8–11** | Bug fixes | Phrases, Emergency, QR screens | Gnani integration | Phrase lists, fingerspelling fallback |
| **11–13** | **Everyone:** integrate and deploy | | | |
| **13–15** | **Feature freeze.** Rehearse the demo 5+ times and record a backup demo video | | | |

### Go/no-go rule at hour 2
- **OpenHands works** → keep it.
- **It doesn't** → switch to the backup recogniser (record ~5 samples per demo sign per person, about 30 minutes). The rest of the pipeline stays the same.

---

## 8. Demo script (hospital scenario)

1. Deaf user signs: `HELLO` · `I` · `SICK` → app speaks "Hello, I am sick."
2. Receptionist says: "When did it start?" → caption + avatar signs it
3. Deaf user signs: `YESTERDAY` → "Since yesterday."
4. Show an Emergency button ("I need medical help") and the QR card.

Choose every demo sign from the **INCLUDE word list**.

---

## 9. Risks

| Risk | Fix |
|---|---|
| Model doesn't know a sign | Build the demo script only from words in its vocabulary |
| Lighting or a new signer lowers accuracy | Confidence threshold, "Did you mean…", backup recogniser |
| Lag | Send hand points, not video; use a small, fast LLM |
| OpenHands dependency conflicts | Separate Python 3.9/3.10 virtual environment |
| Venue Wi-Fi fails | Phrases screen + backup demo video |
| Camera blocked on HTTP | Deploy over HTTPS early (localhost is fine for dev) |

---

## 10. Reused open-source work (check licenses + hackathon rules, credit in README)

- OpenHands — https://github.com/AI4Bharat/OpenHands
- INCLUDE dataset — https://github.com/AI4Bharat/INCLUDE
- 3D avatar: CWASA + text_to_isl SiGML (GPL-2.0) — https://github.com/shoebham/text_to_isl
- Fingerspelling classifier (fallback) — https://huggingface.co/Hemg/Indian-sign-language-classification