import { useCallback, useEffect, useRef, useState } from 'react';
import { go } from '../lib/router.js';

// Guided spotlight tour (idea and wording from the Yash branch). Each step names the page it
// lives on and the element to light up ([data-tour="…"]); the tour opens that page first.
const STEPS = [
  {
    path: null, // any page
    target: 'brand',
    title: 'Welcome to Sanket (ସଂକେତ)',
    body: 'A two-way translator so a deaf person and a hearing person can talk on one screen: Indian Sign Language in, speech out, and speech back into sign.',
  },
  {
    path: '/talk',
    target: 'camera',
    title: 'The deaf user signs here',
    body: 'Turn on the camera. MediaPipe tracks both hands and the body in the browser, works out where each sign starts and ends, and the AI recognises the word.',
  },
  {
    path: '/talk',
    target: 'sentence',
    title: 'Words become a sentence',
    body: 'Recognised signs appear as words, and the AI turns them into a natural sentence. You can correct it, or type your own, before it is spoken aloud.',
  },
  {
    path: '/talk',
    target: 'avatar',
    title: 'The hearing person replies',
    body: 'Type or speak a reply. It is put into ISL word order and the 3D avatar signs it right here, highlighting each word as it goes. Unknown words are fingerspelled.',
  },
  {
    path: '/sign',
    target: 'text-to-sign',
    title: 'Text to sign',
    body: 'Turn any sentence or announcement into ISL, with slower playback and replay. The AI can also design signs for words the avatar does not know.',
  },
  {
    path: '/phrases',
    target: 'phrases',
    title: 'Ready-made phrases',
    body: 'One-tap phrases for the hospital, bank, station and more: shown full screen and spoken aloud.',
  },
  {
    path: null,
    target: 'emergency',
    title: 'Emergency',
    body: 'Always one tap away: urgent messages shown large and spoken immediately.',
  },
];

const PAD = 8; // space around the lit-up element

export default function Tour({ open, onClose, path }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState(null);
  const cardRef = useRef(null);
  const s = STEPS[step];

  // Find the element for this step (after its page has rendered) and keep its box up to date.
  const measure = useCallback(() => {
    const el = document.querySelector(`[data-tour="${s.target}"]`);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
    return true;
  }, [s.target]);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (s.path && s.path !== path) {
      setRect(null);
      go(s.path);
      return; // runs again once the route has changed
    }
    let tries = 0;
    let timer;
    const find = () => {
      const el = document.querySelector(`[data-tour="${s.target}"]`);
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        timer = setTimeout(measure, 350); // after the scroll
      } else if (tries++ < 20) timer = setTimeout(find, 100);
    };
    find();
    const update = () => measure();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, step, path, s.path, s.target, measure]);

  useEffect(() => {
    if (!open) return;
    cardRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStep((n) => Math.min(n + 1, STEPS.length - 1));
      if (e.key === 'ArrowLeft') setStep((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const last = step === STEPS.length - 1;

  // Put the card below the lit-up element, or above it if there is no room.
  const cardStyle = {};
  if (rect) {
    const below = rect.top + rect.height + 16;
    const fitsBelow = below + 240 < window.innerHeight;
    cardStyle.top = fitsBelow ? below : Math.max(16, rect.top - 256);
    cardStyle.left = Math.min(Math.max(16, rect.left), window.innerWidth - 400);
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {rect ? <div className="tour-spot" style={rect} /> : <div className="tour-dim" />}
      <div className="tour-card" ref={cardRef} tabIndex={-1} style={cardStyle}>
        <div className="tour-count">
          Step {step + 1} of {STEPS.length}
        </div>
        <h2 id="tour-title">{s.title}</h2>
        <p>{s.body}</p>
        <div className="tour-dots" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={i === step ? 'on' : ''} />
          ))}
        </div>
        <div className="tour-actions">
          <button className="btn btn-ghost" onClick={onClose}>
            Skip tour
          </button>
          <div className="row">
            <button className="btn" disabled={step === 0} onClick={() => setStep((n) => n - 1)}>
              Back
            </button>
            <button className="btn btn-signed" onClick={() => (last ? onClose() : setStep((n) => n + 1))}>
              {last ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
