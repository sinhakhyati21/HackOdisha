import { ArrowRight, Camera, Compass, Cpu, Mic, Sparkles, Volume2 } from 'lucide-react';
import { SHARED_VOCABULARY } from '../data/islData.js';

export default function HowItWorksView({ apiStatus, wsStatus, onStartTour }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {onStartTour && (
        <div
          className="section-card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: 'var(--bg-stage)',
          }}
        >
          <div>
            <h2 className="panel-title" style={{ marginBottom: 3 }}>
              Interactive Spotlight Tour
            </h2>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Walk through every panel and feature across the live website step by step.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={onStartTour}>
            <Compass size={16} />
            Take a Tour
          </button>
        </div>
      )}
      <div className="dual-grid">
        <div className="panel-card terracotta-top" style={{ padding: 18 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            1. Sign → Speech &amp; Text (Deaf User)
          </h3>
          <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            The browser extracts 27 upper-body &amp; hand landmarks using{' '}
            <code>@mediapipe/tasks-vision</code>, segments each sign by motion pauses (~600 ms),
            and sends only landmark coordinates over WebSocket to the OpenHands INCLUDE ISL model
            (263 classes).
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
            <span className="gloss-chip"><Camera size={12} /> Webcam</span>
            <ArrowRight size={13} />
            <span className="gloss-chip">MediaPipe 27-pt</span>
            <ArrowRight size={13} />
            <span className="gloss-chip"><Cpu size={12} /> OpenHands WS</span>
            <ArrowRight size={13} />
            <span className="gloss-chip"><Sparkles size={12} /> LLM Sentence</span>
            <ArrowRight size={13} />
            <span className="gloss-chip"><Volume2 size={12} /> TTS</span>
          </div>
          <p style={{ margin: '12px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Tip: Use the <strong>“Sign → pause → sign”</strong> rhythm. Low-confidence signs (&lt;60%)
            show “Did you mean…” suggestions from top-3 predictions.
          </p>
        </div>

        <div className="panel-card teal-top" style={{ padding: 18 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            2. Speech &amp; Text → 3D Sign Avatar (Hearing User)
          </h3>
          <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Spoken responses (Web Speech API or Gnani Hindi/Odia STT) or typed text are converted
            into ISL gloss word order by the LLM and animated on our Three.js 3D Sign Avatar, with
            automatic letter-by-letter fingerspelling for unknown words.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
            <span className="gloss-chip"><Mic size={12} /> Mic / Text</span>
            <ArrowRight size={13} />
            <span className="gloss-chip">STT (EN/HI/OR)</span>
            <ArrowRight size={13} />
            <span className="gloss-chip"><Sparkles size={12} /> ISL Gloss Order</span>
            <ArrowRight size={13} />
            <span className="gloss-chip">Three.js 3D Avatar</span>
          </div>
          <p style={{ margin: '12px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Replay and 0.5x Slower controls let the Deaf user review any signed message clearly.
          </p>
        </div>
      </div>

      <div className="section-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
          <h3 className="panel-title">Live System Status &amp; Vocabulary</h3>
          <div style={{ display: 'flex', gap: 12, fontSize: '0.8rem' }}>
            <span>
              Express API (<code>/api</code>):{' '}
              <strong style={{ color: apiStatus === 'ok' ? 'var(--green)' : 'var(--red)' }}>
                {apiStatus === 'ok' ? 'Connected' : 'Offline (local fallback active)'}
              </strong>
            </span>
            <span>
              OpenHands ML WebSocket (<code>/ws/recognize</code>):{' '}
              <strong style={{ color: wsStatus === 'connected' ? 'var(--green)' : 'var(--ochre)' }}>
                {wsStatus === 'connected' ? 'Connected' : 'Offline (demo signs active)'}
              </strong>
            </span>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          Supported core shared vocabulary ({SHARED_VOCABULARY.length} demo/INCLUDE signs shown):
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 110, overflowY: 'auto' }}>
          {SHARED_VOCABULARY.slice(0, 48).map((w) => (
            <span key={w} className="gloss-chip" style={{ fontSize: '0.7rem' }}>
              {w}
            </span>
          ))}
          <span className="gloss-chip" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            + {SHARED_VOCABULARY.length - 48} more…
          </span>
        </div>

        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          Built for <strong>HackOdisha 2026</strong> · Credits: AI4Bharat OpenHands (Apache 2.0) &amp;
          INCLUDE dataset, Three.js, MediaPipe Tasks Vision.
        </div>
      </div>
    </div>
  );
}
