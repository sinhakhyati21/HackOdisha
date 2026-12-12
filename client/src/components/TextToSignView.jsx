import { useState } from 'react';
import { Gauge, Play, RotateCcw } from 'lucide-react';
import { api } from '../services/api.js';
import SignAvatar3D from './SignAvatar3D.jsx';

const QUICK_SAMPLES = [
  'Please wait here for ten minutes.',
  'When did it start?',
  'Hello, I am doing well, thank you!',
  'Where is the doctor?',
];

export default function TextToSignView() {
  const [text, setText] = useState('Please wait here for ten minutes.');
  const [glosses, setGlosses] = useState(['PLEASE', 'WAIT', 'HERE', 'TEN', 'MINUTE']);
  const [speed, setSpeed] = useState(1);
  const [replayKey, setReplayKey] = useState(0);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [loading, setLoading] = useState(false);

  async function handleTranslate(input = text) {
    const clean = input.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await api.textToGloss(clean, 'en');
      setGlosses(res.glosses);
      setReplayKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="dual-grid" data-tour="text-to-sign">
      <div className="section-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h2 className="panel-title" style={{ marginBottom: 4 }}>
            Text to ISL Sign Studio
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Enter any sentence to convert it into Indian Sign Language word order and animate it on
            the 3D avatar (unknown words are fingerspelled letter by letter).
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleTranslate(text);
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type English, Hindi, or Odia text..."
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid var(--border-strong)',
              fontSize: '0.9rem',
              resize: 'vertical',
              outline: 'none',
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
              >
                <Gauge size={13} />
                Speed: {speed === 0.5 ? '0.5x (Slower)' : '1x (Normal)'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setReplayKey((k) => k + 1)}
              >
                <RotateCcw size={13} />
                Replay
              </button>
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Play size={14} />
              {loading ? 'Translating…' : 'Sign on Avatar'}
            </button>
          </div>
        </form>

        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
            ISL Gloss Sequence:
          </div>
          <div className="gloss-row">
            {glosses.map((g, i) => (
              <span key={`${g}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span className={`gloss-chip ${activeIdx === i ? 'active' : ''}`}>[{g}]</span>
                {i < glosses.length - 1 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
              </span>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
            Quick Demo Sentences:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {QUICK_SAMPLES.map((s) => (
              <button
                key={s}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setText(s);
                  handleTranslate(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel-card teal-top">
        <div className="panel-header">
          <h2 className="panel-title">3D Sign Avatar Preview</h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Three.js Studio</span>
        </div>
        <div className="panel-body" style={{ paddingTop: 12 }}>
          <div className="viewport-box avatar-stage" style={{ aspectRatio: '4 / 3' }}>
            <SignAvatar3D
              glosses={glosses}
              speed={speed}
              replayKey={replayKey}
              onActiveStepChange={(idx) => setActiveIdx(idx)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
