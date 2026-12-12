import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Camera, CameraOff, Check, CircleDot, Plus, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { DEMO_TEST_SIGNS } from '../data/islData.js';
import { api } from '../api.js';
import { speak } from '../lib/speech.js';
import { useSignReader } from '../lib/useSignReader.js';
import { loadDictionary, addAiSigns, needsAiVocabulary, markAiVocabularyDone, aiVocabularyWords } from '../lib/dictionary.js';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS
import RecordPanel from './RecordPanel.jsx';

// Deaf user: sign → speech & text. Layout from the Yash branch; recognition is ours:
// MediaPipe → segmenter → text description → RAG + LLM (lib/useSignReader.js).
const PAUSE_MS = 1500; // hands down this long -> turn words into a sentence
const SURE = 0.6; // signs below this confidence are not used in the sentence
const RETRY_MSG = "Couldn't detect the signs. Please try again, a little slower and facing the camera.";
const AUTO_KEY = 'sanket.auto-speak';

// Our reader's status text -> Yash's badge state
function badgeState(status) {
  if (!status) return 'idle';
  if (status.startsWith('Loading')) return 'loading';
  if (status.startsWith('Signing')) return 'signing';
  if (status.startsWith('Reading')) return 'pausing';
  return 'ready';
}

export default function DeafPanel({ query = new URLSearchParams(), onAddMessage }) {
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [glossItems, setGlossItems] = useState([]); // [{ id, word, confidence, alternatives, provisional }]
  const [sentence, setSentence] = useState('');
  const [alternatives, setAlternatives] = useState([]);
  const [llmSource, setLlmSource] = useState('ready');
  const [retry, setRetry] = useState('');
  const [demoIndex, setDemoIndex] = useState(0);
  const [spokenFeedback, setSpokenFeedback] = useState(false);
  const [aiOnline, setAiOnline] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try {
      return localStorage.getItem(AUTO_KEY) !== 'off';
    } catch {
      return true;
    }
  });

  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_KEY, autoSpeak ? 'on' : 'off');
    } catch {
      /* storage unavailable */
    }
  }, [autoSpeak]);

  useEffect(() => {
    api.llmStatus().then((s) => setAiOnline(Boolean(s?.configured)), () => setAiOnline(false));
  }, []);

  // Camera stream (MediaPipe reads frames from the <video>).
  useEffect(() => {
    if (!cameraOn) return;
    let stream;
    let cancelled = false;
    setCameraError('');
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false })
      .then(async (s) => {
        stream = s;
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => {});
        }
      })
      .catch((err) => {
        setCameraError(
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access in the address bar, or use "Add test sign" below.'
            : 'Camera unavailable. You can still use "Add test sign" for demos.',
        );
        setCameraOn(false);
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn]);

  // Recording mode (#/talk?record=1, always offered in dev) builds the sign dictionary.
  const canRecord = import.meta.env.DEV || query.get('record') === '1';
  const [recording, setRecording] = useState(query.get('record') === '1');
  const [sample, setSample] = useState(null);
  const [dictionary, setDictionary] = useState(loadDictionary);
  const dictRef = useRef(dictionary);
  dictRef.current = dictionary;

  const reader = useSignReader({
    videoRef,
    canvasRef,
    enabled: cameraOn,
    mode: recording ? 'record' : 'recognize',
    getDictionary: () => dictRef.current,
    onSign: (sign) => setGlossItems((g) => [...g, sign]),
    onSignUpdate: (id, patch) =>
      setGlossItems((g) => (patch ? g.map((x) => (x.id === id ? { ...x, ...patch } : x)) : g.filter((x) => x.id !== id))),
    onSample: setSample,
  });
  const trackerState = cameraOn ? badgeState(reader.status) : 'idle';

  // Words the knowledge base doesn't cover (plus the avatar's words) are described by the AI once,
  // in the background, the first time the camera is used.
  const [aiNote, setAiNote] = useState('');
  const aiStarted = useRef(false);
  useEffect(() => {
    if (!cameraOn || recording || aiStarted.current || !needsAiVocabulary()) return;
    aiStarted.current = true;
    const words = aiVocabularyWords(Object.keys(WORDS));
    (async () => {
      let done = 0;
      for (let i = 0; i < words.length; i += 24) {
        setAiNote(`AI is adding common words to the sign dictionary… ${done}/${words.length}`);
        try {
          const signs = await api.describeSigns(words.slice(i, i + 24));
          setDictionary(addAiSigns(signs));
          done += Object.keys(signs).length;
        } catch {
          setAiNote('AI could not add common words. The built-in ISL signs still work.');
          return;
        }
      }
      markAiVocabularyDone();
      setAiNote(`AI added ${done} common words. Recording a sign makes it more accurate.`);
      setTimeout(() => setAiNote(''), 6000);
    })();
  }, [cameraOn, recording]);

  // After a pause in signing, ask the LLM for a sentence.
  useEffect(() => {
    if (!glossItems.length || reader.pending) return;
    const t = setTimeout(async () => {
      const known = glossItems.filter((w) => w.word && w.confidence >= SURE);
      if (!known.length || known.length < glossItems.length / 2) return couldNotDetect();
      const res = await api.glossToText(
        known.map((w) => w.word),
        known.map((w) => w.alternatives || []),
      );
      setLlmSource(res.source);
      if (res.makesSense === false || !res.sentence) return couldNotDetect();
      if (autoSpeak) return confirmAndSpeak(res.sentence);
      setSentence(res.sentence);
      setAlternatives(res.alternatives || []);
    }, PAUSE_MS);
    return () => clearTimeout(t);
  }, [glossItems, reader.pending, autoSpeak]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (glossItems.length) setRetry('');
  }, [glossItems.length]);

  function couldNotDetect() {
    setGlossItems([]);
    setSentence('');
    setAlternatives([]);
    setRetry(RETRY_MSG);
  }

  function handleClearGlosses() {
    setGlossItems([]);
    setSentence('');
    setAlternatives([]);
    setRetry('');
  }

  function handleAddTestSign() {
    const s = DEMO_TEST_SIGNS[demoIndex % DEMO_TEST_SIGNS.length];
    setDemoIndex((i) => i + 1);
    setGlossItems((g) => [
      ...g,
      { id: `demo-${Date.now()}`, word: s.word, confidence: s.confidence, alternatives: s.top3.slice(1).map((o) => o.word) },
    ]);
  }

  function confirmAndSpeak(text = sentence) {
    const clean = text.trim();
    if (!clean) return;
    speak(clean);
    setSpokenFeedback(true);
    setTimeout(() => setSpokenFeedback(false), 1800);
    onAddMessage({
      sender: 'deaf',
      label: 'Signed by you',
      text: clean,
      glosses: glossItems.filter((g) => g.word).map((g) => g.word),
    });
    setGlossItems([]);
    if (text === sentence) setSentence('');
    setAlternatives([]);
  }

  const scored = glossItems.filter((g) => g.word);
  const avg = scored.length ? Math.round((scored.reduce((s, g) => s + g.confidence, 0) / scored.length) * 100) : null;
  const unsure = avg !== null && avg < 75;

  return (
    <section className="panel-card terracotta-top" aria-label="Deaf User Sign to Speech">
      <div className="panel-header">
        <h2 className="panel-title">Deaf User: Sign → Speech &amp; Text</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {canRecord && (
            <button
              type="button"
              className={`btn btn-sm ${recording ? 'btn-primary' : ''}`}
              onClick={() => setRecording((r) => !r)}
              title="Record signs into the dictionary instead of recognising them"
            >
              <CircleDot size={13} />
              {recording ? 'Stop recording' : 'Record signs'}
            </button>
          )}
          <span
            style={{
              fontSize: '0.76rem',
              fontWeight: 600,
              padding: '3px 10px',
              borderRadius: 999,
              background:
                trackerState === 'signing' ? 'var(--terracotta-soft)' : trackerState === 'pausing' ? 'var(--ochre-soft)' : 'var(--bg-subtle)',
              color: trackerState === 'signing' ? 'var(--terracotta)' : trackerState === 'pausing' ? '#78551a' : 'var(--text-muted)',
            }}
          >
            {trackerState === 'signing'
              ? '● Recording sign…'
              : trackerState === 'pausing'
                ? 'Reading sign…'
                : trackerState === 'loading'
                  ? 'Loading MediaPipe…'
                  : 'Ready'}
          </span>
        </div>
      </div>

      <div className="panel-subbar" data-tour="deaf-camera">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span className={`status-dot ${cameraOn ? 'ok' : ''}`} style={{ background: cameraOn ? 'var(--green)' : '#b8b0a2' }} />
          <span>Live Camera · ISL Tracking</span>
          {!aiOnline && (
            <span className="tag-warn" title="Set FEATHERLESS_API_KEY in server/.env">
              AI offline (local matching only)
            </span>
          )}
        </div>
        <label className="switch" title="Toggle live camera & MediaPipe ISL tracking">
          <input type="checkbox" checked={cameraOn} onChange={(e) => setCameraOn(e.target.checked)} aria-label="Live camera" />
          <span className="slider" />
        </label>
      </div>

      <div className="panel-body">
        <div className="viewport-box">
          {cameraOn ? (
            <>
              <video ref={videoRef} className="camera-video" playsInline muted />
              <canvas ref={canvasRef} className="camera-overlay mirror" aria-hidden="true" />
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
                  <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 500 }}>Camera is paused</p>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Toggle the switch above for live MediaPipe hand tracking, or click <strong>Add test sign</strong> below.
                  </p>
                </>
              )}
            </div>
          )}

          {/* Floating Recognized ISL Words Pill */}
          {!recording && (
            <div className="floating-pill">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div className="gloss-row" aria-live="polite">
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Recognized ISL Words:</span>
                  {glossItems.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Waiting for sign…</span>
                  ) : (
                    glossItems.map((g, idx) => (
                      <motion.span
                        key={g.id ?? idx}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.16, ease: 'easeOut' }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        {/* "…" while reading; a greyed "WORD?" guess until the AI confirms it */}
                        <span
                          className={`gloss-chip ${!g.word || g.confidence < SURE || g.provisional ? 'low-conf' : ''}`}
                          title={g.provisional ? 'Checking…' : g.word ? `${Math.round(g.confidence * 100)}% sure` : 'Reading sign'}
                        >
                          [{g.word || '…'}
                          {g.word && g.provisional ? '?' : ''}]
                        </span>
                        {idx < glossItems.length - 1 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
                      </motion.span>
                    ))
                  )}
                </div>
                {glossItems.length > 0 && (
                  <button type="button" onClick={handleClearGlosses} title="Clear recognized words" className="icon-btn">
                    <RotateCcw size={13} />
                  </button>
                )}
              </div>

              {unsure && alternatives.length > 0 && (
                <div className="suggest-row">
                  <span>Did you mean:</span>
                  {alternatives.map((a) => (
                    <button key={a} type="button" className="btn btn-sm" style={{ padding: '1px 7px', fontSize: '0.71rem' }} onClick={() => confirmAndSpeak(a)}>
                      {a}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Couldn't detect: nothing is spoken, ask to sign again */}
        <AnimatePresence>
          {retry && !glossItems.length && !recording && (
            <motion.div
              className="notice-box warn"
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              {retry}
            </motion.div>
          )}
        </AnimatePresence>

        {(reader.error || aiNote) && !recording && (
          <div className={`notice-box ${reader.error ? 'warn' : 'info'}`} role={reader.error ? 'alert' : 'status'}>
            {reader.error ? <AlertCircle size={15} style={{ flexShrink: 0 }} /> : <Sparkles size={15} style={{ flexShrink: 0 }} />}
            {reader.error || aiNote}
          </div>
        )}

        {recording ? (
          <RecordPanel sample={sample} onDiscard={() => setSample(null)} dictionary={dictionary} onChange={setDictionary} />
        ) : (
          <>
            {/* Editable LLM Natural Speech Bar */}
            <div className="sentence-box" data-tour="deaf-confirm">
              <Volume2 size={16} color="#5c574f" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>LLM Natural Speech:</span>
              <input
                type="text"
                className="sentence-input"
                value={sentence}
                onChange={(e) => setSentence(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && confirmAndSpeak()}
                placeholder="Recognized signs will form a natural sentence here (editable)…"
                aria-label="Editable natural speech sentence"
              />
              {llmSource === 'fallback' && sentence && (
                <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }} title="Local fallback active">
                  offline
                </span>
              )}
            </div>

            {/* Footer Actions */}
            <div className="panel-footer">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  {avg !== null ? `${avg}% sure` : 'Sign word by word (Live)'}
                </span>
                <label className="mini-toggle" title="Speak each finished sentence automatically">
                  <span className="switch">
                    <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
                    <span className="slider" />
                  </span>
                  Auto-speak
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="btn" onClick={handleAddTestSign}>
                  <Plus size={14} />
                  Add test sign
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => confirmAndSpeak()}
                  disabled={!sentence.trim()}
                  style={spokenFeedback ? { background: 'var(--green)', borderColor: 'var(--green)' } : undefined}
                >
                  {spokenFeedback ? <Check size={16} /> : <Volume2 size={16} />}
                  {spokenFeedback ? 'Spoken' : 'Confirm & Speak'}
                </button>
              </div>
            </div>
          </>
        )}
        {canRecord && !recording && reader.description && (
          <p className="dev-note">Last sign: {reader.description}</p>
        )}
      </div>
    </section>
  );
}
