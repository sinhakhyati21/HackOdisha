import { useEffect, useState } from 'react';

// Placeholder for the 3D signing avatar (Three.js, from Sign-Kit).
// Contract: plays `glosses` one by one whenever `runId` changes. Swap the <svg> for the 3D canvas.
const WORD_MS = 1100;

export default function Avatar({ glosses, runId, speed = 1 }) {
  const [index, setIndex] = useState(-1);

  useEffect(() => {
    if (!runId || !glosses.length) return;
    let i = 0;
    setIndex(0);
    const t = setInterval(() => {
      i += 1;
      if (i >= glosses.length) {
        clearInterval(t);
        setTimeout(() => setIndex(-1), WORD_MS / speed);
      } else setIndex(i);
    }, WORD_MS / speed);
    return () => clearInterval(t);
  }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stage-view" aria-live="polite">
      <span className="stage-note">3D avatar</span>
      <svg className="stage-figure" viewBox="0 0 200 220" aria-hidden="true">
        <circle cx="100" cy="52" r="30" fill="#c5ced9" />
        <path d="M40 220c0-48 27-84 60-84s60 36 60 84z" fill="#c5ced9" />
        <g className={index >= 0 ? 'hands signing' : 'hands'}>
          <circle cx={index >= 0 ? (index % 2 ? 62 : 70) : 66} cy={index >= 0 ? 128 : 190} r="13" fill="#0b6e69" />
          <circle cx={index >= 0 ? (index % 2 ? 136 : 128) : 134} cy={index >= 0 ? (index % 2 ? 118 : 134) : 190} r="13" fill="#0b6e69" />
        </g>
      </svg>
      {index >= 0 && <span className="stage-word">{glosses[index]}</span>}
    </div>
  );
}
