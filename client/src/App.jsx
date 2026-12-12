import { useCallback, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useRoute } from './lib/router.js';
import Home from './pages/Home.jsx';
import Talk from './pages/Talk.jsx';
import Sign from './pages/Sign.jsx';
import Phrases from './pages/Phrases.jsx';
import Logo from './components/Logo.jsx';
import EntranceOverlay from './components/EntranceOverlay.jsx';

const NAV = [
  { path: '/talk', label: 'Live conversation' },
  { path: '/sign', label: 'Text to sign' },
  { path: '/phrases', label: 'Phrases' },
];

const PAGES = { '/': Home, '/talk': Talk, '/sign': Sign, '/phrases': Phrases };

export default function App() {
  const route = useRoute();
  const Page = PAGES[route.path] || Home;
  const [showEntrance, setShowEntrance] = useState(true);
  const handleFinishEntrance = useCallback(() => setShowEntrance(false), []);

  return (
    <MotionConfig reducedMotion="user">
      <EntranceOverlay visible={showEntrance} onFinish={handleFinishEntrance} />
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#/" className="brand" aria-label="Sanket, home">
            <Logo />
            <span>
              <span className="brand-title">
                <span className="brand-odia" lang="or">ସଂକେତ</span>
                <span className="brand-name">Sanket</span>
              </span>
              <span className="brand-sub">Live ISL ↔ speech translator</span>
            </span>
          </a>
          <nav className="nav" aria-label="Main">
            {NAV.map((n) => (
              <a key={n.path} href={`#${n.path}`} aria-current={route.path === n.path ? 'page' : undefined}>
                {n.label}
              </a>
            ))}
          </nav>
          <a href="#/phrases?sos=1" className="btn btn-sos">
            Emergency
          </a>
        </div>
        <div className="ikat-strip" aria-hidden="true" />
      </header>
      <AnimatePresence mode="wait">
        <motion.main
          key={route.path}
          className="page"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <Page query={route.query} />
        </motion.main>
      </AnimatePresence>
    </MotionConfig>
  );
}
