import { useEffect, useMemo, useRef, useState } from 'react';
import { Gauge, History, Mic, MicOff, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { api } from '../api.js';
import { listen, canListen, speak, languageOf } from '../lib/speech.js';
import { WORDS, LETTERS } from '../avatar/signs.js';
import { composeSign } from '../avatar/moreSigns.js'; // also adds its words to WORDS
import { hasSign, signUnits } from '../avatar/SignPlayer.js';
import Avatar from './Avatar.jsx';

// Text to sign studio. Layout from the Yash branch; avatar, AI analyze, microphone, Speak aloud,
// "Try a single sign" and Recent are ours, styled to match.
const QUICK_SAMPLES = ['Please wait here for ten minutes.', 'When did it start?', 'Hello, I am doing well, thank you!', 'Where is the doctor?'];
const RECENT_KEY = 'sanket.recent';
const AI_KEY = 'sanket.aiSigns';

export default function TextToSignView({ query = new URLSearchParams() }) {
  const [text, setText] = useState(query.get('text') || 'Please wait here for ten minutes.');
  const [glosses, setGlosses] = useState([]);
  const [speed, setSpeed] = useState(1);
  const [replayKey, setReplayKey] = useState(0);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [shown, setShown] = useState(''); // sentence being signed, for Speak aloud
  const [llmNote, setLlmNote] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  // AI analyze: the LLM explains the ISL order and designs signs for words the avatar doesn't know.
  const [aiSigns, setAiSigns] = useState(() => localStorage.getItem(AI_KEY) !== 'off');
  const [extra, setExtra] = useState({}); // { GLOSS: frames } built from AI recipes
  const [analysis, setAnalysis] = useState('');
  const [recent, setRecent] = useState(() => JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'));
  const stopRef = useRef(null);

  async function handleTranslate(input = text) {
    const clean = input.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const known = Object.keys(WORDS);
      const res = aiSigns ? await api.analyze(clean, known) : await api.textToGloss(clean, known);
      setLlmNote(
        res.source !== 'fallback'
          ? ''
          : languageOf(clean) === 'hi-IN'
            ? `AI unavailable (${res.error}), and Hindi needs it to translate. Try again, or type in English.`
            : `AI unavailable (${res.error}). Using a simple word-by-word version.`,
      );
      const made = {};
      for (const [gloss, recipe] of Object.entries(res.signs || {})) {
        const frames = composeSign(recipe);
        if (frames) made[gloss] = frames;
      }
      setExtra(made);
      setAnalysis(res.note || '');
      setGlosses(res.glosses);
      setShown(clean);
      setReplayKey((k) => k + 1);
      const next = [clean, ...recent.filter((r) => r !== clean)].slice(0, 5);
      setRecent(next);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } finally {
      setLoading(false);
    }
  }

  // Opened with #/sign?text=…: sign it straight away.
  useEffect(() => {
    if (query.get('text')) handleTranslate(query.get('text'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function tryOne(gloss) {
    setAnalysis('');
    setShown('');
    setExtra({});
    setGlosses([gloss]);
    setReplayKey((k) => k + 1);
  }

  function toggleAi(on) {
    setAiSigns(on);
    localStorage.setItem(AI_KEY, on ? 'on' : 'off');
  }

  function toggleMic() {
    setMicError('');
    if (listening) return stopRef.current?.();
    setListening(true);
    stopRef.current = listen({
      onResult: (t, isFinal) => {
        setText(t);
        if (isFinal) handleTranslate(t);
      },
      onEnd: () => setListening(false),
      onError: (msg) => {
        setMicError(msg);
        setListening(false);
      },
    });
  }

  // One chip per sign played; marks whether it has its own sign, an AI-made one, or is fingerspelled.
  const units = useMemo(() => signUnits(glosses, extra), [glosses, extra]);
  const kindOf = (g) => (hasSign(g) ? '' : extra[g] ? 'ai' : 'spelled');

  return (
    <div className="dual-grid" data-tour="text-to-sign">
      <div className="section-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h2 className="panel-title" style={{ marginBottom: 4 }}>
            Text to ISL Sign Studio
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Enter any sentence to convert it into Indian Sign Language word order and animate it on the 3D avatar (unknown words are
            fingerspelled letter by letter).
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleTranslate(text);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={listening ? 'Listening…' : 'Type English, Hindi, or Odia text...'}
            aria-label="Sentence to sign"
            className="studio-textarea"
          />

          <label className="mini-toggle" title="The AI explains the ISL word order and designs signs for words the avatar doesn't know">
            <span className="switch">
              <input type="checkbox" checked={aiSigns} onChange={(e) => toggleAi(e.target.checked)} />
              <span className="slider" />
            </span>
            <Sparkles size={13} color="var(--teal)" />
            AI analyze: explain the ISL order and make signs for new words
          </label>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm" onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}>
                <Gauge size={13} />
                Speed: {speed === 0.5 ? '0.5x (Slower)' : '1x (Normal)'}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setReplayKey((k) => k + 1)} disabled={!glosses.length}>
                <RotateCcw size={13} />
                Replay
              </button>
              <button type="button" className="btn btn-sm" onClick={() => speak(shown, languageOf(shown))} disabled={!shown}>
                <Volume2 size={13} />
                Speak aloud
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              {canListen && (
                <button type="button" className={`btn ${listening ? 'btn-teal' : ''}`} onClick={toggleMic}>
                  {listening ? <MicOff size={14} /> : <Mic size={14} />}
                  {listening ? 'Listening…' : 'Speak'}
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={loading || !text.trim()}>
                <Play size={14} />
                {loading ? 'Translating…' : 'Sign on Avatar'}
              </button>
            </div>
          </div>
          {micError && <div style={{ fontSize: '0.75rem', color: 'var(--terracotta)' }} role="alert">{micError}</div>}
          {llmNote && <div className="notice-box warn">{llmNote}</div>}
        </form>

        <div>
          <div className="studio-label">ISL Gloss Sequence:</div>
          <div className="gloss-row" aria-live="polite">
            {units.length === 0 ? (
              <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.8rem' }}>Signs will be listed here.</span>
            ) : (
              units.map((g, i) => (
                <span key={`${g}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span
                    className={`gloss-chip ${kindOf(g)} ${activeIdx === i ? 'active' : ''}`}
                    title={kindOf(g) === 'ai' ? 'Sign made by AI' : kindOf(g) === 'spelled' ? 'Fingerspelled' : 'Signed'}
                  >
                    [{g.replace(/_/g, ' ')}]
                  </span>
                  {i < units.length - 1 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
                </span>
              ))
            )}
          </div>
          {units.length > 0 && (
            <p className="studio-hint">Solid: own sign · Dashed “AI”: sign designed by the AI · Outlined: fingerspelled</p>
          )}
          {analysis && (
            <div className="notice-box info" style={{ marginTop: 8 }}>
              <Sparkles size={14} style={{ flexShrink: 0 }} />
              <span>
                <strong>AI:</strong> {analysis}
              </span>
            </div>
          )}
        </div>

        <div>
          <div className="studio-label">Quick Demo Sentences:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {QUICK_SAMPLES.map((s) => (
              <button
                key={s}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setText(s);
                  handleTranslate(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {recent.length > 0 && (
          <div>
            <div className="studio-label">
              <History size={12} style={{ verticalAlign: '-2px' }} /> Recent:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {recent.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="btn btn-sm recent-btn"
                  onClick={() => {
                    setText(r);
                    handleTranslate(r);
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="panel-card teal-top">
        <div className="panel-header">
          <h2 className="panel-title">3D Sign Avatar Preview</h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Three.js Studio</span>
        </div>
        <div className="panel-body" style={{ paddingTop: 12 }}>
          <div className="viewport-box avatar-stage" style={{ aspectRatio: '4 / 3' }}>
            <Avatar glosses={glosses} runId={replayKey} speed={speed} extra={extra} onSign={(s) => setActiveIdx(s ? s.unit : -1)} />
          </div>

          <div>
            <div className="studio-label">Try a single sign:</div>
            <div className="gloss-row">
              {Object.keys(WORDS).map((w) => (
                <button key={w} type="button" className="gloss-chip chip-btn" onClick={() => tryOne(w)}>
                  {w.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
            <div className="gloss-row" style={{ marginTop: 6 }}>
              {Object.keys(LETTERS).map((l) => (
                <button key={l} type="button" className="gloss-chip spelled chip-btn" onClick={() => tryOne(l)} aria-label={`Fingerspell ${l}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
