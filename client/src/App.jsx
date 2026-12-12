import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import DeafPanel from './components/DeafPanel.jsx';
import EmergencyModal from './components/EmergencyModal.jsx';
import GuidedTourOverlay from './components/GuidedTourOverlay.jsx';
import HearingPanel from './components/HearingPanel.jsx';
import HowItWorksView from './components/HowItWorksView.jsx';
import LoadingBuffer from './components/LoadingBuffer.jsx';
import Navbar from './components/Navbar.jsx';
import PhrasesView from './components/PhrasesView.jsx';
import TextToSignView from './components/TextToSignView.jsx';
import { api } from './services/api.js';
import { IslRecognizerSocket } from './services/islWs.js';

const STORAGE_KEY = 'sanket_chat_v1';

const DEFAULT_MESSAGES = [
  {
    id: 'seed-1',
    sender: 'deaf',
    label: 'Signed by you',
    text: 'Namaskar! Kemiti achhanti? (Hello! How are you?)',
    glosses: ['NAMASKAR', 'KEMITI', 'ACHHANTI'],
  },
  {
    id: 'seed-2',
    sender: 'hearing',
    label: 'Spoken by Hearing User',
    text: 'Mu bhala achhi, dhanyabada! (I am doing well, thank you!)',
    glosses: ['I', 'WELL', 'THANK YOU'],
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('talk');
  const [apiStatus, setApiStatus] = useState('checking');
  const [wsStatus, setWsStatus] = useState('offline');
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [bufferState, setBufferState] = useState({ visible: true, durationMs: 1200 });
  const [savedNotice, setSavedNotice] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const bufferTimerRef = useRef(null);

  useEffect(() => {
    bufferTimerRef.current = setTimeout(() => {
      setBufferState((b) => ({ ...b, visible: false }));
    }, 1200);
    return () => clearTimeout(bufferTimerRef.current);
  }, []);

  function handleSelectTabWithBuffer(nextTab) {
    if (nextTab === activeTab) return;
    clearTimeout(bufferTimerRef.current);
    setBufferState({ visible: true, durationMs: 750 });
    setActiveTab(nextTab);
    bufferTimerRef.current = setTimeout(() => {
      setBufferState((b) => ({ ...b, visible: false }));
    }, 750);
  }

  useEffect(() => {
    document.documentElement.dataset.largeText = largeText ? 'true' : 'false';
  }, [largeText]);

  const [messages, setMessages] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_MESSAGES;
  });

  const [activeGlosses, setActiveGlosses] = useState(['I', 'WELL', 'THANK YOU']);
  const wsRef = useRef(null);

  useEffect(() => {
    let mounted = true;

    const checkHealth = () => {
      api
        .health()
        .then((h) => {
          if (mounted) setApiStatus(h?.status === 'ok' ? 'ok' : 'offline');
        })
        .catch(() => {
          if (mounted) setApiStatus('offline');
        });
    };

    checkHealth();
    const healthInterval = setInterval(checkHealth, 15000);

    const ws = new IslRecognizerSocket();
    ws.onStatusChange = (s) => {
      if (mounted) setWsStatus(s);
    };
    ws.connect();
    wsRef.current = ws;

    return () => {
      mounted = false;
      clearInterval(healthInterval);
      ws.disconnect();
    };
  }, []);

  function handleAddMessage(msg) {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...msg,
      },
    ]);
  }

  function handleSaveChat() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } catch {
      // Ignore quota errors
    }
  }

  function handleClearChat() {
    setMessages([]);
    setActiveGlosses([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div>
        <LoadingBuffer visible={bufferState.visible} durationMs={bufferState.durationMs} />
        <Navbar
          activeTab={activeTab}
          onSelectTab={handleSelectTabWithBuffer}
          apiStatus={apiStatus}
          wsStatus={wsStatus}
          onOpenEmergency={() => setEmergencyOpen(true)}
          onStartTour={() => setTourOpen(true)}
          largeText={largeText}
          onToggleLargeText={() => setLargeText((v) => !v)}
        />

        <main className="page-shell">
          <div className="hero-compact">
            <h1 className="hero-title">
              Sanket: Live ISL ↔ Speech Translator —{' '}
              <span className="hero-editorial">Deaf &amp; Hearing Conversation Bridge</span>
            </h1>
            <div className="hero-pill">
              ✦ HackOdisha 6.0 | Powered by OpenHands &amp; Three.js
            </div>
            <p className="hero-sub">
              One screen where a deaf person and a hearing person can talk both ways in real time.
            </p>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {activeTab === 'talk' && (
                <div className="dual-grid">
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                    style={{ display: 'flex' }}
                  >
                    <DeafPanel
                      wsClient={wsRef.current}
                      wsStatus={wsStatus}
                      onAddMessage={handleAddMessage}
                    />
                  </motion.div>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.06, ease: 'easeOut' }}
                    style={{ display: 'flex' }}
                  >
                    <HearingPanel
                      messages={messages}
                      onAddMessage={handleAddMessage}
                      onSaveChat={handleSaveChat}
                      onClearChat={handleClearChat}
                      savedNotice={savedNotice}
                      activeGlosses={activeGlosses}
                      onSetActiveGlosses={setActiveGlosses}
                    />
                  </motion.div>
                </div>
              )}

              {activeTab === 'sign' && <TextToSignView />}

              {activeTab === 'phrases' && (
                <PhrasesView
                  onSendToConversation={(msg) => {
                    handleAddMessage(msg);
                    if (msg.glosses?.length) setActiveGlosses(msg.glosses);
                  }}
                />
              )}

              {activeTab === 'how' && (
                <HowItWorksView
                  apiStatus={apiStatus}
                  wsStatus={wsStatus}
                  onStartTour={() => setTourOpen(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        <EmergencyModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
        <GuidedTourOverlay
          open={tourOpen}
          onClose={() => setTourOpen(false)}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
        />
      </div>
    </MotionConfig>
  );
}
