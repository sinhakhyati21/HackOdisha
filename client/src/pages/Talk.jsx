import { useEffect, useMemo, useRef, useState } from 'react';
import Camera from '../components/Camera.jsx';
import Avatar from '../components/Avatar.jsx';
import { signUnits } from '../avatar/SignPlayer.js';
import RecordPanel from '../components/RecordPanel.jsx';
import { api } from '../api.js';
import { useSignReader } from '../lib/useSignReader.js';
import { loadDictionary, addAiSigns, needsAiVocabulary, markAiVocabularyDone, aiVocabularyWords } from '../lib/dictionary.js';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS
import { speak, listen, canListen } from '../lib/speech.js';

const STORE = 'sanket.chat';
const PAUSE_MS = 1500; // hands down this long -> turn words into a sentence
const SURE = 0.6; // signs below this confidence are not used in the sentence
const RETRY_MSG = "Couldn't detect the signs. Please try again, a little slower and facing the camera.";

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
  const [retry, setRetry] = useState(''); // "couldn't detect" message, shown until the next sign
  const [alternatives, setAlternatives] = useState([]);
  // Speak each finished sentence aloud by itself (no "Speak aloud" click). Remembered per browser.
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try {
      return localStorage.getItem('sanket.auto-speak') !== 'off';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('sanket.auto-speak', autoSpeak ? 'on' : 'off');
    } catch {
      /* storage unavailable */
    }
  }, [autoSpeak]);

  // Hearing side
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const stopRef = useRef(null);

  const [messages, setMessages] = useState(() => JSON.parse(localStorage.getItem(STORE) || '[]'));

  // The hearing person's latest reply, signed by the avatar on this screen (Yash branch layout).
  const [reply, setReply] = useState({ text: '', glosses: [], runId: 0 });
  const [signingUnit, setSigningUnit] = useState(-1); // which word the avatar is signing now
  const units = useMemo(() => signUnits(reply.glosses), [reply.glosses]);

  async function signReply(t) {
    const res = await api.textToGloss(t, Object.keys(WORDS));
    setReply((r) => ({ text: t, glosses: res.glosses || [], runId: r.runId + 1 }));
  }

  useEffect(() => {
    localStorage.setItem(STORE, JSON.stringify(messages));
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // Called by the recogniser for every detected sign (right away, maybe as a guess or "…").
  function onSign(sign) {
    setWords((w) => [...w, sign]);
  }

  // The LLM's answer for a sign shown earlier: update its chip, or remove it (null).
  function onSignUpdate(id, patch) {
    setWords((w) => (patch ? w.map((x) => (x.id === id ? { ...x, ...patch } : x)) : w.filter((x) => x.id !== id)));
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
    onSignUpdate,
    onSample: setSample,
  });

  // RAG knowledge base: ~770 ISL signs from notation files ship with the app. Words they don't
  // cover (plus the avatar's words) are described by the AI once, in the background, the first
  // time the camera is used (skipped if client/src/data/isl-kb-ai.json was committed).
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
          setAiNote('AI could not add common words (check FEATHERLESS_API_KEY). The built-in ISL signs still work.');
          return;
        }
      }
      markAiVocabularyDone();
      setAiNote(`AI added ${done} common words. Recording a sign makes it more accurate.`);
    })();
  }, [cameraOn, recording]);

  // After a pause in signing, ask the LLM for a sentence.
  useEffect(() => {
    if (!words.length || reader.pending) return; // wait until every sign has been read
    const t = setTimeout(async () => {
      // Only signs the recogniser is sure about. If too many were unsure, don't guess a sentence.
      const known = words.filter((w) => w.word && w.confidence >= SURE);
      if (!known.length || known.length < words.length / 2) return couldNotDetect();
      const res = await api.glossToText(
        known.map((w) => w.word),
        known.map((w) => w.alternatives || []),
      );
      // The LLM says the words don't fit together (likely misread): ask to sign again, say nothing aloud.
      if (res.makesSense === false || !res.sentence) return couldNotDetect();
      if (autoSpeak) return confirmSigned(res.sentence); // straight to voice + caption
      setSentence(res.sentence);
      setAlternatives(res.alternatives || []);
    }, PAUSE_MS);
    return () => clearTimeout(t);
  }, [words, reader.pending, autoSpeak]);

  const add = (who, msg) => setMessages((m) => [...m, { who, text: msg, at: Date.now() }]);

  function couldNotDetect() {
    setWords([]);
    setSentence('');
    setAlternatives([]);
    setRetry(RETRY_MSG);
  }

  // Hide the message as soon as the person starts signing again.
  useEffect(() => {
    if (words.length) setRetry('');
  }, [words.length]);

  function confirmSigned(finalText = sentence) {
    const clean = finalText.trim();
    if (!clean) return;
    speak(clean);
    add('signed', clean);
    setWords([]);
    if (finalText === sentence) setSentence(''); // keep anything typed meanwhile
    setAlternatives([]);
  }

  // A reply from the hearing person: add it to the conversation and sign it on the avatar.
  function addSpoken(t) {
    add('spoken', t);
    signReply(t);
  }

  function sendSpoken(e) {
    e?.preventDefault();
    if (!text.trim()) return;
    addSpoken(text.trim());
    setText('');
  }

  function toggleMic() {
    if (listening) return stopRef.current?.();
    setNotice('');
    setListening(true);
    stopRef.current = listen({
      onResult: (t, isFinal) => {
        if (isFinal) {
          addSpoken(t);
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

  const scored = words.filter((w) => w.word);
  const avg = scored.length ? Math.round((scored.reduce((s, w) => s + w.confidence, 0) / scored.length) * 100) : null;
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

        <Camera on={cameraOn} onToggle={setCameraOn} videoRef={videoRef} canvasRef={canvasRef} status={reader.status} tour="camera" />

        {reader.error && <p className="hint camera-note" role="alert" style={{ color: 'var(--sos)' }}>{reader.error}</p>}
        {aiNote && !recording && <p className="hint camera-note">{aiNote}</p>}
        {canRecord && !recording && reader.description && (
          <p className="hint camera-note">Last sign: {reader.description}</p>
        )}

        {recording && (
          <RecordPanel sample={sample} onDiscard={() => setSample(null)} dictionary={dictionary} onChange={setDictionary} />
        )}

        <div className="live" hidden={recording} data-tour="sentence">
          <div className="live-words" aria-live="polite">
            {/* Chips appear as soon as a sign ends; "…" or a greyed guess is updated when the LLM answers. */}
            {words.map((w, i) => (
              <span
                key={w.id ?? i}
                className={w.confidence < 0.6 ? 'gloss pending' : 'gloss'}
                aria-label={w.word ? undefined : 'Reading sign'}
                title={w.provisional ? 'Checking…' : undefined}
              >
                {w.word || '…'}
                {w.word && w.provisional ? '?' : ''}
              </span>
            ))}
            {!words.length && <span className="hint">Recognised signs appear here as words.</span>}
          </div>

          {/* Editable: fix the AI's sentence, or type your own, before it is spoken (Yash branch). */}
          <div className="sentence-edit">
            <label htmlFor="sentence">Sentence to speak</label>
            <input
              id="sentence"
              className="input"
              value={sentence}
              onChange={(e) => setSentence(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && confirmSigned()}
              placeholder="Your sentence appears here. Edit or type."
            />
          </div>
          {retry && !words.length && (
            <p className="live-retry" role="alert">{retry}</p>
          )}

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
                <button className="btn btn-ghost" onClick={() => onSign({ ...DEMO_SIGNS[words.length % DEMO_SIGNS.length], id: `demo-${Date.now()}` })}>
                  Add test sign
                </button>
              )}
              {(words.length > 0 || sentence) && (
                <button className="btn btn-ghost" onClick={() => { setWords([]); setSentence(''); }}>Clear</button>
              )}
              <label className="auto-speak">
                <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
                Speak automatically
              </label>
              <button className="btn btn-signed" disabled={!sentence.trim()} onClick={() => confirmSigned()}>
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

        <div className="talk-avatar" data-tour="avatar">
          <Avatar glosses={reply.glosses} runId={reply.runId} caption={false} onSign={(s) => setSigningUnit(s ? s.unit : -1)} />
          <div className="reply-caption" aria-live="polite">
            {reply.text ? (
              <>
                <p className="reply-text">
                  <strong>Hearing person:</strong> “{reply.text}”
                </p>
                <div className="reply-glosses">
                  <span className="reply-label">Avatar signing:</span>
                  {units.map((g, i) => (
                    <span key={`${g}-${i}`} className={`gloss spoken ${i === signingUnit ? 'now' : ''}`} aria-current={i === signingUnit || undefined}>
                      {g.replace(/_/g, ' ')}
                    </span>
                  ))}
                  <button className="msg-action" onClick={() => setReply((r) => ({ ...r, runId: r.runId + 1 }))}>
                    Replay
                  </button>
                </div>
              </>
            ) : (
              <p className="reply-text hint">The hearing person's replies are signed here.</p>
            )}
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
                <button className="msg-action" onClick={() => signReply(m.text)}>
                  Sign again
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
