// React hook that runs the whole sign → word pipeline on the camera video (PLAN.md §2):
// MediaPipe tracker → segmenter → feature description → LLM (or local) match → onSign().
import { useEffect, useRef, useState } from 'react';
import { createSegmenter } from './segmenter.js';
import { describeSign } from './features.js';
import { matchLocally } from './matcher.js';
import { api } from '../api.js';

export const CONFIDENCE_MIN = 0.6; // below this the word is shown greyed out (Talk.jsx)
// If the instant in-browser match is at least this sure, use it and skip the LLM round trip.
const LOCAL_TRUST = 0.75;

/**
 * @param {object} opts
 * @param {React.RefObject<HTMLVideoElement>} opts.videoRef
 * @param {React.RefObject<HTMLCanvasElement>} [opts.canvasRef] overlay for the tracked points
 * @param {boolean} opts.enabled            camera is on
 * @param {'recognize'|'record'} [opts.mode] record = only describe signs, don't recognise them
 * @param {() => Record<string,string[]>} opts.getDictionary
 * @param {(sign: {word, confidence, alternatives, description, source}) => void} opts.onSign
 * @param {(sample: {description}) => void} [opts.onSample]  called in record mode
 */
export function useSignReader({ videoRef, canvasRef, enabled, mode = 'recognize', getDictionary, onSign, onSample }) {
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [description, setDescription] = useState('');
  const [pending, setPending] = useState(0); // recognitions in flight

  // Keep the latest callbacks without restarting the camera loop.
  const latest = useRef({});
  latest.current = { mode, getDictionary, onSign, onSample };

  useEffect(() => {
    if (!enabled) {
      setStatus('');
      return;
    }
    let stopped = false;
    let raf = 0;
    let lastVideoTime = -1;
    let queue = Promise.resolve(); // recognise signs one after another, in order
    let draw = null; // tracker.drawFrame once loaded
    const segmenter = createSegmenter();

    const handleSegment = (frames) => {
      const sign = describeSign(frames);
      if (!sign) return;
      setDescription(sign.text);
      const { mode: m, onSample: sample } = latest.current;
      if (m === 'record') {
        sample?.({ description: sign.text });
        return;
      }
      // Fast path: a close match against the recordings needs no network.
      const { getDictionary: getDict } = latest.current;
      const local = matchLocally(sign.text, getDict());
      setPending((n) => n + 1);
      queue = queue
        .then(async () => {
          const { getDictionary: dict, onSign: emit } = latest.current;
          const res =
            local.gloss !== 'UNKNOWN' && local.confidence >= LOCAL_TRUST
              ? { ...local, source: 'local' }
              : await api.recognizeSign(sign.text, dict());
          if (stopped || !res || res.gloss === 'UNKNOWN') return;
          emit?.({
            word: res.gloss,
            confidence: res.confidence,
            alternatives: res.alternatives || [],
            description: sign.text,
            source: res.source,
          });
        })
        .catch((e) => console.warn('Sign recognition failed:', e))
        .finally(() => setPending((n) => n - 1));
    };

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
              const event = segmenter.push(frame);
              if (event?.type === 'start') setStatus('Signing…');
              else if (event) {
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
      if (canvasRef?.current && draw) draw(canvasRef.current, null);
    };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const shownStatus = pending > 0 && status === 'Watching for signs' ? 'Reading sign…' : status;
  return { status: shownStatus, error, description, pending };
}
