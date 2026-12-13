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
const LOCAL_MARGIN = 0.1;
// Otherwise a guess this good is shown straight away (greyed out) while the LLM checks it.
const LOCAL_GUESS = 0.6;
const LLM_PARALLEL = 2; // LLM checks running at once (Featherless rate-limits bursts)
let nextId = 1;

// GRU sign model (trained on 20 INCLUDE signs, gru_model.ipynb). When it is loaded, every sign is its
// guess; below GRU_TRUST the word is shown as unsure. The knowledge base + LLM run only without it.
const GRU_TRUST = 0.75; // top probability needed to use the word in the sentence
const GRU_MARGIN = 0.25; // and how far ahead of the second guess it must be
const GRU_MIN_HANDS = 0.25; // share of clip frames with a hand; fewer = not a real sign for the model
const GRU_LEAD_MS = 600; // frames kept from before the clip starts (the rest position)
const GRU_TAIL_MS = 300; // and after it ends (hands lowering)
const GRU_MIN_MS = 700; // shorter clips are just hands dropping after a held sign: ignored
const HISTORY_MS = 7000;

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
    const clipper = createSegmenter(GRU_CLIP); // whole-sign clips for the GRU
    const history = []; // recent tracker frames, for the GRU window
    let clipStart = 0;
    let pendingClip = null; // ended clip, waiting for its tail frames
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

    // One whole sign for the GRU: classify it and show the word.
    const handleClip = ({ start, end, frames: clipFrames }) => {
      if (end - start < GRU_MIN_MS) {
        if (import.meta.env.DEV) console.info(`[GRU] ${((end - start) / 1000).toFixed(1)}s: too short, ignored`);
        return;
      }
      const frames = history.filter((f) => f.t >= start - GRU_LEAD_MS && f.t <= end + GRU_TAIL_MS);
      const verdict = classifySign(gru, frames, { trust: GRU_TRUST, margin: GRU_MARGIN, minHands: GRU_MIN_HANDS });
      if (import.meta.env.DEV) {
        // For checking each sign on the demo laptop: open DevTools → Console.
        const secs = ((end - start) / 1000).toFixed(1);
        console.info(
          verdict
            ? `[GRU] ${secs}s, ${frames.length} frames, ${verdict.sure ? 'USED' : 'unsure'}: ` +
                verdict.top.map((t) => `${t.gloss} ${Math.round(t.confidence * 100)}%`).join(', ')
            : `[GRU] ${secs}s, ${frames.length} frames: skipped (hands mostly out of view)`
        );
      }
      if (!verdict) return;
      const text = describeSign(clipFrames)?.text || '';
      if (text) setDescription(text);
      const [best, ...rest] = verdict.top;
      const conf = Math.round(best.confidence * 100) / 100;
      latest.current.onSign?.({
        id: nextId++,
        description: text,
        word: best.gloss,
        confidence: verdict.sure ? conf : Math.min(CONFIDENCE_MIN - 0.01, conf),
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

      // (Used when the GRU model is not loaded, and in record mode.)
      // Sure enough: final answer, no network.
      if (local.gloss !== 'UNKNOWN' && local.confidence >= LOCAL_TRUST && local.margin >= LOCAL_MARGIN) {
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
              if (gru && latest.current.mode !== 'record') {
                // Model path: whole clips, classified once their tail frames are in.
                if (pendingClip && (clip?.type === 'end' || frame.t >= pendingClip.end + GRU_TAIL_MS)) {
                  handleClip(pendingClip);
                  pendingClip = null;
                }
                if (clip?.type === 'start') {
                  clipStart = frame.t;
                  setStatus('Signing…');
                } else if (clip?.type === 'end') {
                  pendingClip = { start: clipStart, end: frame.t, frames: clip.frames };
                  setStatus('Watching for signs');
                } else if (clip) setStatus('Watching for signs');
              } else if (event?.type === 'start') {
                setStatus('Signing…');
              } else if (event) {
                // `continues`: the signer flowed straight into the next sign
                if (!event.continues) setStatus('Watching for signs');
                if (event.type === 'end') handleSegment(event.frames);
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
