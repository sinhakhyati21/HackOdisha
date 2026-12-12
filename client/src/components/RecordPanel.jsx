import { useMemo, useState } from 'react';
import { WORDS } from '../avatar/signs.js';
import '../avatar/moreSigns.js'; // adds its words to WORDS
import { addRecording, removeRecording, isLocalRecording, exportDictionary, cleanGloss } from '../lib/dictionary.js';

// Recording mode (PLAN.md §2 "Sign dictionary"): perform a sign, check the description the
// extractor wrote, and save it under a gloss. Record each sign 2–3 times, by different people.
// "Copy signs.json" exports everything for client/src/data/signs.json.
export default function RecordPanel({ sample, onDiscard, dictionary, onChange }) {
  const [gloss, setGloss] = useState('');
  const [open, setOpen] = useState('');
  const [copied, setCopied] = useState(false);
  const avatarWords = useMemo(() => Object.keys(WORDS).sort(), []);
  const g = cleanGloss(gloss);

  function save() {
    onChange(addRecording(g, sample.description));
    onDiscard();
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
      <span id="record-gloss-hint" className="hint">Use the same word as the avatar animation (e.g. THANK_YOU).</span>

      <div className="record-sample" aria-live="polite">
        {sample ? sample.description : <span className="hint">Do one sign, then pause. Its description shows here.</span>}
      </div>

      <div className="row">
        <button className="btn btn-signed" disabled={!sample || !g} onClick={save}>
          {g ? `Save as ${g}` : 'Save'}
        </button>
        <button className="btn btn-ghost" disabled={!sample} onClick={onDiscard}>Discard</button>
        <button className="btn btn-ghost" disabled={!entries.length} onClick={copy}>
          {copied ? 'Copied' : 'Copy signs.json'}
        </button>
      </div>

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
