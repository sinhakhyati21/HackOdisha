import { PLACES } from '../data/phrases.js';

export default function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <h1>
            <span className="l1">Sign.</span>
            <span className="l2">Speak.</span>
            <span>Understand each other.</span>
          </h1>
          <p>Indian Sign Language to text and voice, and speech back to sign. One screen for deaf and hearing people to talk.</p>
          <div className="hero-actions">
            <a href="#/talk" className="btn btn-signed btn-lg">Start a conversation</a>
            <a href="#/sign" className="btn btn-lg">Turn text into sign</a>
          </div>
        </div>

        <div className="panel exchange" aria-label="Example of a conversation">
          <div className="who signed"><h2>Signed by you</h2></div>
          <div className="glosses">
            <span className="gloss">HELLO</span>
            <span className="gloss">ME</span>
            <span className="gloss">FEVER</span>
          </div>
          <p className="live-sentence">“Hello, I have a fever.”</p>
          <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '0.25rem 0' }} />
          <div className="who spoken"><h2>Spoken by the receptionist</h2></div>
          <p className="live-sentence">“Since when do you have it?”</p>
          <div className="glosses">
            <span className="gloss spoken">YOU</span>
            <span className="gloss spoken">FEVER</span>
            <span className="gloss spoken">WHEN</span>
            <span className="gloss spoken">START</span>
          </div>
        </div>
      </section>

      <section className="features">
        <div>
          <h3>Sign to voice</h3>
          <p>The camera reads your signs word by word, writes the sentence and speaks it aloud.</p>
          <a href="#/talk">Open the conversation</a>
        </div>
        <div>
          <h3>Voice to sign</h3>
          <p>Speech or typed text appears as captions and is signed by a 3D avatar.</p>
          <a href="#/sign">Try text to sign</a>
        </div>
        <div>
          <h3>Emergency phrases</h3>
          <p>One tap shows a ready-made message full screen and speaks it aloud. No camera needed.</p>
          <a href="#/phrases">See the phrases</a>
        </div>
      </section>

      <section className="places">
        <h2>Ready-made phrases</h2>
        {Object.keys(PLACES).map((p) => (
          <a key={p} className="chip" href={`#/phrases?place=${encodeURIComponent(p)}`}>{p}</a>
        ))}
      </section>
    </>
  );
}
