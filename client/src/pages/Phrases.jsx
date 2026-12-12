import { useEffect, useState } from 'react';
import { EMERGENCY, PLACES } from '../data/phrases.js';
import { speak } from '../lib/speech.js';
import { go } from '../lib/router.js';

export default function Phrases({ query }) {
  const [place, setPlace] = useState(query.get('place') || 'Hospital');
  const [shown, setShown] = useState('');

  // One tap: show full screen and speak.
  function show(text) {
    setShown(text);
    speak(text);
  }

  useEffect(() => {
    if (!shown) return;
    const onKey = (e) => e.key === 'Escape' && setShown('');
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown]);

  return (
    <div className="stack" style={{ gap: '2rem' }}>
      <section className="sos" id="emergency">
        <h2>Emergency</h2>
        <p>One tap shows the message on screen and speaks it aloud.</p>
        <div className="sos-grid">
          {EMERGENCY.map((t) => (
            <button key={t} className="btn btn-sos" onClick={() => show(t)} autoFocus={query.get('sos') === '1' && t === EMERGENCY[0]}>
              {t}
            </button>
          ))}
        </div>
      </section>

      <section className="stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 className="page-title" style={{ fontSize: '1.6rem' }}>Where are you?</h1>
          <div className="row" role="group" aria-label="Place">
            {Object.keys(PLACES).map((p) => (
              <button key={p} className="chip" aria-pressed={p === place} onClick={() => setPlace(p)}>{p}</button>
            ))}
          </div>
        </div>
        <div className="phrase-grid" data-tour="phrases">
          {PLACES[place].map((t) => (
            <button key={t} className="phrase" onClick={() => show(t)}>
              {t}
              <span className="phrase-hint">Show and speak</span>
            </button>
          ))}
        </div>
      </section>

      {shown && (
        <div className="banner" role="dialog" aria-modal="true" aria-label="Message">
          <p>{shown}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn btn-lg" onClick={() => speak(shown)}>Speak again</button>
            <button className="btn btn-lg" onClick={() => go(`/sign?text=${encodeURIComponent(shown)}`)}>Show in ISL</button>
            <button className="btn btn-signed btn-lg" autoFocus onClick={() => setShown('')}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
