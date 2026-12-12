import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Volume2, WifiOff } from 'lucide-react';
import { PHRASE_GROUPS } from '../data/islData.js';
import { speak } from '../lib/speech.js';

// Quick phrases (Yash branch): tap to speak aloud and add it to the conversation; the avatar signs it there.
export default function PhrasesView({ onSendToConversation }) {
  const [selectedGroup, setSelectedGroup] = useState('hospital');
  const [lastSpoken, setLastSpoken] = useState('');

  const activeGroup = PHRASE_GROUPS.find((g) => g.id === selectedGroup) || PHRASE_GROUPS[0];

  function handlePhraseClick(phrase) {
    setLastSpoken(phrase.text);
    speak(phrase.text);
    if (onSendToConversation) {
      onSendToConversation({
        sender: 'deaf',
        label: 'Quick Phrase',
        text: phrase.text,
        glosses: phrase.glosses,
      });
    }
  }

  return (
    <div className="section-card" data-tour="phrases-grid" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div>
          <h2 className="panel-title" style={{ marginBottom: 3 }}>
            Quick Phrases
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            One-tap phrases grouped by place. Tap a card to speak it aloud and add it to the conversation.
          </p>
        </div>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.75rem',
            padding: '4px 10px',
            borderRadius: 999,
            background: 'var(--teal-soft)',
            color: 'var(--teal)',
            fontWeight: 500,
          }}
        >
          <WifiOff size={13} />
          Works offline
        </span>
      </div>

      {/* Category Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {PHRASE_GROUPS.map((grp) => (
          <button
            key={grp.id}
            type="button"
            className={`btn ${selectedGroup === grp.id ? 'btn-primary' : ''}`}
            onClick={() => setSelectedGroup(grp.id)}
          >
            {grp.label}
          </button>
        ))}
      </div>

      {/* Phrase Cards Grid */}
      <div className="phrases-grid">
        {activeGroup.phrases.map((p) => {
          const isJustSpoken = lastSpoken === p.text;
          return (
            <motion.button
              key={p.text}
              type="button"
              className="phrase-btn"
              whileTap={{ scale: 0.985 }}
              onClick={() => handlePhraseClick(p)}
              style={isJustSpoken ? { borderColor: 'var(--teal)', background: 'var(--teal-soft)' } : undefined}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                  {p.text}
                </span>
                {isJustSpoken ? (
                  <Check size={16} color="var(--teal)" style={{ flexShrink: 0 }} />
                ) : (
                  <Volume2 size={16} color="#c44d34" style={{ flexShrink: 0 }} />
                )}
              </div>
              {p.odia && (
                <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', fontFamily: 'Noto Sans Oriya, sans-serif' }}>
                  {p.odia}
                </span>
              )}
              <div className="gloss-row" style={{ marginTop: 2 }}>
                {p.glosses.map((g, i) => (
                  <span key={`${g}-${i}`} className="gloss-chip" style={{ fontSize: '0.74rem', padding: '2px 6px' }}>
                    {g}
                  </span>
                ))}
              </div>
            </motion.button>
          );
        })}
      </div>

      {lastSpoken && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 8,
            background: 'var(--bg-stage)',
            border: '1px solid var(--border)',
            fontSize: '0.82rem',
            color: 'var(--text-secondary)',
          }}
        >
          <strong>Last spoken:</strong> “{lastSpoken}”
        </div>
      )}
    </div>
  );
}
