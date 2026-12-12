import { PLACES } from '../data/phrases.js';

export default function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <h1>
            <span className="l1">Sign.</span>
            <span className="l2">Speak.</span>
            <span className="l3">Understand each other.</span>
          </h1>
          <p>Indian Sign Language to text and voice, and speech back to sign. One screen for deaf and hearing people to talk.</p>
          <div className="hero-actions">
            <a href="#/talk" className="btn btn-signed btn-lg">Start a conversation</a>
            <a href="#/sign" className="btn btn-lg">Turn text into sign</a>
          </div>
        </div>

        <div className="hero-video-wrap" aria-label="Sanket ISL fingerspelling animation">
          <video
            src="/hero-sign.mp4"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
          />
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
