import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRoute } from './lib/router.js';
import Home from './pages/Home.jsx';
import Talk from './pages/Talk.jsx';
import Sign from './pages/Sign.jsx';
import Phrases from './pages/Phrases.jsx';
import How from './pages/How.jsx';
import Logo from './components/Logo.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';
import Tour from './components/Tour.jsx';

const NAV = [
  { path: '/talk', label: 'Live conversation' },
  { path: '/sign', label: 'Text to sign' },
  { path: '/phrases', label: 'Phrases' },
  { path: '/how', label: 'How it works' },
];

const PAGES = { '/': Home, '/talk': Talk, '/sign': Sign, '/phrases': Phrases, '/how': How };

export default function App() {
  const route = useRoute();
  const Page = PAGES[route.path] || Home;
  const [tourOpen, setTourOpen] = useState(false);

  // Loading screen: longer on first load, short when switching pages (not during the tour).
  const [loading, setLoading] = useState({ run: 0, ms: 1200 });
  const firstPath = useRef(route.path);
  useEffect(() => {
    if (route.path === firstPath.current) return;
    firstPath.current = route.path;
    if (!tourOpen) setLoading((l) => ({ run: l.run + 1, ms: 650 }));
  }, [route.path, tourOpen]);

  // Sliding underline under the active tab.
  const navRef = useRef(null);
  const [bar, setBar] = useState(null);
  useLayoutEffect(() => {
    const place = () => {
      const a = navRef.current?.querySelector('[aria-current="page"]');
      setBar(a ? { left: a.offsetLeft, width: a.offsetWidth } : null);
    };
    place();
    window.addEventListener('resize', place);
    document.fonts?.ready.then(place); // tab widths change once the web fonts arrive
    return () => window.removeEventListener('resize', place);
  }, [route.path]);

  return (
    <>
      <LoadingScreen run={loading.run} ms={loading.ms} />
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#/" className="brand" aria-label="Sanket, home" data-tour="brand">
            <Logo />
            <span>
              <span className="brand-title">
                <span className="brand-odia" lang="or">ସଂକେତ</span>
                <span className="brand-name">Sanket</span>
              </span>
              <span className="brand-sub">Live ISL ↔ speech translator</span>
            </span>
          </a>
          <nav className="nav" aria-label="Main" ref={navRef}>
            {NAV.map((n) => (
              <a key={n.path} href={`#${n.path}`} aria-current={route.path === n.path ? 'page' : undefined}>
                {n.label}
              </a>
            ))}
            {bar && <span className="nav-bar" style={{ transform: `translateX(${bar.left}px)`, width: bar.width }} aria-hidden="true" />}
          </nav>
          <div className="topbar-right">
            <button className="btn btn-tour" onClick={() => setTourOpen(true)}>
              Take a tour
            </button>
            <a href="#/phrases?sos=1" className="btn btn-sos" data-tour="emergency">
              Emergency
            </a>
          </div>
        </div>
        <div className="ikat-strip" aria-hidden="true" />
      </header>
      <main className="page">
        {/* key: each page fades in when you switch to it */}
        <div key={route.path} className="page-enter">
          <Page query={route.query} onStartTour={() => setTourOpen(true)} />
        </div>
      </main>
      <Tour open={tourOpen} onClose={() => setTourOpen(false)} path={route.path} />
    </>
  );
}
