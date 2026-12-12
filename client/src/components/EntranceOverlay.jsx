// Entrance animation (intro.mp4) from the Yash branch, shown once per page load; Skip or click to unmute.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const TARGET_DURATION_SEC = 6.5;

export default function EntranceOverlay({ visible, onFinish }) {
  const videoRef = useRef(null);
  const [needsUnmuteTap, setNeedsUnmuteTap] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const fallbackTimer = setTimeout(() => {
      onFinish();
    }, 7600);
    return () => clearTimeout(fallbackTimer);
  }, [visible, onFinish]);

  function handleLoadedMetadata() {
    const v = videoRef.current;
    if (!v) return;
    if (v.duration && Number.isFinite(v.duration) && v.duration > 0) {
      v.playbackRate = Math.max(1.35, Math.min(1.85, v.duration / TARGET_DURATION_SEC));
    } else {
      v.playbackRate = 1.55;
    }

    // Attempt unmuted playback first so entrance audio plays automatically when allowed
    v.muted = false;
    v.play().catch(() => {
      // Browser blocked unmuted autoplay -> fall back to muted autoplay + unmute button
      v.muted = true;
      setNeedsUnmuteTap(true);
      v.play().catch(() => onFinish());
    });
  }

  function handleUnmute(e) {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.play().catch(() => {});
    setNeedsUnmuteTap(false);
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          onClick={needsUnmuteTap ? handleUnmute : undefined}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            display: 'grid',
            placeItems: 'center',
            padding: 20,
            backgroundColor: 'var(--bg-page)',
            backgroundImage:
              'radial-gradient(ellipse 80% 50% at 50% 45%, rgba(255, 251, 240, 0.78), transparent 72%), linear-gradient(to right, rgba(31, 29, 26, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(31, 29, 26, 0.055) 1px, transparent 1px)',
            backgroundSize: '100% 100%, 44px 44px, 44px 44px',
          }}
          aria-label="Sanket entrance animation"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 16,
              maxWidth: 460,
              width: '100%',
            }}
          >
            <div
              style={{
                width: '100%',
                borderRadius: 20,
                border: '3px solid var(--border)',
                boxShadow: '7px 7px 0 var(--border)',
                background: 'var(--bg-page)',
                overflow: 'hidden',
              }}
            >
              <video
                ref={videoRef}
                src="/intro.mp4"
                autoPlay
                playsInline
                preload="auto"
                onLoadedMetadata={handleLoadedMetadata}
                onEnded={onFinish}
                onError={onFinish}
                style={{
                  width: '100%',
                  display: 'block',
                  mixBlendMode: 'multiply',
                  filter: 'sepia(0.14) contrast(1.04) saturate(1.05)',
                }}
              />
            </div>

            <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 8 }}>
              <span
                style={{
                  fontFamily: "'Noto Sans Oriya', sans-serif",
                  fontSize: '1.2rem',
                  fontWeight: 700,
                  color: 'var(--terracotta)',
                }}
              >
                ସଂକେତ
              </span>
              <span
                style={{
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                  fontSize: '1.3rem',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  color: 'var(--text-primary)',
                }}
              >
                Sanket
              </span>
            </span>
          </motion.div>

          {/* Bottom-right controls: optional unmute + Skip */}
          <div
            style={{
              position: 'fixed',
              right: 24,
              bottom: 24,
              zIndex: 130,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            {needsUnmuteTap && (
              <button
                type="button"
                onClick={handleUnmute}
                className="btn"
                style={{
                  padding: '8px 14px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  border: '2px solid var(--border)',
                  boxShadow: '3px 3px 0 var(--border)',
                  background: 'var(--ochre-soft)',
                  borderRadius: 10,
                  cursor: 'pointer',
                }}
              >
                🔊 Sound on
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFinish();
              }}
              className="btn"
              style={{
                padding: '8px 16px',
                fontSize: '0.86rem',
                fontWeight: 700,
                border: '2px solid var(--border)',
                boxShadow: '3px 3px 0 var(--border)',
                background: 'var(--bg-surface)',
                borderRadius: 10,
                cursor: 'pointer',
              }}
            >
              Skip →
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
