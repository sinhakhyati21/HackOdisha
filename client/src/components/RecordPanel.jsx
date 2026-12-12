import { useMemo, useState } from 'react';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS
import { api } from '../api.js';
import {
  addRecording, removeRecording, isLocalRecording, addAiSigns, removeAiSign, isAiSign, exportDictionary, cleanGloss,
} from '../lib/dictionary.js';

// Recording mode (PLAN.md §2 "Sign dictionary"): perform a sign, check the description the
// extractor wrote, and save it under a gloss. Record each sign 2–3 times, by different people.
// "Copy signs.json" exports everything for client/src/data/signs.json.
export default function RecordPanel({ sample, onDiscard, dictionary, onChange }) {
  const [gloss, setGloss] = useState('');
  const [open, setOpen] = useState('');
  const [copied, setCopied] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState('');
  const avatarWords = useMemo(() => Object.keys(WORDS).sort(), []);
  const g = cleanGloss(gloss);

  function save() {
    onChange(addRecording(g, sample.description));
    onDiscard();
  }

  // Let the AI describe the typed word(s) (comma-separated), so they work without recording.
  async function describeWithAi() {
    const words = gloss.split(',').map(cleanGloss).filter(Boolean);
    if (!words.length) return;
    setAiBusy(true);
    setAiMsg('');
    try {
      const signs = await api.describeSigns(words);
      const n = Object.keys(signs).length;
      if (n) onChange(addAiSigns(signs));
      setAiMsg(n ? `AI described ${n} of ${words.length}.` : 'AI could not describe these words.');
    } catch (e) {
      setAiMsg(`AI unavailable: ${e.message}`);
    } finally {
      setAiBusy(false);
    }
  }

  async function copy() {
    const json = exportDictionary();
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (e.g. not HTTPS): download instead.
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = 'signs.json';
      a.click();
    }
  }

  const entries = Object.entries(dictionary).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="record" aria-label="Recording mode">
      <div className="record-head">
        <strong>Recording mode</strong>
        <span className="hint">Signs are described, not recognised. Record each sign 2–3 times.</span>
      </div>

      <label className="record-gloss">
        <span>Sign word</span>
        <input
          className="input"
          list="record-glosses"
          value={gloss}
          onChange={(e) => setGloss(e.target.value)}
          placeholder="e.g. HELLO"
          aria-describedby="record-gloss-hint"
        />
        <datalist id="record-glosses">
          {avatarWords.map((w) => <option key={w} value={w} />)}
        </datalist>
      </label>
      <span id="record-gloss-hint" className="hint">
        Use the same word as the avatar animation (e.g. THANK_YOU). "Describe with AI" accepts several, separated by commas.
      </span>

      <div className="record-sample" aria-live="polite">
        {sample ? sample.description : <span className="hint">Do one sign, then pause. Its description shows here.</span>}
      </div>

      <div className="row">
        <button className="btn btn-signed" disabled={!sample || !g} onClick={save}>
          {g ? `Save as ${g}` : 'Save'}
        </button>
        <button className="btn btn-ghost" disabled={!sample} onClick={onDiscard}>Discard</button>
        <button className="btn btn-ghost" disabled={!g || aiBusy} onClick={describeWithAi} title="No recording needed">
          {aiBusy ? 'AI is writing…' : 'Describe with AI'}
        </button>
        <button className="btn btn-ghost" disabled={!entries.length} onClick={copy}>
          {copied ? 'Copied' : 'Copy signs.json'}
        </button>
      </div>

      {aiMsg && <span className="hint" aria-live="polite">{aiMsg}</span>}

      {entries.length > 0 && (
        <div className="record-list">
          {entries.map(([word, examples]) => (
            <div key={word}>
              <button className="gloss" aria-expanded={open === word} onClick={() => setOpen(open === word ? '' : word)}>
                {word} × {examples.length}
              </button>
              {open === word && (
                <ol className="record-examples">
                  {examples.map((ex) => (
                    <li key={ex}>
                      {ex}{' '}
                      {isLocalRecording(word, ex) ? (
                        <button className="msg-action" onClick={() => onChange(removeRecording(word, ex))}>Remove</button>
                      ) : isAiSign(word, ex) ? (
                        <>
                          <span className="hint">(written by AI)</span>{' '}
                          <button className="msg-action" onClick={() => onChange(removeAiSign(word, ex))}>Remove</button>
                        </>
                      ) : (
                        <span className="hint">(in signs.json)</span>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
