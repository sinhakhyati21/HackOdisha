// React hook that runs the whole sign → word pipeline on the camera video (PLAN.md §2):
// MediaPipe tracker → whole-sign clip → GRU model → onSign(); without the model:
// segmenter → feature description → LLM (or local) match → onSign().
import { useEffect, useRef, useState } from 'react';
import { createSegmenter } from './segmenter.js';
import { describeSign } from './features.js';
import { matchLocally, topCandidates } from './matcher.js';
import { api } from '../api.js';
import { loadGru } from './gru.js';
import { classifySign, GRU_CLIP } from './gruFeatures.js';

export const CONFIDENCE_MIN = 0.6; // below this the word is shown greyed out (Talk.jsx)
// If the instant in-browser match is this sure AND clearly ahead of the runner-up, use it and
// skip the LLM. (The knowledge base has ~1,000 signs, so near-ties are common: let the LLM decide.)
const LOCAL_TRUST = 0.9;
const LOCAL_MARGIN = 0.05; // core-vocabulary boost gives 0.06+ margin on exact matches -> instant emit!
// Otherwise a guess this good is shown straight away (greyed out) while the LLM checks it.
const LOCAL_GUESS = 0.6;
const LLM_PARALLEL = 2; // LLM checks running at once (Featherless rate-limits bursts)
let nextId = 1;

// Word-by-word sign → word pipeline (PLAN.md §2):
//   MediaPipe tracker → segmenter → feature description → RAG + LLM (or local) match → onSign().
// High-confidence GRU predictions (>= 0.85 with >= 0.30 margin) can assist, but never block
// word-by-word segmentation or emit low-confidence guesses.
const GRU_TRUST = 0.85;
const GRU_MARGIN = 0.3;
const GRU_MIN_HANDS = 0.3;
const GRU_LEAD_MS = 450;
const GRU_TAIL_MS = 180;
const GRU_MIN_MS = 450;
const HISTORY_MS = 7000;
const DEDUPE_MS = 650;

/**
 * @param {object} opts
 * @param {React.RefObject<HTMLVideoElement>} opts.videoRef
 * @param {React.RefObject<HTMLCanvasElement>} [opts.canvasRef] overlay for the tracked points
 * @param {boolean} opts.enabled            camera is on
 * @param {'recognize'|'record'} [opts.mode] record = only describe signs, don't recognise them
 * @param {() => Record<string,string[]>} opts.getDictionary
 * @param {(sign: {id, word, confidence, alternatives, description, source, provisional}) => void} opts.onSign
 *        called once per sign, right away. `word` is null while nothing is known yet ("…").
 * @param {(id, patch|null) => void} [opts.onSignUpdate]  the LLM's answer for that sign
 *        (patch to apply), or null to remove the chip (the LLM didn't recognise it).
 * @param {(sample: {description}) => void} [opts.onSample]  called in record mode
 */
export function useSignReader({ videoRef, canvasRef, enabled, mode = 'recognize', getDictionary, onSign, onSignUpdate, onSample }) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [description, setDescription] = useState('');
  const [pending, setPending] = useState(0); // recognitions in flight

  // Keep the latest callbacks without restarting the camera loop.
  const latest = useRef({});
  latest.current = { mode, getDictionary, onSign, onSignUpdate, onSample };

  useEffect(() => {
    if (!enabled) {
      setStatus('');
      return;
    }
    let stopped = false;
    let raf = 0;
    let lastVideoTime = -1;
    // Run at most LLM_PARALLEL checks at once; chips keep their order because they're added first.
    let active = 0;
    const waiting = [];
    const limited = (fn) =>
      new Promise((resolve, reject) => {
        const run = () => {
          active++;
          fn()
            .then(resolve, reject)
            .finally(() => {
              active--;
              waiting.shift()?.();
            });
        };
        if (active < LLM_PARALLEL) run();
        else waiting.push(run);
      });
    let draw = null; // tracker.drawFrame once loaded
    const segmenter = createSegmenter();
    const clipper = createSegmenter(GRU_CLIP); // optional whole-sign clip for high-confidence GRU boost
    const history = []; // recent tracker frames, for the GRU window
    let clipStart = 0;
    let pendingClip = null; // ended clip, waiting for its tail frames
    let lastGruEmit = { word: '', at: 0 };
    let lastSegEmit = { word: '', at: 0 };
    let gru = null; // the model, once loaded and labelled
    if (latest.current.mode !== 'record') {
      loadGru()
        .then((m) => {
          if (stopped) return;
          // Labels must be real sign names: the notebook's label_mapping.json was only "0".."19".
          if (m.labels && Object.values(m.labels).some((l) => !/^\d+$/.test(String(l)))) gru = m;
          else console.info('GRU model loaded but has no sign names yet (public/models/gru/labels.json); not used.');
        })
        .catch((e) => console.warn('GRU model unavailable:', e.message));
    }

    // Optional GRU boost: only used when overwhelmingly confident; otherwise word-by-word segmenter handles it.
    const handleClip = ({ start, end, frames: clipFrames }) => {
      if (!gru || end - start < GRU_MIN_MS) return;
      const frames = history.filter((f) => f.t >= start - GRU_LEAD_MS && f.t <= end + GRU_TAIL_MS);
      const verdict = classifySign(gru, frames, { trust: GRU_TRUST, margin: GRU_MARGIN, minHands: GRU_MIN_HANDS });
      if (!verdict || !verdict.sure) return;
      const [best, ...rest] = verdict.top;
      const now = frames.at(-1)?.t || performance.now();
      if (lastSegEmit.word === best.gloss && now - lastSegEmit.at < DEDUPE_MS * 2) return;
      if (lastGruEmit.word === best.gloss && now - lastGruEmit.at < DEDUPE_MS * 2) return;
      lastGruEmit = { word: best.gloss, at: now };
      const text = describeSign(clipFrames)?.text || '';
      if (text) setDescription(text);
      const conf = Math.round(best.confidence * 100) / 100;
      latest.current.onSign?.({
        id: nextId++,
        description: text,
        word: best.gloss,
        confidence: conf,
        alternatives: rest.filter((r) => r.confidence >= 0.1).map((r) => r.gloss),
        source: 'gru',
      });
    };

    const handleSegment = (frames) => {
      const sign = describeSign(frames);
      if (!sign) return;
      setDescription(sign.text);
      const { mode: m, onSample: sample } = latest.current;
      if (m === 'record') {
        sample?.({ description: sign.text });
        return;
      }
      const { getDictionary: getDict, onSign: emit } = latest.current;
      const dict = getDict();
      const local = matchLocally(sign.text, dict);
      const base = { description: sign.text, alternatives: local.alternatives || [] };

      // Sure enough: final answer, no network.
      if (local.gloss !== 'UNKNOWN' && local.confidence >= LOCAL_TRUST && local.margin >= LOCAL_MARGIN) {
        const now = frames.at(-1)?.t || performance.now();
        if (lastSegEmit.word === local.gloss && now - lastSegEmit.at < DEDUPE_MS) return;
        if (lastGruEmit.word === local.gloss && now - lastGruEmit.at < DEDUPE_MS * 2) return;
        lastSegEmit = { word: local.gloss, at: now };
        emit?.({ id: nextId++, ...base, word: local.gloss, confidence: local.confidence, source: 'local' });
        return;
      }

      // Otherwise show something now (a guess, or "…") so the signer can carry on,
      // and let the LLM confirm or correct it in the background.
      const id = nextId++;
      const guess = local.gloss !== 'UNKNOWN' && local.confidence >= LOCAL_GUESS;
      emit?.({
        id,
        ...base,
        word: guess ? local.gloss : null,
        confidence: guess ? Math.min(local.confidence, CONFIDENCE_MIN - 0.01) : 0,
        source: 'local',
        provisional: true,
      });
      setPending((n) => n + 1);
      // Small dictionary: send all of it. Only trim to the closest words when it gets big.
      limited(() => api.recognizeSign(sign.text, Object.keys(dict).length <= 25 ? dict : topCandidates(sign.text, dict, 15)))
        .then((res) => {
          if (stopped) return;
          const update = latest.current.onSignUpdate;
          if (!res || res.gloss === 'UNKNOWN') {
            // LLM didn't recognise it: drop the "…" chip; keep a local guess, still greyed out.
            update?.(id, guess ? { provisional: false } : null);
            return;
          }
          update?.(id, {
            word: res.gloss,
            confidence: res.confidence,
            alternatives: res.alternatives || [],
            source: res.source,
            provisional: false,
          });
        })
        .catch((e) => {
          console.warn('Sign recognition failed:', e);
          latest.current.onSignUpdate?.(id, guess ? { provisional: false } : null);
        })
        .finally(() => setPending((n) => n - 1));
    };

    if (latest.current.mode !== 'record') api.warmupSign(); // runs while MediaPipe loads
    setStatus('Loading hand tracking…');
    setError('');
    // MediaPipe (~15 MB wasm) is loaded only when the camera is first turned on.
    import('./tracker.js')
      .then(async (mod) => {
        draw = mod.drawFrame;
        return mod.loadTracker();
      })
      .then((tracker) => {
        if (stopped) return;
        setStatus('Watching for signs');
        const loop = () => {
          if (stopped) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
            lastVideoTime = video.currentTime;
            let frame = null;
            try {
              frame = tracker.detect(video);
            } catch (e) {
              console.warn('Tracking error:', e);
            }
            if (frame) {
              if (canvasRef?.current) draw(canvasRef.current, frame);
              history.push(frame);
              while (history.length && history[0].t < frame.t - HISTORY_MS) history.shift();
              const clip = clipper.push(frame);
              const event = segmenter.push(frame);

              // Always run word-by-word segmentation so multi-word signing is cleanly split.
              if (event?.type === 'start') {
                setStatus('Signing…');
              } else if (event) {
                if (!event.continues) setStatus('Watching for signs');
                if (event.type === 'end') handleSegment(event.frames);
              }

              // Optional high-confidence GRU check on whole clips (never blocks word-by-word path).
              if (gru && latest.current.mode !== 'record') {
                if (pendingClip && (clip?.type === 'start' || clip?.type === 'end' || frame.t >= pendingClip.end + GRU_TAIL_MS)) {
                  const cappedEnd = clip?.type === 'start' ? Math.min(frame.t, pendingClip.end + GRU_TAIL_MS) : pendingClip.end;
                  handleClip({ ...pendingClip, end: cappedEnd });
                  pendingClip = null;
                }
                if (clip?.type === 'start') {
                  clipStart = frame.t;
                } else if (clip?.type === 'end') {
                  const trueStart = clip.frames?.[0]?.t ?? clipStart;
                  pendingClip = { start: trueStart, end: frame.t, frames: clip.frames };
                }
              }
            }
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      })
      .catch((e) => {
        console.error(e);
        setStatus('');
        setError('Hand tracking could not load. Check your internet connection, then turn the camera off and on.');
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      segmenter.reset();
      clipper.reset();
      if (canvasRef?.current && draw) draw(canvasRef.current, null);
    };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const shownStatus = pending > 0 && status === 'Watching for signs' ? 'Reading sign…' : status;
  return { status: shownStatus, error, description, pending };
}
