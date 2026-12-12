import { useEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import { hasSign } from '../avatar/SignPlayer.js';
import { WORDS, LETTERS } from '../avatar/signs.js';
import { composeSign } from '../avatar/moreSigns.js';
import { api } from '../api.js';
import { listen, canListen, speak, languageOf } from '../lib/speech.js';

const STORE = 'sanket.recent';
const AI_STORE = 'sanket.aiSigns';

export default function Sign({ query }) {
  const [text, setText] = useState(query.get('text') || '');
  const [glosses, setGlosses] = useState([]);
  const [runId, setRunId] = useState(0);
  const [slow, setSlow] = useState(false);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [llmNote, setLlmNote] = useState('');
  // AI analyze: the LLM explains the ISL order and designs signs for words with no animation.
  const [aiSigns, setAiSigns] = useState(() => localStorage.getItem(AI_STORE) !== 'off');
  const [extra, setExtra] = useState({}); // { GLOSS: frames } made from AI recipes
  const [analysis, setAnalysis] = useState('');
  const [recent, setRecent] = useState(() => JSON.parse(localStorage.getItem(STORE) || '[]'));
  const [shown, setShown] = useState(''); // the sentence the avatar is signing, for Speak aloud
  const stopRef = useRef(null);

  async function show(value = text) {
    const clean = value.trim();
    if (!clean) return;
    setBusy(true);
    const known = Object.keys(WORDS);
    const res = aiSigns ? await api.analyze(clean, known) : await api.textToGloss(clean, known);
    setBusy(false);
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
    setRunId((n) => n + 1);
    const next = [clean, ...recent.filter((r) => r !== clean)].slice(0, 5);
    setRecent(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  }

  // Play a single sign from the "Try a sign" list.
  function tryOne(gloss) {
    setAnalysis('');
    setShown('');
    setGlosses([gloss]);
    setRunId((n) => n + 1);
  }

  // Opened from "Watch in ISL": play straight away.
  useEffect(() => {
    if (query.get('text')) show(query.get('text'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps


  function toggleAi(on) {
    setAiSigns(on);
    localStorage.setItem(AI_STORE, on ? 'on' : 'off');
  }

  // signed = own animation, ai = AI-made sign, spelled = fingerspelled
  const kindOf = (g) => (hasSign(g) ? 'signed' : extra[g.toUpperCase()] ? 'ai' : 'spelled');
  const KIND = { signed: ['gloss', 'Signed'], ai: ['gloss ai', 'Sign made by AI'], spelled: ['gloss spelled', 'Fingerspelled'] };

  function toggleMic() {
    if (listening) return stopRef.current?.();
    setNotice('');
    setListening(true);
    stopRef.current = listen({
      onResult: (t, isFinal) => {
        setText(t);
        if (isFinal) show(t);
      },
      onEnd: () => setListening(false),
      onError: (msg) => {
        setNotice(msg);
        setListening(false);
      },
    });
  }

  return (
    <div className="two-col">
      <div className="stack">
        <div>
          <h1 className="page-title">Say or type it. See it in sign.</h1>
          <p className="page-lede">The sentence is rearranged into ISL word order, then signed one word at a time. Words without a sign are fingerspelled.</p>
        </div>

        <form className="stack" data-tour="text-to-sign" onSubmit={(e) => { e.preventDefault(); show(); }}>
          <div className="field">
            <label htmlFor="msg">Your message</label>
            <textarea id="msg" className="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder="Please wait here for ten minutes." />
          </div>
          {notice && <p className="hint" style={{ color: 'var(--sos)' }}>{notice}</p>}
          <label className="toggle">
            <input type="checkbox" checked={aiSigns} onChange={(e) => toggleAi(e.target.checked)} />
            AI analyze: explain the ISL order and make signs for new words
          </label>
          {llmNote && <p className="hint">{llmNote}</p>}
          <div className="row">
            <button type="submit" className="btn btn-signed btn-lg" disabled={!text.trim() || busy}>{busy ? 'Translating…' : 'Show in ISL'}</button>
            {canListen && (
              <button type="button" className={`btn btn-spoken btn-lg ${listening ? 'listening' : ''}`} onClick={toggleMic}>
                <span className="dot" /> {listening ? 'Stop' : 'Use microphone'}
              </button>
            )}
          </div>
        </form>

        {recent.length > 0 && (
          <div className="recent">
            <h2>Recent</h2>
            {recent.map((r) => (
              <button key={r} onClick={() => { setText(r); show(r); }}>{r}</button>
            ))}
          </div>
        )}
      </div>

      <div className="panel stage">
        <Avatar glosses={glosses} runId={runId} speed={slow ? 0.6 : 1} extra={extra} />
        <div className="stage-bar">
          <div className="glosses">
            {glosses.length ? (
              glosses.map((g, i) => (
                <span key={i} className={KIND[kindOf(g)][0]} title={KIND[kindOf(g)][1]}>{g}</span>
              ))
            ) : (
              <span className="hint">Signs will be listed here.</span>
            )}
          </div>
          {analysis && <p className="ai-note"><strong>AI:</strong> {analysis}</p>}
          <div className="row">
            <button className="btn" disabled={!glosses.length} onClick={() => setRunId((n) => n + 1)}>Replay</button>
            <button className="btn" aria-pressed={slow} onClick={() => setSlow((s) => !s)}>{slow ? 'Normal speed' : 'Slower'}</button>
            <button className="btn btn-spoken" disabled={!shown} onClick={() => speak(shown, languageOf(shown))}>Speak aloud</button>
          </div>
        </div>
        <div className="stage-bar try">
          <h2>Try a sign</h2>
          <p className="hint">Filled words have their own sign. Dashed "AI" words use a sign the AI made. Outlined words are fingerspelled letter by letter.</p>
          <div className="glosses">
            {Object.keys(WORDS).map((w) => (
              <button key={w} className="gloss" onClick={() => tryOne(w)}>{w}</button>
            ))}
          </div>
          <div className="glosses">
            {Object.keys(LETTERS).map((l) => (
              <button key={l} className="gloss spelled" onClick={() => tryOne(l)} aria-label={`Fingerspell ${l}`}>{l}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
