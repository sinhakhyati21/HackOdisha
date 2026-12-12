import { useEffect, useState } from 'react';
import { HAND_SIGNS } from './HandSigns.jsx';

// Terracotta tile whose hand sign rolls through palm → peace → I-love-you → OK and back,
// once on load and then every 10 seconds (Yash branch). Still for people who prefer reduced motion.
export default function Logo() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let steps = [];
    const roll = () => {
      steps.forEach(clearTimeout);
      steps = [1, 2, 3, 0].map((i, n) => setTimeout(() => setIdx(i), (n + 1) * 420));
    };
    const first = setTimeout(roll, 250);
    const loop = setInterval(roll, 10000);
    return () => {
      clearTimeout(first);
      clearInterval(loop);
      steps.forEach(clearTimeout);
    };
  }, []);

  const { id, Icon } = HAND_SIGNS[idx];
  return (
    <span className="brand-mark" aria-hidden="true">
      <span key={id} className="sign-roll">
        <Icon size={24} />
      </span>
    </span>
  );
}
