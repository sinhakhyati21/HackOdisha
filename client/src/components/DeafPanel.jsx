import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, CameraOff, Check, Plus, RotateCcw, Volume2 } from 'lucide-react';
import { DEMO_TEST_SIGNS } from '../data/islData.js';
import { api, speakText } from '../services/api.js';
import {
  drawHandLandmarks,
  extract27Points,
  getHandLandmarker,
  SignSegmenter,
} from '../services/mediapipe.js';

export default function DeafPanel({ wsClient, wsStatus, onAddMessage }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [trackerState, setTrackerState] = useState('idle'); // 'idle' | 'signing' | 'pausing' | 'loading'
  const [glossItems, setGlossItems] = useState([
    { word: 'NAMASKAR', confidence: 0.95, top3: [] },
    { word: 'KEMITI', confidence: 0.91, top3: [] },
    { word: 'ACHHANTI', confidence: 0.89, top3: [] },
  ]);
  const [sentence, setSentence] = useState('Namaskar! Kemiti achhanti? (Hello! How are you?)');
  const [llmSource, setLlmSource] = useState('ready');
  const [demoIndex, setDemoIndex] = useState(0);
  const [endThresholdMs, setEndThresholdMs] = useState(600);
  const [spokenFeedback, setSpokenFeedback] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const glossItemsRef = useRef(glossItems);
  glossItemsRef.current = glossItems;

  // Convert current glosses to natural sentence via /api/llm/gloss-to-text (with local fallback)
  async function refreshSentence(items) {
    const words = items.map((g) => g.word);
    if (words.length === 0) {
      setSentence('');
      return;
    }
    const res = await api.glossToText(words);
    setSentence(res.sentence);
    setLlmSource(res.source);
  }

  function pushRecognizedResult(result) {
    if (!result || !result.word) return;
    setGlossItems((prev) => {
      const next = [
        ...prev,
        {
          word: String(result.word).toUpperCase(),
          confidence: typeof result.confidence === 'number' ? result.confidence : 0.85,
          top3: Array.isArray(result.top3) ? result.top3 : [],
        },
      ];
      refreshSentence(next);
      return next;
    });
  }

  // Handle "Did you mean..." replacement for low-confidence (< 0.6) glosses
  function handlePickSuggestion(index, newWord) {
    setGlossItems((prev) => {
      const next = prev.map((item, i) =>
        i === index ? { ...item, word: newWord.toUpperCase(), confidence: 0.99 } : item
      );
      refreshSentence(next);
      return next;
    });
  }

  function handleClearGlosses() {
    setGlossItems([]);
    setSentence('');
  }

  function handleAddTestSign() {
    const sample = DEMO_TEST_SIGNS[demoIndex % DEMO_TEST_SIGNS.length];
    setDemoIndex((i) => i + 1);
    // If initial placeholder is still showing, start fresh on first test sign click
    if (
      demoIndex === 0 &&
      glossItems.length === 3 &&
      glossItems[0].word === 'NAMASKAR' &&
      glossItems[2].word === 'ACHHANTI'
    ) {
      setGlossItems([sample]);
      refreshSentence([sample]);
    } else {
      pushRecognizedResult(sample);
    }
  }

  async function handleSpeakAloud() {
    const text = sentence.trim();
    if (!text) return;
    await speakText(text, 'en');
    setSpokenFeedback(true);
    setTimeout(() => setSpokenFeedback(false), 1800);
    onAddMessage({
      sender: 'deaf',
      label: 'Signed by you',
      text,
      glosses: glossItems.map((g) => g.word),
    });
  }

  // Webcam + MediaPipe HandLandmarker + SignSegmenter loop
  useEffect(() => {
    if (!cameraOn) {
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      setTrackerState('idle');
      return;
    }

    let cancelled = false;

    async function startCamera() {
      setCameraError('');
      setTrackerState('loading');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 400 }, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const landmarker = await getHandLandmarker();
        if (cancelled) return;

        const segmenter = new SignSegmenter({
          endThresholdMs,
          handsDownMs: 1500,
          onStateChange: (s) => setTrackerState(s),
          onSegmentReady: async (frames) => {
            if (wsClient && wsStatus === 'connected') {
              try {
                const res = await wsClient.recognize(frames);
                pushRecognizedResult(res);
              } catch {
                // Ignore if in-flight or offline
              }
            }
          },
          onHandsDownTimeout: () => {
            if (glossItemsRef.current.length > 0) {
              refreshSentence(glossItemsRef.current);
            }
          },
        });

        setTrackerState('idle');

        const loop = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= 2) {
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth || 640;
              canvas.height = video.videoHeight || 400;
            }
            const now = performance.now();
            const result = landmarker.detectForVideo(video, now);
            const ctx = canvas.getContext('2d');
            if (ctx) drawHandLandmarks(ctx, canvas.width, canvas.height, result);
            const { points, hasHands } = extract27Points(result);
            segmenter.pushFrame(points, hasHands, now);
          }
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        setCameraError(
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access or use "Add test sign" below.'
            : 'Camera or MediaPipe unavailable. You can still use "Add test sign" for demos.'
        );
        setCameraOn(false);
        setTrackerState('idle');
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cameraOn, endThresholdMs, wsStatus]);

  const lowConfidenceItem = glossItems.find((g) => g.confidence < 0.6 && g.top3?.length > 1);
  const lowConfidenceIdx = glossItems.findIndex((g) => g.confidence < 0.6 && g.top3?.length > 1);

  return (
    <section className="panel-card terracotta-top" aria-label="Deaf User Sign to Speech">
      <div className="panel-header">
        <h2 className="panel-title">Deaf User: Sign → Speech &amp; Text</h2>
        <span
          style={{
            fontSize: '0.76rem',
            fontWeight: 600,
            padding: '3px 10px',
            borderRadius: 999,
            background:
              trackerState === 'signing'
                ? 'var(--terracotta-soft)'
                : trackerState === 'pausing'
                  ? 'var(--ochre-soft)'
                  : 'var(--bg-subtle)',
            color:
              trackerState === 'signing'
                ? 'var(--terracotta)'
                : trackerState === 'pausing'
                  ? '#78551a'
                  : 'var(--text-muted)',
          }}
        >
          {trackerState === 'signing'
            ? '● Recording sign…'
            : trackerState === 'pausing'
              ? 'Pause detected…'
              : trackerState === 'loading'
                ? 'Loading MediaPipe…'
                : 'Ready'}
        </span>
      </div>

      <div className="panel-subbar" data-tour="deaf-camera">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span
            className={`status-dot ${cameraOn ? 'ok' : ''}`}
            style={{ background: cameraOn ? 'var(--green)' : '#b8b0a2' }}
          />
          <span>Live Camera · ISL Tracking</span>
          {cameraOn && wsStatus !== 'connected' && (
            <span
              style={{
                fontSize: '0.7rem',
                padding: '1px 6px',
                borderRadius: 999,
                background: 'var(--ochre-soft)',
                color: '#78551a',
              }}
            >
              ML WS offline (tracking only)
            </span>
          )}
        </div>

        <label className="switch" title="Toggle live camera & MediaPipe ISL tracking">
          <input
            type="checkbox"
            checked={cameraOn}
            onChange={(e) => setCameraOn(e.target.checked)}
          />
          <span className="slider" />
        </label>
      </div>

      <div className="panel-body">
        <div className="viewport-box">
          {cameraOn ? (
            <>
              <video ref={videoRef} className="camera-video" playsInline muted />
              <canvas ref={canvasRef} className="camera-overlay" />
            </>
          ) : (
            <div className="viewport-empty">
              {cameraError ? (
                <>
                  <CameraOff size={28} color="#c44d34" />
                  <p style={{ margin: 0, fontSize: '0.82rem', maxWidth: 320 }}>{cameraError}</p>
                </>
              ) : (
                <>
                  <Camera size={28} color="#8a8275" />
                  <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 500 }}>
                    Camera is paused
                  </p>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Toggle the switch above for live MediaPipe hand tracking, or click{' '}
                    <strong>Add test sign</strong> below.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Floating Recognized ISL Words Pill */}
          <div className="floating-pill">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: lowConfidenceItem ? 6 : 0,
              }}
            >
              <div className="gloss-row">
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                  Recognized ISL Words:
                </span>
                {glossItems.length === 0 ? (
                  <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    Waiting for sign…
                  </span>
                ) : (
                  glossItems.map((g, idx) => (
                    <motion.span
                      key={`${g.word}-${idx}`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <span className={`gloss-chip ${g.confidence < 0.6 ? 'low-conf' : ''}`}>
                        [{g.word}]
                      </span>
                      {idx < glossItems.length - 1 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
                    </motion.span>
                  ))
                )}
              </div>

              {glossItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearGlosses}
                  title="Clear recognized words"
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 2,
                  }}
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>

            {lowConfidenceItem && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 5,
                  fontSize: '0.73rem',
                  color: '#6b4e1b',
                  paddingTop: 4,
                  borderTop: '1px dashed var(--border)',
                }}
              >
                <span>Did you mean:</span>
                {lowConfidenceItem.top3.map((opt) => (
                  <button
                    key={opt.word}
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '1px 7px', fontSize: '0.71rem' }}
                    onClick={() => handlePickSuggestion(lowConfidenceIdx, opt.word)}
                  >
                    {opt.word} ({Math.round((opt.confidence || 0) * 100)}%)
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Editable LLM Natural Speech Bar */}
        <div className="sentence-box">
          <Volume2 size={16} color="#5c574f" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
            LLM Natural Speech:
          </span>
          <input
            type="text"
            className="sentence-input"
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder="Recognized signs will form a natural sentence here (editable)…"
            aria-label="Editable natural speech sentence"
          />
          {llmSource === 'local' && sentence && (
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }} title="Local fallback active">
              offline
            </span>
          )}
        </div>

        {/* Footer Actions */}
        <div className="panel-footer" data-tour="deaf-confirm">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Sign, pause, sign (Live)
            </span>
            {cameraOn && (
              <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                Pause:
                <select
                  value={endThresholdMs}
                  onChange={(e) => setEndThresholdMs(Number(e.target.value))}
                  style={{ fontSize: '0.72rem', border: '1px solid var(--border)', borderRadius: 4, background: '#fff' }}
                >
                  <option value={450}>450ms</option>
                  <option value={600}>600ms</option>
                  <option value={850}>850ms</option>
                </select>
              </label>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn" onClick={handleAddTestSign}>
              <Plus size={14} />
              Add test sign
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSpeakAloud}
              disabled={!sentence.trim()}
              style={spokenFeedback ? { background: 'var(--green)', borderColor: 'var(--green)' } : undefined}
            >
              {spokenFeedback ? <Check size={16} /> : <Volume2 size={16} />}
              {spokenFeedback ? 'Spoken' : 'Confirm & Speak'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
