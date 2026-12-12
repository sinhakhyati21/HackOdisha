import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  IlySign,
  OkHandSign,
  OpenPalmSign,
  PeaceSign,
} from './HandSignIcons.jsx';

const BUFFER_SIGNS = [
  { id: 'palm', Icon: OpenPalmSign },
  { id: 'peace', Icon: PeaceSign },
  { id: 'ily', Icon: IlySign },
  { id: 'ok', Icon: OkHandSign },
];

export default function LoadingBuffer({ visible, durationMs = 1200 }) {
  const [signIdx, setSignIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    setSignIdx(0);

    // Adapt how many hand signs are shown to the loading duration (~350ms per sign):
    // Fast load (<= 850ms): 2 signs; Medium (<= 1400ms): 3-4 signs; Slow (> 1400ms): more signs
    const seq =
      durationMs <= 850
        ? [3, 0]
        : durationMs <= 1400
          ? [1, 2, 3, 0]
          : [1, 2, 3, 1, 2, 0];

    const stepMs = Math.max(240, Math.floor(durationMs / (seq.length + 1)));

    const timers = seq.map((idx, i) =>
      setTimeout(() => {
        setSignIdx(idx);
      }, (i + 1) * stepMs)
    );

    return () => timers.forEach(clearTimeout);
  }, [visible, durationMs]);

  const CurrentSignIcon = BUFFER_SIGNS[signIdx].Icon;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            display: 'grid',
            placeItems: 'center',
            backgroundColor: 'var(--bg-page)',
            backgroundImage:
              'radial-gradient(ellipse 80% 50% at 50% 45%, rgba(255, 251, 240, 0.8), transparent 72%), linear-gradient(to right, rgba(31, 29, 26, 0.065) 1px, transparent 1px), linear-gradient(to bottom, rgba(31, 29, 26, 0.065) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 44px 44px, 44px 44px',
          }}
          aria-live="polite"
          aria-label="Loading Sanket"
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            <motion.div
              animate={{ scale: [1, 1.03, 1] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                width: 120,
                height: 120,
                borderRadius: 26,
                background: 'var(--terracotta-soft)',
                border: '3px solid var(--border)',
                boxShadow: '6px 6px 0 var(--border)',
                display: 'grid',
                placeItems: 'center',
                color: 'var(--terracotta)',
                overflow: 'hidden',
              }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={BUFFER_SIGNS[signIdx].id}
                  initial={{ y: 26, opacity: 0, scale: 0.9 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: -26, opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  style={{ display: 'grid', placeItems: 'center' }}
                >
                  <CurrentSignIcon size={64} />
                </motion.div>
              </AnimatePresence>
            </motion.div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 9 }}>
              <span
                style={{
                  fontFamily: 'Noto Sans Oriya, sans-serif',
                  fontSize: '1.35rem',
                  fontWeight: 700,
                  color: 'var(--terracotta)',
                }}
              >
                ସଂକେତ
              </span>
              <span
                style={{
                  fontFamily: 'Plus Jakarta Sans, sans-serif',
                  fontSize: '1.75rem',
                  fontWeight: 800,
                  letterSpacing: '-0.03em',
                  color: 'var(--text-primary)',
                }}
              >
                Sanket
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
