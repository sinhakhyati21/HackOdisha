import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const HAND_SIGNS = [
  {
    id: 'palm',
    paths: (
      <>
        <path d="M18 11V6a2 2 0 0 0-4 0v4" />
        <path d="M14 10V4a2 2 0 0 0-4 0v6" />
        <path d="M10 10.5V5a2 2 0 0 0-4 0v9" />
        <path d="M6 14v-1a2 2 0 0 0-4 0v2a8 8 0 0 0 8 8h2a6 6 0 0 0 6-6v-6a2 2 0 0 0-4 0" />
      </>
    ),
  },
  {
    id: 'peace',
    paths: (
      <>
        <path d="M9 12V4.5a1.75 1.75 0 0 1 3.5 0V12" />
        <path d="M12.5 11.5V5.5a1.75 1.75 0 0 1 3.5 0v6.5" />
        <path d="M16 12a1.75 1.75 0 0 1 3.5 0v2.5A6.5 6.5 0 0 1 13 21h-1.5A5.5 5.5 0 0 1 6 15.5v-2a1.75 1.75 0 0 1 3.5 0" />
        <path d="M6.5 13.5 9.5 14" />
      </>
    ),
  },
  {
    id: 'ily',
    paths: (
      <>
        <path d="M8.5 12V4.5a1.6 1.6 0 0 1 3.2 0V11" />
        <path d="M11.7 11.5a1.5 1.5 0 0 1 3 0v1" />
        <path d="M14.7 12.5a1.5 1.5 0 0 1 3 0v-6a1.6 1.6 0 0 1 3.1 0v8.5A6.5 6.5 0 0 1 14.3 21H12a5.5 5.5 0 0 1-5-3.2L4.2 12.5a1.6 1.6 0 0 1 2.8-1.5l1.5 2.5" />
      </>
    ),
  },
  {
    id: 'ok',
    paths: (
      <>
        <circle cx="8.5" cy="12" r="3.2" />
        <path d="M11.5 10.5 13 4.5a1.6 1.6 0 0 1 3.1.8L14.8 11" />
        <path d="M15 11.5 17 5.5a1.6 1.6 0 0 1 3 1l-1.8 6" />
        <path d="M18.2 12.5a1.6 1.6 0 0 1 2.8 1.2l-1.2 4A6 6 0 0 1 14 21.5h-2a5 5 0 0 1-5-5v-2.2" />
      </>
    ),
  },
];

// Dynamic rolling hand-sign logo in a terracotta tile (quick roll on load + every 7 seconds).
export default function Logo() {
  const [signIdx, setSignIdx] = useState(0);

  useEffect(() => {
    let stepTimers = [];

    const triggerQuickRoll = () => {
      const sequence = [1, 2, 3, 0];
      stepTimers.forEach(clearTimeout);
      stepTimers = sequence.map((idx, i) =>
        setTimeout(() => setSignIdx(idx), (i + 1) * 480)
      );
    };

    const initTimer = setTimeout(triggerQuickRoll, 250);
    const loopTimer = setInterval(triggerQuickRoll, 7000);

    return () => {
      clearTimeout(initTimer);
      clearInterval(loopTimer);
      stepTimers.forEach(clearTimeout);
    };
  }, []);

  const current = HAND_SIGNS[signIdx];

  return (
    <span className="brand-mark" aria-hidden="true" style={{ overflow: 'hidden' }}>
      <AnimatePresence mode="wait">
        <motion.svg
          key={current.id}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ y: 14, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -14, opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        >
          {current.paths}
        </motion.svg>
      </AnimatePresence>
    </span>
  );
}
