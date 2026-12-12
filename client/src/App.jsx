import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import DeafPanel from './components/DeafPanel.jsx';
import EntranceOverlay from './components/EntranceOverlay.jsx';
import EmergencyModal from './components/EmergencyModal.jsx';
import GuidedTourOverlay from './components/GuidedTourOverlay.jsx';
import HearingPanel from './components/HearingPanel.jsx';
import HowItWorksView from './components/HowItWorksView.jsx';
import LoadingBuffer from './components/LoadingBuffer.jsx';
import Navbar from './components/Navbar.jsx';
import PhrasesView from './components/PhrasesView.jsx';
import TextToSignView from './components/TextToSignView.jsx';
import { api } from './api.js';
import { useRoute, go } from './lib/router.js';

// UI from the Yash branch. Tabs live in the URL (#/talk, #/sign, #/phrases, #/how) so links such as
// #/talk?record=1 (recording mode) and #/phrases?sos=1 (emergency) keep working.
const TABS = ['talk', 'sign', 'phrases', 'how'];
const STORAGE_KEY = 'sanket.chat.v2';

function loadMessages() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const route = useRoute();
  const tabFromPath = route.path.replace('/', '');
  const activeTab = TABS.includes(tabFromPath) ? tabFromPath : 'talk';

  const [apiStatus, setApiStatus] = useState('checking');
  const [emergencyOpen, setEmergencyOpen] = useState(route.query.get('sos') === '1');
  const [tourOpen, setTourOpen] = useState(false);
  const [showEntrance, setShowEntrance] = useState(true);
  const finishEntrance = useCallback(() => setShowEntrance(false), []);
  const [bufferState, setBufferState] = useState({ visible: true, durationMs: 1200 });
  const [savedNotice, setSavedNotice] = useState(false);
  const bufferTimerRef = useRef(null);

  useEffect(() => {
    bufferTimerRef.current = setTimeout(() => {
      setBufferState((b) => ({ ...b, visible: false }));
    }, 1200);
    return () => clearTimeout(bufferTimerRef.current);
  }, []);

  useEffect(() => {
    if (route.query.get('sos') === '1') setEmergencyOpen(true);
  }, [route.query]);

  function selectTab(nextTab, withBuffer = true) {
    if (nextTab === activeTab) return;
    if (withBuffer) {
      clearTimeout(bufferTimerRef.current);
      setBufferState({ visible: true, durationMs: 750 });
      bufferTimerRef.current = setTimeout(() => {
        setBufferState((b) => ({ ...b, visible: false }));
      }, 750);
    }
    go(`/${nextTab}`);
  }

  // The conversation (both sides), kept in this browser.
  const [messages, setMessages] = useState(loadMessages);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* storage full or blocked */
    }
  }, [messages]);

  // What the avatar on the conversation screen is signing.
  const [activeGlosses, setActiveGlosses] = useState([]);
  const [activeCaption, setActiveCaption] = useState(null); // { label, text } of what is being signed
  const [replayKey, setReplayKey] = useState(0);
  function signOnAvatar(glosses, caption) {
    setActiveGlosses(glosses);
    if (caption) setActiveCaption(caption);
    setReplayKey((k) => k + 1);
  }

  useEffect(() => {
    let mounted = true;
    const checkHealth = () => {
      api
        .health()
        .then((h) => mounted && setApiStatus(h?.status === 'ok' ? 'ok' : 'offline'))
        .catch(() => mounted && setApiStatus('offline'));
    };
    checkHealth();
    const healthInterval = setInterval(checkHealth, 15000);
    return () => {
      mounted = false;
      clearInterval(healthInterval);
    };
  }, []);

  function handleAddMessage(msg) {
    setMessages((prev) => [...prev, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), ...msg }]);
  }

  // Save Chat: download the conversation as a text file.
  function handleSaveChat() {
    const lines = messages.map((m) => `[${new Date(m.at || Date.now()).toLocaleTimeString()}] ${m.label}: ${m.text}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain' }));
    a.download = 'sanket-conversation.txt';
    a.click();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  }

  function handleClearChat() {
    setMessages([]);
    setActiveGlosses([]);
    setActiveCaption(null);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div>
        <EntranceOverlay visible={showEntrance} onFinish={finishEntrance} />
        <LoadingBuffer visible={bufferState.visible} durationMs={bufferState.durationMs} />
        <Navbar
          activeTab={activeTab}
          onSelectTab={selectTab}
          onOpenEmergency={() => setEmergencyOpen(true)}
          onStartTour={() => setTourOpen(true)}
        />

        <main className="page-shell">
          <div className="hero-compact">
            <h1 className="hero-title">
              Sanket: Live ISL ↔ Speech Translator —{' '}
              <span className="hero-editorial">Deaf &amp; Hearing Conversation Bridge</span>
            </h1>
            <div className="hero-pill">✦ HackOdisha 6.0 | Powered by MediaPipe, Three.js &amp; AI</div>
            <p className="hero-sub">One screen where a deaf person and a hearing person can talk both ways in real time.</p>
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
                    <DeafPanel query={route.query} onAddMessage={handleAddMessage} />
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
                      activeCaption={activeCaption}
                      replayKey={replayKey}
                      onSignOnAvatar={signOnAvatar}
                    />
                  </motion.div>
                </div>
              )}

              {activeTab === 'sign' && <TextToSignView query={route.query} />}

              {activeTab === 'phrases' && (
                <PhrasesView
                  onSendToConversation={(msg) => {
                    handleAddMessage(msg);
                    if (msg.glosses?.length) signOnAvatar(msg.glosses, { label: msg.label, text: msg.text });
                  }}
                />
              )}

              {activeTab === 'how' && <HowItWorksView apiStatus={apiStatus} onStartTour={() => setTourOpen(true)} />}
            </motion.div>
          </AnimatePresence>
        </main>

        <EmergencyModal open={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
        <GuidedTourOverlay
          open={tourOpen}
          onClose={() => setTourOpen(false)}
          activeTab={activeTab}
          onSelectTab={(t) => selectTab(t, false)}
        />
      </div>
    </MotionConfig>
  );
}
