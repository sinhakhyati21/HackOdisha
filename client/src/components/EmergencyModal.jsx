import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldAlert, Volume2, X } from 'lucide-react';
import { EMERGENCY_PHRASES } from '../data/islData.js';
import { speak } from '../lib/speech.js';

// Emergency quick actions (Yash branch). The QR communication card is left out: PLAN.md lists it under "Cut".
// Tapping a phrase speaks it and shows it large, so it can also be shown to someone.
export default function EmergencyModal({ open, onClose }) {
  const [shown, setShown] = useState('');

  useEffect(() => {
    if (!open) return;
    setShown('');
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  function say(text) {
    setShown(text);
    speak(text);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Emergency quick actions"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            className="modal-card"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <div className="modal-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--terracotta)' }}>
                <ShieldAlert size={18} />
                <strong style={{ fontSize: '0.96rem' }}>Emergency Quick Actions</strong>
              </div>
              <button type="button" onClick={onClose} className="icon-btn" aria-label="Close emergency modal" autoFocus>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Tap a message to speak it aloud and show it in large text.
              </p>
              <div className="emergency-grid">
                {EMERGENCY_PHRASES.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="phrase-btn"
                    style={{ borderColor: shown === p.text ? 'var(--red)' : undefined }}
                    onClick={() => say(p.text)}
                  >
                    <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--terracotta)' }}>{p.label}</span>
                    <span style={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-primary)' }}>{p.text}</span>
                  </button>
                ))}
              </div>

              <AnimatePresence>
                {shown && (
                  <motion.div
                    className="emergency-shown"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    aria-live="assertive"
                  >
                    <span>{shown}</span>
                    <button type="button" className="btn btn-sm" onClick={() => speak(shown)}>
                      <Volume2 size={13} />
                      Speak again
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
