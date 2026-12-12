import { Fragment, useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Camera, Compass, Cpu, Mic, Sparkles, Volume2 } from 'lucide-react';
import { api } from '../api.js';
import { knowledgeBaseSize } from '../lib/dictionary.js';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS

// How It Works (layout from the Yash branch), describing our pipeline: MediaPipe → text description →
// RAG + LLM, and LLM → ISL order → Sign-Kit avatar. Live status for the server, the AI and the voice.
function Flow({ steps }) {
  return (
    <div className="flow-row">
      {steps.map(([Icon, label], i) => (
        <Fragment key={label}>
          <span className="gloss-chip">
            {Icon && <Icon size={12} />} {label}
          </span>
          {i < steps.length - 1 && <ArrowRight size={13} />}
        </Fragment>
      ))}
    </div>
  );
}

function Status({ label, ok, warn, text }) {
  return (
    <span>
      {label}: <strong style={{ color: ok ? 'var(--green)' : warn ? '#78551a' : 'var(--red)' }}>{text}</strong>
    </span>
  );
}

export default function HowItWorksView({ apiStatus, onStartTour }) {
  const [llm, setLlm] = useState(null); // { configured, model } | 'down'
  const [voice, setVoice] = useState(null); // { configured } | 'down'

  useEffect(() => {
    api.llmStatus().then(setLlm, () => setLlm('down'));
    api.speechStatus().then(setVoice, () => setVoice('down'));
  }, []);

  const words = Object.keys(WORDS);
  const llmOk = llm && llm !== 'down' && llm.configured;
  const voiceGnani = voice && voice !== 'down' && voice.configured;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {onStartTour && (
        <div
          className="section-card"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: 'var(--bg-stage)' }}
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
          <p className="how-text">
            The browser tracks both hands and the body with <code>@mediapipe/tasks-vision</code>, finds where each sign starts and ends,
            and describes it in words (handshape, place, movement, palm). The closest signs are retrieved from a built-in ISL knowledge base
            and the AI picks the word. Only that short text is sent, never video. After a pause, the words become a natural sentence that
            is spoken aloud.
          </p>
          <Flow
            steps={[
              [Camera, 'Webcam'],
              [null, 'MediaPipe hands + body'],
              [null, 'Sign description'],
              [Cpu, 'RAG + AI match'],
              [Sparkles, 'LLM sentence'],
              [Volume2, 'Voice'],
            ]}
          />
          <p className="how-tip">
            Tip: sign word by word with a short stop between words. Unsure signs show greyed out; if the signs don't make sense together,
            Sanket asks you to sign again instead of guessing.
          </p>
        </div>

        <div className="panel-card teal-top" style={{ padding: 18 }}>
          <h3 className="panel-title" style={{ marginBottom: 8 }}>
            2. Speech &amp; Text → 3D Sign Avatar (Hearing User)
          </h3>
          <p className="how-text">
            Spoken replies (Gnani for English and Hindi, or the browser's speech recognition) or typed text are put into ISL word order by
            the AI and signed by the 3D avatar, with letter-by-letter fingerspelling for words it has no sign for. With AI analyze on, the AI
            can also design signs for new words.
          </p>
          <Flow
            steps={[
              [Mic, 'Mic / Text'],
              [null, 'Speech to text (EN/HI)'],
              [Sparkles, 'ISL word order'],
              [null, '3D avatar signs'],
            ]}
          />
          <p className="how-tip">Replay and 0.5x slower playback let the Deaf user watch any message again.</p>
        </div>
      </div>

      <div className="section-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
          <h3 className="panel-title">Live System Status &amp; Vocabulary</h3>
          <div style={{ display: 'flex', gap: 14, fontSize: '0.8rem', flexWrap: 'wrap' }}>
            <Status
              label={
                <>
                  Express API (<code>/api</code>)
                </>
              }
              ok={apiStatus === 'ok'}
              text={apiStatus === 'ok' ? 'Connected' : apiStatus === 'checking' ? 'Checking…' : 'Offline (local fallback active)'}
            />
            <Status
              label="AI (Featherless)"
              ok={llmOk}
              warn={!llm}
              text={!llm ? 'Checking…' : llmOk ? llm.model || 'Connected' : llm === 'down' ? 'Offline' : 'No key (local matching)'}
            />
            <Status
              label="Voice"
              ok={Boolean(voice)}
              warn={!voice}
              text={!voice ? 'Checking…' : voiceGnani ? 'Gnani (EN + HI)' : "Browser's built-in voice"}
            />
          </div>
        </div>

        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          <BookOpen size={13} style={{ verticalAlign: '-2px' }} /> {knowledgeBaseSize()} signs in the recognition knowledge base · The avatar
          signs these {words.length} words and fingerspells A–Z for the rest:
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 110, overflowY: 'auto' }}>
          {words.map((w) => (
            <span key={w} className="gloss-chip" style={{ fontSize: '0.7rem' }}>
              {w.replace(/_/g, ' ')}
            </span>
          ))}
        </div>

        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          Built for <strong>HackOdisha 6.0</strong> · Credits: MediaPipe Tasks Vision (Apache 2.0), Sign-Kit (3D avatar and sign
          animations), text_to_isl HamNoSys signs (GPL-2.0) for the knowledge base, Three.js, Featherless (AI), Gnani Vachana (voice).
        </div>
      </div>
    </div>
  );
}
