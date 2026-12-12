import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass, ShieldAlert } from 'lucide-react';
import {
  IlySign,
  IndexPointSign,
  OkHandSign,
  OpenPalmSign,
  PeaceSign,
} from './HandSignIcons.jsx';

const TABS = [
  { id: 'talk', label: 'Live Conversation' },
  { id: 'sign', label: 'Text to Sign' },
  { id: 'phrases', label: 'Phrases' },
  { id: 'how', label: 'How It Works' },
];

const BRAND_SIGNS = [
  { id: 'palm', Icon: OpenPalmSign, label: 'Open Palm (Hello)' },
  { id: 'peace', Icon: PeaceSign, label: 'Peace / Two' },
  { id: 'ily', Icon: IlySign, label: 'I Love You Sign' },
  { id: 'point', Icon: IndexPointSign, label: 'Index Sign' },
  { id: 'ok', Icon: OkHandSign, label: 'OK / Good Sign' },
];

export default function Navbar({
  activeTab,
  onSelectTab,
  onOpenEmergency,
  onStartTour,
}) {
  const [signIdx, setSignIdx] = useState(0);

  useEffect(() => {
    let stepTimers = [];

    const triggerQuickRoll = () => {
      // Smooth, clearly visible roll through all hand signs: 1 -> 2 -> 3 -> 4 -> 0
      const sequence = [1, 2, 3, 4, 0];
      stepTimers.forEach(clearTimeout);
      stepTimers = sequence.map((idx, i) =>
        setTimeout(() => setSignIdx(idx), (i + 1) * 420)
      );
    };

    // Start with a roll right on website load, then repeat every 10 seconds
    const initTimer = setTimeout(triggerQuickRoll, 250);
    const loopTimer = setInterval(triggerQuickRoll, 10000);

    return () => {
      clearTimeout(initTimer);
      clearInterval(loopTimer);
      stepTimers.forEach(clearTimeout);
    };
  }, []);

  const CurrentSignIcon = BRAND_SIGNS[signIdx].Icon;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div
          className="brand"
          data-tour="brand"
          style={{ cursor: 'pointer' }}
          onClick={() => onSelectTab('talk')}
          title={`Sanket — ${BRAND_SIGNS[signIdx].label}`}
        >
          <div className="brand-icon" style={{ overflow: 'hidden' }}>
            <AnimatePresence mode="wait">
              <motion.div
                key={BRAND_SIGNS[signIdx].id}
                initial={{ y: 14, rotate: -24, opacity: 0, scale: 0.86 }}
                animate={{ y: 0, rotate: 0, opacity: 1, scale: 1 }}
                exit={{ y: -14, rotate: 24, opacity: 0, scale: 0.86 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                style={{ display: 'grid', placeItems: 'center' }}
              >
                <CurrentSignIcon size={21} />
              </motion.div>
            </AnimatePresence>
          </div>
          <div>
            <div className="brand-title-row">
              <span className="brand-odia">ସଂକେତ</span>
              <span className="brand-name">Sanket</span>
            </div>
            <div className="brand-sub">Live ISL ↔ Speech Translator</div>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Primary navigation">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.label}
              {activeTab === tab.id && (
                <motion.span
                  layoutId="nav-active-bar"
                  className="nav-active-bar"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                />
              )}
            </button>
          ))}
        </nav>

        <div className="topbar-right">
          <button
            type="button"
            className="btn btn-sm"
            onClick={onStartTour}
            title="Take an interactive spotlight tour of Sanket"
            style={{
              borderColor: '#d9cbb3',
              background: 'var(--bg-stage)',
              fontWeight: 600,
            }}
          >
            <Compass size={14} color="var(--teal)" />
            Take a Tour
          </button>

          <button
            type="button"
            className="btn-emergency"
            data-tour="emergency-btn"
            onClick={onOpenEmergency}
            title="Emergency quick phrases & QR card"
          >
            <ShieldAlert size={16} />
            Emergency
          </button>
        </div>
      </div>

      <div className="ikat-strip" aria-hidden="true" />
    </header>
  );
}
