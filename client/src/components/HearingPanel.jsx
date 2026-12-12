import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookmarkCheck, Gauge, Keyboard, MessageSquare, Mic, MicOff, RotateCcw, Save, Trash2, Volume2 } from 'lucide-react';
import { api } from '../api.js';
import { listen, canListen, speak, languageOf } from '../lib/speech.js';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS
import { signUnits } from '../avatar/SignPlayer.js';
import Avatar from './Avatar.jsx';

// Hearing user: speech / text → 3D sign avatar. Layout from the Yash branch; the avatar is the
// Sign-Kit ybot (components/Avatar.jsx), voice goes through lib/speech.js (Gnani or the browser).
const LANGS = { en: 'en-IN', hi: 'hi-IN', or: 'or-IN' };

export default function HearingPanel({
  messages,
  onAddMessage,
  onSaveChat,
  onClearChat,
  savedNotice,
  activeGlosses,
  activeCaption,
  replayKey,
  onSignOnAvatar,
}) {
  const [inputText, setInputText] = useState('');
  const [lang, setLang] = useState('en');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const [speed, setSpeed] = useState(1);
  const [activeGlossIndex, setActiveGlossIndex] = useState(-1);
  const [showThread, setShowThread] = useState(false);
  const stopRef = useRef(null);

  // One chip per sign the avatar actually plays (I → ME, THANK YOU → THANK_YOU).
  const units = useMemo(() => signUnits(activeGlosses), [activeGlosses]);
  // Caption: what the avatar is signing (a reply, a replayed message or a quick phrase).
  const caption = activeCaption || { label: 'Hearing User', text: [...messages].reverse().find((m) => m.sender === 'hearing')?.text };

  async function handleSendText(textToSend) {
    const clean = (textToSend ?? inputText).trim();
    if (!clean) return;
    setInputText('');
    const { glosses } = await api.textToGloss(clean, Object.keys(WORDS));
    onSignOnAvatar(glosses, { label: 'Hearing User', text: clean });
    onAddMessage({ sender: 'hearing', label: 'Spoken by Hearing User', text: clean, glosses });
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    handleSendText(inputText);
  }

  function handleToggleMic() {
    setMicError('');
    if (listening) return stopRef.current?.();
    setListening(true);
    stopRef.current = listen({
      lang: LANGS[lang],
      onResult: (t, isFinal) => {
        if (isFinal) handleSendText(t);
        else setInputText(t);
      },
      onEnd: () => setListening(false),
      onError: (msg) => {
        setMicError(msg);
        setListening(false);
      },
    });
  }

  function handleReplayMessage(msg) {
    const cap = { label: msg.sender === 'hearing' ? 'Hearing User' : msg.label, text: msg.text };
    if (msg.glosses?.length) onSignOnAvatar(msg.glosses, cap);
    else api.textToGloss(msg.text, Object.keys(WORDS)).then(({ glosses }) => onSignOnAvatar(glosses, cap));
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
            onClick={() => onSignOnAvatar(activeGlosses)}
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
            className={`btn btn-sm thread-toggle ${showThread ? 'on' : ''}`}
            onClick={() => setShowThread((v) => !v)}
            aria-expanded={showThread}
          >
            <MessageSquare size={12} />
            Thread ({messages.length})
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" className="btn btn-sm" onClick={onSaveChat} disabled={!messages.length}>
            {savedNotice ? <BookmarkCheck size={13} color="#16a34a" /> : <Save size={13} />}
            {savedNotice ? 'Saved!' : 'Save Chat'}
          </button>
          <button type="button" className="btn btn-sm" onClick={onClearChat} disabled={!messages.length}>
            <Trash2 size={13} />
            Clear
          </button>
        </div>
      </div>

      <div className="panel-body">
        <div className="viewport-box avatar-stage" data-tour="hearing-avatar">
          <Avatar
            glosses={activeGlosses}
            runId={replayKey}
            speed={speed}
            caption={false}
            onSign={(s) => setActiveGlossIndex(s ? s.unit : -1)}
          />
          {/* Floating Hearing Caption + Avatar Signing Glosses */}
          <div className="floating-pill">
            <div style={{ marginBottom: 4, lineHeight: 1.35 }}>
              <strong style={{ color: 'var(--text-primary)' }}>{caption.label}: </strong>
              {caption.text ? (
                <span style={{ color: 'var(--text-secondary)' }}>“{caption.text}”</span>
              ) : (
                <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Type or speak a reply below</span>
              )}
            </div>
            <div className="gloss-row" aria-live="polite">
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Avatar signing:</span>
              {units.length === 0 ? (
                <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Idle</span>
              ) : (
                units.map((g, idx) => (
                  <span key={`${g}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span className={`gloss-chip ${activeGlossIndex === idx ? 'active' : ''}`} aria-current={activeGlossIndex === idx || undefined}>
                      [{g.replace(/_/g, ' ')}]
                    </span>
                    {idx < units.length - 1 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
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
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>{m.label}</div>
                      <div>{m.text}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button type="button" className="btn btn-sm" onClick={() => speak(m.text, languageOf(m.text))} title="Replay speech" aria-label="Replay speech">
                        <Volume2 size={13} />
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => handleReplayMessage(m)} title="Sign on 3D avatar">
                        Sign
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {micError && <div style={{ fontSize: '0.75rem', color: 'var(--terracotta)', padding: '2px 4px' }} role="alert">{micError}</div>}

        {/* Input + Send + Speak Bar */}
        <form className="input-bar" onSubmit={handleFormSubmit}>
          <div className="text-input-wrap">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={listening ? 'Listening…' : 'Type a response...'}
              aria-label="Type a response for the 3D avatar to sign"
            />
            <Keyboard size={15} color="#8a8275" />
          </div>

          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            aria-label="Speech language"
            title="Speech language (English / Hindi / Odia)"
            className="lang-select"
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="or">OR</option>
          </select>

          <button type="submit" className="btn btn-primary" style={{ height: 36, padding: '0 16px' }} disabled={!inputText.trim()}>
            Send
          </button>

          {canListen && (
            <button type="button" className={`btn ${listening ? 'btn-teal' : ''}`} onClick={handleToggleMic} style={{ height: 36 }}>
              {listening ? (
                <motion.span animate={{ scale: [1, 1.25, 1] }} transition={{ duration: 1, repeat: Infinity }} style={{ display: 'inline-flex' }}>
                  <MicOff size={15} />
                </motion.span>
              ) : (
                <Mic size={15} />
              )}
              {listening ? 'Listening…' : 'Speak'}
            </button>
          )}
        </form>
      </div>
    </section>
  );
}
