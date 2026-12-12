import { useEffect, useRef, useState } from 'react';
import { SignPlayer, planSigns } from '../avatar/SignPlayer.js';

// 3D signing avatar (Sign-Kit ybot). Plays `glosses` whenever `runId` changes.
// Words with their own animation (or one in `extra`, e.g. made by AI) are signed; other words are fingerspelled.
// onSign({ gloss, letter, ai, unit }) fires as each sign starts, and onSign(null) at the end.
// caption={false} hides the word shown on the stage (when the page shows its own).
export default function Avatar({ glosses, runId, speed = 1, extra, onSign, caption = true }) {
  const mountRef = useRef(null);
  const playerRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState('');
  const [now, setNow] = useState(null); // { gloss, letter }
  const onSignRef = useRef(onSign);
  onSignRef.current = onSign;

  useEffect(() => {
    const player = new SignPlayer(mountRef.current, {
      onReady: () => setStatus('ready'),
      onError: (msg) => {
        setError(msg);
        setStatus('error');
      },
      onSign: (sign) => {
        setNow(sign);
        onSignRef.current?.(sign);
      },
    });
    playerRef.current = player;
    return () => player.dispose();
  }, []);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    p.speed = 0.1 * speed;
    p.pauseMs = 450 / speed;
  }, [speed]);

  useEffect(() => {
    if (status !== 'ready' || !runId || !glosses.length) return;
    playerRef.current.play(planSigns(glosses, extra));
  }, [runId, status]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stage-view" aria-live="polite">
      <div ref={mountRef} className="stage-canvas" />
      {status === 'loading' && <span className="stage-note">Loading avatar…</span>}
      {status === 'error' && <span className="stage-note" style={{ color: 'var(--sos)' }}>{error}</span>}
      {caption && now && (
        <span className="stage-word">
          {now.letter ? (
            <>
              {now.gloss} <span className="stage-letter">spelling {now.letter}</span>
            </>
          ) : (
            <>
              {now.gloss}
              {now.ai && <span className="stage-letter">AI sign</span>}
            </>
          )}
        </span>
      )}
    </div>
  );
}
