import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { knowledgeBaseSize } from '../lib/dictionary.js';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS

// How It Works (Yash branch): the two directions, live system status and credits.
const SIGN_TO_SPEECH = ['Webcam', 'MediaPipe hands + body', 'Sign start / end', 'Text description', 'AI picks the word', 'AI sentence', 'Voice'];
const SPEECH_TO_SIGN = ['Mic or typing', 'Speech to text', 'AI: ISL word order', '3D avatar signs', 'Fingerspell unknown words'];

function Flow({ steps, kind }) {
  return (
    <ol className="flow" aria-label="Steps">
      {steps.map((s, i) => (
        <li key={s}>
          <span className={`gloss ${kind}`}>{s}</span>
          {i < steps.length - 1 && <span className="flow-arrow" aria-hidden="true">→</span>}
        </li>
      ))}
    </ol>
  );
}

function Status({ label, state, detail }) {
  const text = { ok: 'Working', off: 'Not set up', down: 'Offline', checking: 'Checking…' }[state];
  return (
    <div className={`status-row ${state}`}>
      <span className="status-dot" aria-hidden="true" />
      <span className="status-label">{label}</span>
      <span className="status-state">{text}</span>
      {detail && <span className="status-detail">{detail}</span>}
    </div>
  );
}

export default function How({ onStartTour }) {
  const [server, setServer] = useState('checking');
  const [llm, setLlm] = useState({ state: 'checking' });
  const [voice, setVoice] = useState({ state: 'checking' });

  useEffect(() => {
    api.health().then(() => setServer('ok'), () => setServer('down'));
    api.llmStatus().then(
      (s) => setLlm({ state: s?.configured ? 'ok' : 'off', model: s?.model }),
      () => setLlm({ state: 'down' }),
    );
    api.speechStatus().then(
      (s) => setVoice({ state: s?.configured ? 'ok' : 'off' }),
      () => setVoice({ state: 'down' }),
    );
  }, []);

  return (
    <div className="stack how">
      <div className="row how-head">
        <div>
          <h1 className="page-title">How Sanket works</h1>
          <p className="page-lede">Two directions on one screen. Signing never leaves the browser as video: only a short text description of each sign is sent to the AI.</p>
        </div>
        <button className="btn btn-signed btn-lg" onClick={onStartTour}>Take a tour</button>
      </div>

      <div className="how-grid">
        <section className="panel how-card signed">
          <h2>1. Sign → speech and text (deaf user)</h2>
          <p>
            MediaPipe tracks both hands and the body in the browser. The app notices where each sign starts and ends, describes it in
            words (handshape, place, movement, palm), finds the closest signs in a built-in ISL knowledge base, and the AI picks the word.
            After a pause the words become a natural sentence that is spoken aloud.
          </p>
          <Flow steps={SIGN_TO_SPEECH} kind="" />
          <p className="hint">Unsure signs show as greyed words; if the signs don't make sense together, the app asks you to sign again instead of guessing.</p>
        </section>

        <section className="panel how-card spoken">
          <h2>2. Speech and text → sign (hearing person)</h2>
          <p>
            The hearing person speaks (English or Hindi) or types. The AI puts the sentence into ISL word order, and the 3D avatar signs
            it word by word, fingerspelling any word it has no sign for.
          </p>
          <Flow steps={SPEECH_TO_SIGN} kind="spoken" />
          <p className="hint">Replay and slower playback let the deaf user watch a message again.</p>
        </section>
      </div>

      <section className="panel how-card">
        <h2>Live system status</h2>
        <div className="status-list">
          <Status label="App server" state={server} />
          <Status label="AI (Featherless)" state={llm.state} detail={llm.model} />
          <Status
            label="Voice"
            state={voice.state === 'off' ? 'ok' : voice.state}
            detail={voice.state === 'ok' ? 'Gnani (English + Hindi)' : voice.state === 'off' ? "Browser's built-in voice" : ''}
          />
        </div>
        <p className="hint">
          {knowledgeBaseSize()} signs in the recognition knowledge base · {Object.keys(WORDS).length} words the avatar can sign, plus A–Z
          fingerspelling.
        </p>
      </section>

      <section className="panel how-card">
        <h2>Credits</h2>
        <ul className="credits">
          <li>Hand and body tracking: Google MediaPipe Tasks Vision (Apache 2.0)</li>
          <li>3D avatar and sign animations: Sign-Kit (ybot model, Mixamo rig)</li>
          <li>ISL knowledge base: converted from the HamNoSys sign files of text_to_isl (GPL-2.0)</li>
          <li>AI: Featherless (OpenAI-compatible API) · Voice: Gnani Vachana or the browser's Web Speech API</li>
          <li>Built for HackOdisha 6.0</li>
        </ul>
      </section>
    </div>
  );
}
