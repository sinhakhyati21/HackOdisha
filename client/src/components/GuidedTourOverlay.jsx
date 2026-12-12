import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';

const TOUR_STEPS = [
  {
    selector: '[data-tour="brand"]',
    tab: 'talk',
    title: 'Welcome to Sanket (ସଂକେତ)',
    description:
      'Sanket is a two-way Live ISL ↔ Speech Translator built for HackOdisha 2026 so a Deaf person and a hearing person can talk on one screen in real time.',
  },
  {
    selector: '[data-tour="deaf-camera"]',
    tab: 'talk',
    title: 'Deaf User: Live Sign Tracking',
    description:
      'Toggle the camera for @mediapipe/tasks-vision 27-point hand tracking and motion segmentation, or use "Add test sign" below to demo without a camera.',
  },
  {
    selector: '[data-tour="deaf-confirm"]',
    tab: 'talk',
    title: 'Recognized Words & Confirm & Speak',
    description:
      'Recognized ISL glosses form an editable sentence here. Nothing is spoken aloud until you review it and tap "Confirm & Speak".',
  },
  {
    selector: '[data-tour="hearing-avatar"]',
    tab: 'talk',
    title: 'Hearing User: Speech → 3D Sign Avatar',
    description:
      'Type or speak in English, Hindi, or Odia. Sanket converts it to ISL word order and animates the Three.js 3D avatar (with letter-by-letter fingerspelling fallback).',
  },
  {
    selector: '[data-tour="text-to-sign"]',
    tab: 'sign',
    title: 'Text to Sign Studio',
    description:
      'Translate any sentence or announcement into ISL glosses and watch the 3D avatar sign it with 0.5x slower playback and Replay controls.',
  },
  {
    selector: '[data-tour="phrases-grid"]',
    tab: 'phrases',
    title: '100% Offline Quick Phrases',
    description:
      'One-tap reliable phrases grouped by Hospital, Bank, Railway Station, and Police Station—with Odia translations and instant speech even without internet.',
  },
  {
    selector: '[data-tour="emergency-btn"]',
    tab: 'talk',
    title: 'Emergency & QR Communication Card',
    description:
      'Trigger instant emergency speech alerts or generate a QR Communication Card. Your emergency contact number is off by default for privacy.',
  },
];

export default function GuidedTourOverlay({
  open,
  onClose,
  activeTab,
  onSelectTab,
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState(null);

  const step = TOUR_STEPS[stepIdx];

  // Reset to step 0 when opened
  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  // Switch tab if needed, scroll target into view, and measure bounding box
  useEffect(() => {
    if (!open || !step) return;

    if (step.tab && activeTab !== step.tab) {
      onSelectTab(step.tab);
    }

    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const el = document.querySelector(step.selector);
      if (!el) {
        setRect(null);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    };

    const timer = setTimeout(measure, step.tab !== activeTab ? 260 : 60);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIdx, activeTab]);

  // Keyboard navigation (Esc, Left, Right)
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') {
        if (stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
        else onClose();
      } else if (e.key === 'ArrowLeft') {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, onClose]);

  if (!open) return null;

  const pad = 8;
  const spot = rect
    ? {
        top: Math.max(4, rect.top - pad),
        left: Math.max(4, rect.left - pad),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;

  // Position popover cleanly below or above the spotlight, clamped within viewport
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const popoverWidth = Math.min(370, vw - 24);

  let popTop = vh / 2 - 110;
  let popLeft = vw / 2 - popoverWidth / 2;

  if (spot) {
    const spaceBelow = vh - (spot.top + spot.height);
    const spaceAbove = spot.top;
    if (spaceBelow >= 220) {
      popTop = spot.top + spot.height + 14;
    } else if (spaceAbove >= 220) {
      popTop = Math.max(12, spot.top - 210);
    } else {
      popTop = Math.min(vh - 230, Math.max(12, spot.top + 14));
    }
    popLeft = Math.min(vw - popoverWidth - 12, Math.max(12, spot.left));
  }

  return (
    <AnimatePresence>
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 90, pointerEvents: 'auto' }}
        role="dialog"
        aria-modal="true"
        aria-label="Sanket Interactive Tour"
      >
        {/* Dimmed backdrop with smooth spotlight cutout */}
        {spot ? (
          <motion.div
            initial={false}
            animate={{
              top: spot.top,
              left: spot.left,
              width: spot.width,
              height: spot.height,
            }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            style={{
              position: 'fixed',
              borderRadius: 12,
              boxShadow: '0 0 0 9999px rgba(24, 21, 17, 0.58)',
              border: '2.5px solid var(--terracotta)',
              pointerEvents: 'none',
            }}
          />
        ) : (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(24, 21, 17, 0.58)',
              pointerEvents: 'none',
            }}
          />
        )}

        {/* Click outside backdrop to close */}
        <div
          onClick={onClose}
          style={{ position: 'fixed', inset: 0, zIndex: -1 }}
          aria-hidden="true"
        />

        {/* Popover Card */}
        <motion.div
          key={step.selector}
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          style={{
            position: 'fixed',
            top: popTop,
            left: popLeft,
            width: popoverWidth,
            background: '#fff',
            borderRadius: 14,
            border: '1px solid var(--border)',
            borderTop: '4px solid var(--terracotta)',
            boxShadow: '0 18px 40px rgba(0,0,0,0.22)',
            padding: 18,
            zIndex: 95,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.78rem',
                fontWeight: 600,
                color: 'var(--teal)',
                background: 'var(--teal-soft)',
                padding: '3px 10px',
                borderRadius: 999,
              }}
            >
              <Compass size={13} />
              Step {stepIdx + 1} of {TOUR_STEPS.length}
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close tour"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 4,
              }}
            >
              <X size={18} />
            </button>
          </div>

          <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {step.title}
          </h3>
          <p style={{ margin: '0 0 14px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {step.description}
          </p>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              disabled={stepIdx === 0}
            >
              <ArrowLeft size={14} />
              Back
            </button>

            <div style={{ display: 'flex', gap: 4 }}>
              {TOUR_STEPS.map((s, i) => (
                <span
                  key={s.selector}
                  style={{
                    width: i === stepIdx ? 16 : 6,
                    height: 6,
                    borderRadius: 999,
                    background: i === stepIdx ? 'var(--terracotta)' : 'var(--border-strong)',
                    transition: 'all 0.2s ease',
                  }}
                />
              ))}
            </div>

            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                stepIdx < TOUR_STEPS.length - 1 ? setStepIdx((i) => i + 1) : onClose()
              }
            >
              {stepIdx < TOUR_STEPS.length - 1 ? (
                <>
                  Next
                  <ArrowRight size={14} />
                </>
              ) : (
                <>
                  <Check size={14} />
                  Done
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
