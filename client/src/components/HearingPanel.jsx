import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookmarkCheck,
  Gauge,
  Keyboard,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api, speakText } from '../services/api.js';
import SignAvatar3D from './SignAvatar3D.jsx';

export default function HearingPanel({
  messages,
  onAddMessage,
  onSaveChat,
  onClearChat,
  savedNotice,
  activeGlosses,
  onSetActiveGlosses,
}) {
  const [inputText, setInputText] = useState('');
  const [lang, setLang] = useState('en');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const [speed, setSpeed] = useState(1);
  const [replayKey, setReplayKey] = useState(0);
  const [activeGlossIndex, setActiveGlossIndex] = useState(-1);
  const [showThread, setShowThread] = useState(false);

  const recognitionRef = useRef(null);

  const latestHearingMsg =
    [...messages].reverse().find((m) => m.sender === 'hearing')?.text ||
    'Mu bhala achhi, dhanyabada! (I am doing well, thank you!)';

  async function handleSendText(textToSend) {
    const clean = (textToSend ?? inputText).trim();
    if (!clean) return;
    setInputText('');

    const { glosses } = await api.textToGloss(clean, lang);
    onSetActiveGlosses(glosses);
    setReplayKey((k) => k + 1);

    onAddMessage({
      sender: 'hearing',
      label: 'Spoken by Hearing User',
      text: clean,
      glosses,
    });
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    handleSendText(inputText);
  }

  function handleToggleMic() {
    setMicError('');
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setMicError('Speech recognition is supported in Chrome/Edge. Please type your response.');
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.lang = lang === 'hi' ? 'hi-IN' : lang === 'or' ? 'or-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => setListening(true);
      rec.onend = () => setListening(false);
      rec.onerror = (ev) => {
        setListening(false);
        setMicError(
          ev.error === 'not-allowed'
            ? 'Microphone permission denied. Please allow mic access or type below.'
            : 'Could not capture voice. Try again or type below.'
        );
      };
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          handleSendText(transcript.trim());
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setMicError('Unable to start microphone.');
    }
  }

  function handleReplayMessage(msg) {
    if (msg.glosses && msg.glosses.length > 0) {
      onSetActiveGlosses(msg.glosses);
      setReplayKey((k) => k + 1);
    } else {
      api.textToGloss(msg.text, lang).then(({ glosses }) => {
        onSetActiveGlosses(glosses);
        setReplayKey((k) => k + 1);
      });
    }
  }

  return (
    <section className="panel-card teal-top" aria-label="Hearing User Speech to 3D Sign Avatar">
      <div className="panel-header">
        <h2 className="panel-title">Hearing User: Speech → 3D Sign Avatar</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
            title="Toggle slower 0.5x avatar signing speed"
          >
            <Gauge size={13} />
            {speed === 0.5 ? '0.5x' : '1x'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setReplayKey((k) => k + 1)}
            disabled={activeGlosses.length === 0}
            title="Replay current sign sequence"
          >
            <RotateCcw size={13} />
            Replay
          </button>
        </div>
      </div>

      <div className="panel-subbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>Conversation · Live 3D Avatar</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowThread((v) => !v)}
            style={{
              background: showThread ? 'var(--teal-soft)' : '#fff',
              borderColor: showThread ? 'var(--teal)' : 'var(--border)',
              color: showThread ? 'var(--teal)' : 'var(--text-secondary)',
            }}
          >
            <MessageSquare size={12} />
            Thread ({messages.length})
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" className="btn btn-sm" onClick={onSaveChat}>
            {savedNotice ? <BookmarkCheck size={13} color="#16a34a" /> : <Save size={13} />}
            {savedNotice ? 'Saved!' : 'Save Chat'}
          </button>
          <button type="button" className="btn btn-sm" onClick={onClearChat}>
            <Trash2 size={13} />
            Clear
          </button>
        </div>
      </div>

      <div className="panel-body">
        <div className="viewport-box avatar-stage" data-tour="hearing-avatar">
          <SignAvatar3D
            glosses={activeGlosses}
            speed={speed}
            replayKey={replayKey}
            onActiveStepChange={(idx) => setActiveGlossIndex(idx)}
          />

          {/* Floating Hearing Caption + Avatar Signing Glosses */}
          <div className="floating-pill">
            <div style={{ marginBottom: 4, lineHeight: 1.35 }}>
              <strong style={{ color: 'var(--text-primary)' }}>Hearing User: </strong>
              <span style={{ color: 'var(--text-secondary)' }}>“{latestHearingMsg}”</span>
            </div>
            <div className="gloss-row">
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                Avatar signing:
              </span>
              {activeGlosses.length === 0 ? (
                <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Idle</span>
              ) : (
                activeGlosses.map((g, idx) => (
                  <span key={`${g}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span className={`gloss-chip ${activeGlossIndex === idx ? 'active' : ''}`}>
                      [{g}]
                    </span>
                    {idx < activeGlosses.length - 1 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Optional Expandable Two-Way Conversation Thread */}
        <AnimatePresence initial={false}>
          {showThread && (
            <motion.div
              className="chat-thread"
              aria-label="Conversation history"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {messages.length === 0 ? (
                <span style={{ fontSize: '0.86rem', color: 'var(--text-muted)', textAlign: 'center', padding: 8 }}>
                  No messages yet. Sign or type to start talking.
                </span>
              ) : (
                messages.map((m) => (
                  <motion.div
                    key={m.id}
                    className={`chat-item ${m.sender}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                  >
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                        {m.label}
                      </div>
                      <div>{m.text}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 8px' }}
                        onClick={() => speakText(m.text, 'en')}
                        title="Replay speech"
                      >
                        <Volume2 size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 8px' }}
                        onClick={() => handleReplayMessage(m)}
                        title="Sign on 3D avatar"
                      >
                        Sign
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {micError && (
          <div style={{ fontSize: '0.75rem', color: 'var(--terracotta)', padding: '2px 4px' }}>
            {micError}
          </div>
        )}

        {/* Input + Send + Speak Bar */}
        <form className="input-bar" onSubmit={handleFormSubmit}>
          <div className="text-input-wrap">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type a response..."
              aria-label="Type a response for the 3D avatar to sign"
            />
            <Keyboard size={15} color="#8a8275" />
          </div>

          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            aria-label="Speech language"
            title="Speech language (English / Hindi / Odia)"
            style={{
              height: 36,
              padding: '0 8px',
              borderRadius: 8,
              border: '1px solid var(--border-strong)',
              background: '#fff',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
            }}
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="or">OR</option>
          </select>

          <button type="submit" className="btn btn-primary" style={{ height: 36, padding: '0 16px' }}>
            Send
          </button>

          <button
            type="button"
            className={`btn ${listening ? 'btn-teal' : ''}`}
            onClick={handleToggleMic}
            style={{ height: 36 }}
          >
            {listening ? (
              <motion.span
                animate={{ scale: [1, 1.25, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
                style={{ display: 'inline-flex' }}
              >
                <MicOff size={15} />
              </motion.span>
            ) : (
              <Mic size={15} />
            )}
            {listening ? 'Listening…' : 'Speak'}
          </button>
        </form>
      </div>
    </section>
  );
}
