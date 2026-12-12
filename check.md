# check.md — Verification checklist for plan.md (Sanket)

How to use: tick each box only after you have **tested** it, not just built it. Section numbers refer to `plan.md`.
**Blocking** items must pass before the team moves on.

---

## A. Hour 0–2: go/no-go checks (plan §7)

### A — ML (recogniser)
- [ ] Separate Python 3.9/3.10 venv created; `openhands_sl` installs without errors.
- [ ] `include_metadata.zip` + `include_lstm.zip` downloaded from the OpenHands GitHub release and loaded; the model reports 263 classes.
- [ ] **Browser → model test (blocking).** Record 10 demo signs **in the browser** (`@mediapipe/tasks-vision`), save the keypoints as JSON and run them through the model.
- [ ] Keypoints are mapped to the `mediapipe_holistic_minimal_27` layout, in the same point order (§2).
- [ ] Normalisation is done in Python with OpenHands' own transforms from the checkpoint config, not rewritten in JavaScript (§2).
- [ ] Left/right hands are correct despite the mirrored camera. Test by signing a one-handed sign with each hand (§2).
- [ ] **Go if:** at least 7 of 10 demo signs are top-1 correct (or in top3) for **2 different team members**, with under 1 s per segment. **No-go →** backup recogniser (section B).

### B — Frontend (avatar)
- [ ] CWASA avatar (from text_to_isl) renders inside the React app.
- [ ] Plays 5 demo SiGML signs one after another without a page reload.
- [ ] **Go if:** the receptionist's demo line (§8 step 2) can be signed with available signs, plus fingerspelling for at most one short word. **No-go →** record short sign clips for the demo words and play those instead.

### C — Backend/AI
- [ ] Express runs; API keys only in `.env` (check the browser Network tab: no key visible).
- [ ] `/api/llm/gloss-to-text` returns a sentence for `["I","SICK","YESTERDAY"]` in under 2 s.
- [ ] Gnani key works: one successful speech-to-text request (Hindi).
- [ ] Confirm Gnani offers **TTS** for Hindi/Odia (`/api/speech/tts`). If not, use browser SpeechSynthesis for that route.

### D — Content/QA
- [ ] 15–20 demo signs chosen that are in **both** the INCLUDE list and the avatar's sign list (Appendix 1).
- [ ] Every word the Deaf user signs in §8 is in the INCLUDE list (HELLO, I, SICK, YESTERDAY ✓).
- [ ] Every word the avatar signs in §8 has a SiGML file or a recorded clip.
- [ ] Phrase buttons cover words the model lacks: help, pain, fever, numbers, yes, no.

---

## B. Hour 2–8: build checks

### Sign → text (plan §2)
- [ ] The segmenter starts a segment when the hands are raised and moving.
- [ ] The end threshold is tunable, starting at **~600 ms**; signs that include a hold are not split in two.
- [ ] Each segment keeps ~10 frames of padding at both ends.
- [ ] The WebSocket sends `{ frames: number[T][27][3] }` and receives `{ word, confidence, top3 }`.
- [ ] Only one recognition request is in flight at a time.
- [ ] Confidence ≥ 0.6 shows the word; below 0.6 it's greyed out and "Did you mean…" is shown from top3.
- [ ] Hands down ~1.5 s sends the words to the LLM.
- [ ] The LLM prompt forbids adding facts that weren't signed (temperature 0).
- [ ] Nothing is spoken until the user taps **"Confirm and speak"**. Editing the sentence works.

### Voice → sign (plan §3)
- [ ] Web Speech API speech-to-text works in Chrome (English).
- [ ] Gnani speech-to-text works for Hindi; Odia if supported.
- [ ] `/api/llm/text-to-gloss` returns ISL word order (e.g. PLEASE WAIT HERE TEN MINUTE).
- [ ] Each gloss plays its CWASA sign; missing words are fingerspelled.
- [ ] Fingerspelling a long word doesn't stall the demo (show it as a caption too).

### Conversation screen (plan §5 #3)
- [ ] Both directions appear in one thread, labelled "Signed by you" / "Spoken by …".
- [ ] Any message can be replayed as speech or as avatar signing.

### Backup recogniser (only if the hour-2 go/no-go failed)
- [ ] ~5 samples per demo sign per person recorded (about 30 minutes).
- [ ] Matching runs in the browser on normalised hand points.
- [ ] It returns the same `{ word, confidence, top3 }` shape, so nothing else changes.

---

## C. Hour 8–13: features, integration and deployment

### Should-have features (plan §5)
- [ ] Phrases + Emergency: one-tap buttons for Hospital, Bank, Railway station, Police station; each speaks aloud.
- [ ] Phrases + Emergency screen works with Wi-Fi turned off.
- [ ] Gnani Hindi/Odia speech works from the conversation screen.
- [ ] QR card: emergency contact is **off by default**; turning it on shows a "visible to anyone who scans" warning.
- [ ] QR card opens on another phone, and Reply / Call family buttons work.

### Deployment (plan §4)
- [ ] Client deployed on Vercel over HTTPS.
- [ ] Express + Python run on a team laptop behind an HTTPS tunnel (Cloudflare Tunnel / ngrok).
- [ ] The client connects to the recogniser over **`wss://`** (no mixed-content error in the console).
- [ ] Camera and mic work on the **phone** over HTTPS.
- [ ] If the recogniser is offline, the app shows a message and phrases, typing and speech still work.
- [ ] If Gnani fails, speech falls back to the Web Speech API without errors.

---

## D. Accuracy log (fill during hours 5–8)

| Sign | Person 1 (✓ out of 5) | Person 2 | Person 3 | Person 4 | Keep for demo? |
|---|---|---|---|---|---|
| HELLO | | | | | |
| I | | | | | |
| SICK | | | | | |
| YESTERDAY | | | | | |
| … | | | | | |

Rule: keep a sign for the demo only if it's correct in **at least 4 of 5** tries for at least 2 people. Test in the venue lighting too.

---

## E. Hour 13–15: demo readiness (feature freeze)

- [ ] Demo (§8) runs end to end on the **laptop and phone** that will be on stage.
- [ ] Rehearsed 5+ times; the signer pauses between signs ("Sign → pause → sign").
- [ ] Backup demo video recorded and playable offline.
- [ ] Phone hotspot ready in case venue Wi-Fi fails.
- [ ] Laptop charger, lighting and a plain background checked at the venue.
- [ ] The pitch states limits honestly: isolated signs from a 263-word vocabulary; continuous signing is future work.

---

## F. Licensing and credits (plan §10)

- [ ] README credits OpenHands (Apache 2.0) and the INCLUDE dataset (AI4Bharat).
- [ ] INCLUDE dataset terms checked on Zenodo.
- [ ] text_to_isl is **GPL-2.0**: shipping its files means your repo must be GPL-compatible. The team agrees with this.
- [ ] CWASA's terms of use (University of East Anglia) checked.
- [ ] Hackathon rules allow reusing open-source models and code.
- [ ] Someone who knows ISL has checked the signs the avatar plays in the demo.

---

## Appendix 1: Words in both INCLUDE and text_to_isl (86)

Good for both directions of the demo.

**Greetings and social:** hello, how are you, thank you, good, nice, morning, afternoon, evening, night

**People:** i, you, we, he, they, man, woman, boy, girl, child, mother, father, doctor, teacher, actor, deaf

**Time:** time, today, tomorrow, yesterday, monday, tuesday, thursday, friday, sunday

**Places:** office, library, temple, university

**Things:** money, key, lock, bag, book, pen, letter, chair, computer, screen, car, truck, train, boat, ball, sign

**Descriptions:** bad, beautiful, expensive, new, old, long, short, tall, wide, tight, slow, soft, loud, quiet, sad, ugly, alive, dream, fall

**Colours:** black, blue, brown, green, grey, orange, pink, red, white, yellow, colour

**Other:** science, bird

INCLUDE-only words that work for sign → text but that the avatar can't sign: sick, medicine, patient, hospital, police, bank, bill, price, bathroom, train station, train ticket.

Avatar-only words that are useful for the receptionist's lines: when, what, where, please, wait, come, name, two, ten.