import { useEffect, useRef, useState } from 'react';
import Camera from '../components/Camera.jsx';
import RecordPanel from '../components/RecordPanel.jsx';
import { api } from '../api.js';
import { useSignReader } from '../lib/useSignReader.js';
import { loadDictionary } from '../lib/dictionary.js';
import { speak, listen, canListen } from '../lib/speech.js';
import { go } from '../lib/router.js';

const STORE = 'sanket.chat';
const PAUSE_MS = 1500; // hands down this long -> turn words into a sentence

// Dev-only test button, for working on the screen without a camera.
const DEMO_SIGNS = [
  { word: 'HELLO', confidence: 0.93 },
  { word: 'ME', confidence: 0.88 },
  { word: 'FEVER', confidence: 0.71 },
];

export default function Talk({ query = new URLSearchParams() }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const threadRef = useRef(null);
  const [cameraOn, setCameraOn] = useState(false);

  // Signer side
  const [words, setWords] = useState([]); // [{ word, confidence }]
  const [sentence, setSentence] = useState('');
  const [alternatives, setAlternatives] = useState([]);

  // Hearing side
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const stopRef = useRef(null);

  const [messages, setMessages] = useState(() => JSON.parse(localStorage.getItem(STORE) || '[]'));

  useEffect(() => {
    localStorage.setItem(STORE, JSON.stringify(messages));
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // Called by the recogniser for every detected sign.
  function onSign(sign) {
    setWords((w) => [...w, sign]);
  }

  // Live recognition: MediaPipe → segmenter → description → LLM match (lib/useSignReader.js).
  // Recording mode (#/talk?record=1, always offered in dev) builds the sign dictionary instead.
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
    onSign,
    onSample: setSample,
  });
  const noSigns = Object.keys(dictionary).length === 0;

  // After a pause in signing, ask the LLM for a sentence.
  useEffect(() => {
    if (!words.length || reader.pending) return; // wait until every sign has been read
    const t = setTimeout(async () => {
      const res = await api.glossToText(words.map((w) => w.word));
      setSentence(res.sentence);
      setAlternatives(res.alternatives || []);
    }, PAUSE_MS);
    return () => clearTimeout(t);
  }, [words, reader.pending]);

  const add = (who, msg) => setMessages((m) => [...m, { who, text: msg, at: Date.now() }]);

  function confirmSigned(finalText = sentence) {
    if (!finalText) return;
    speak(finalText);
    add('signed', finalText);
    setWords([]);
    setSentence('');
    setAlternatives([]);
  }

  function sendSpoken(e) {
    e?.preventDefault();
    if (!text.trim()) return;
    add('spoken', text.trim());
    setText('');
  }

  function toggleMic() {
    if (listening) return stopRef.current?.();
    setNotice('');
    setListening(true);
    stopRef.current = listen({
      onResult: (t, isFinal) => {
        if (isFinal) {
          add('spoken', t);
          setText('');
        } else setText(t);
      },
      onEnd: () => setListening(false),
      onError: (msg) => {
        setNotice(msg);
        setListening(false);
      },
    });
  }

  function saveChat() {
    const lines = messages.map((m) => `[${new Date(m.at).toLocaleTimeString()}] ${m.who === 'signed' ? 'Signed' : 'Spoken'}: ${m.text}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    a.download = 'sanket-conversation.txt';
    a.click();
  }

  const avg = words.length ? Math.round((words.reduce((s, w) => s + w.confidence, 0) / words.length) * 100) : null;
  const unsure = avg !== null && avg < 75;

  return (
    <div className="talk">
      {/* Signer */}
      <section className="panel side" aria-label="Signer">
        <div className="side-head">
          <div className="who signed"><h2>You are signing</h2></div>
          <div className="row">
            {canRecord && (
              <button className="btn btn-ghost" aria-pressed={recording} onClick={() => setRecording((r) => !r)}>
                {recording ? 'Stop recording' : 'Record signs'}
              </button>
            )}
            {cameraOn && (
              <button className="btn btn-ghost" onClick={() => setCameraOn(false)}>Turn off camera</button>
            )}
          </div>
        </div>

        <Camera on={cameraOn} onToggle={setCameraOn} videoRef={videoRef} canvasRef={canvasRef} status={reader.status} />

        {reader.error && <p className="hint camera-note" role="alert" style={{ color: 'var(--sos)' }}>{reader.error}</p>}
        {cameraOn && !recording && noSigns && (
          <p className="hint camera-note">
            No signs in the dictionary yet. {canRecord ? 'Use "Record signs" to add some.' : 'Open #/talk?record=1 to record some.'}
          </p>
        )}
        {canRecord && !recording && reader.description && (
          <p className="hint camera-note">Last sign: {reader.description}</p>
        )}

        {recording && (
          <RecordPanel sample={sample} onDiscard={() => setSample(null)} dictionary={dictionary} onChange={setDictionary} />
        )}

        <div className="live" hidden={recording}>
          <div className="live-words" aria-live="polite">
            {words.map((w, i) => (
              <span key={i} className={w.confidence < 0.6 ? 'gloss pending' : 'gloss'}>{w.word}</span>
            ))}
            {/* one placeholder per sign still being read, so the signer can keep going */}
            {Array.from({ length: reader.pending }, (_, i) => (
              <span key={`p${i}`} className="gloss pending" aria-label="Reading sign">…</span>
            ))}
            {!words.length && !reader.pending && <span className="hint">Recognised signs appear here as words.</span>}
          </div>

          {sentence && <p className="live-sentence">{sentence}</p>}

          {unsure && alternatives.length > 0 && (
            <div className="suggest">
              Did you mean:
              {alternatives.map((a) => (
                <button key={a} onClick={() => confirmSigned(a)}>{a}</button>
              ))}
            </div>
          )}

          <div className="live-meta">
            <span className="confidence">{avg !== null ? `${avg}% sure` : 'Sign word by word'}</span>
            <div className="row">
              {import.meta.env.DEV && (
                <button className="btn btn-ghost" onClick={() => onSign(DEMO_SIGNS[words.length % DEMO_SIGNS.length])}>
                  Add test sign
                </button>
              )}
              {words.length > 0 && (
                <button className="btn btn-ghost" onClick={() => { setWords([]); setSentence(''); }}>Clear</button>
              )}
              <button className="btn btn-signed" disabled={!sentence} onClick={() => confirmSigned()}>
                Speak aloud
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Conversation + hearing person */}
      <section className="panel side" aria-label="Conversation">
        <div className="side-head">
          <h2>Conversation</h2>
          <div className="row">
            <button className="btn btn-ghost" disabled={!messages.length} onClick={saveChat}>Save chat</button>
            <button className="btn btn-ghost" disabled={!messages.length} onClick={() => setMessages([])}>Clear</button>
          </div>
        </div>

        <div className="thread" ref={threadRef}>
          {messages.length === 0 && (
            <p className="thread-empty">Sign on the left, or type and speak below. Both sides of the conversation show up here.</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.who}`}>
              <span className="by">{m.who === 'signed' ? 'Signed by you' : 'Spoken by them'}</span>
              <div className="bubble">{m.text}</div>
              {m.who === 'spoken' && (
                <button className="msg-action" onClick={() => go(`/sign?text=${encodeURIComponent(m.text)}`)}>
                  Watch in ISL
                </button>
              )}
            </div>
          ))}
        </div>

        {notice && <p className="hint" style={{ padding: '0 1rem', color: 'var(--sos)' }}>{notice}</p>}
        <form className="composer" onSubmit={sendSpoken}>
          <input
            className="input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={listening ? 'Listening…' : 'Type a reply'}
            aria-label="Reply from the hearing person"
          />
          <button type="submit" className="btn" disabled={!text.trim()}>Send</button>
          {canListen && (
            <button type="button" className={`btn btn-spoken ${listening ? 'listening' : ''}`} onClick={toggleMic}>
              <span className="dot" /> {listening ? 'Stop' : 'Speak'}
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
