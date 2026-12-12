import { useEffect, useState } from 'react';
import { HAND_SIGNS } from './HandSigns.jsx';

// Full-screen loading card with a rolling hand sign (Yash branch). Shown briefly on first load
// and when switching pages. `run` changes each time it should play; it hides itself after `ms`.
export default function LoadingScreen({ run, ms = 1200 }) {
  const [visible, setVisible] = useState(true);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setVisible(true);
    setIdx(0);
    // Fewer signs for a quick switch, more for the first load (~350 ms each).
    const seq = ms <= 850 ? [3, 0] : [1, 2, 3, 0];
    const step = Math.max(240, Math.floor(ms / (seq.length + 1)));
    const timers = seq.map((i, n) => setTimeout(() => setIdx(i), (n + 1) * step));
    timers.push(setTimeout(() => setVisible(false), ms));
    return () => timers.forEach(clearTimeout);
  }, [run, ms]);

  if (!visible) return null;
  const { id, Icon } = HAND_SIGNS[idx];
  return (
    <div className="loading-screen" role="status" aria-label="Loading Sanket">
      <div className="loading-card">
        <div className="loading-tile">
          <span key={id} className="sign-roll sign-roll-big">
            <Icon size={64} />
          </span>
        </div>
        <div className="loading-name">
          <span className="brand-odia" lang="or">ସଂକେତ</span>
          <span className="brand-name">Sanket</span>
        </div>
        <div className="loading-bar" style={{ animationDuration: `${ms}ms` }} />
      </div>
    </div>
  );
}
