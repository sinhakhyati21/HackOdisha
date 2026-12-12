// Browser speech helpers (Web Speech API). Swap for Gnani later behind the same functions.

export function speak(text, lang = 'en-IN') {
  if (!('speechSynthesis' in window) || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

// Starts one listening session. Returns a stop() function.
export function listen({ lang = 'en-IN', onResult, onEnd, onError }) {
  if (!Recognition) {
    onError?.('Speech input is not supported in this browser. Use Chrome or Edge, or type instead.');
    return () => {};
  }
  const rec = new Recognition();
  rec.lang = lang;
  rec.interimResults = true;
  rec.onresult = (e) => {
    const res = e.results[e.results.length - 1];
    onResult?.(res[0].transcript, res.isFinal);
  };
  rec.onerror = (e) =>
    onError?.(e.error === 'not-allowed' ? 'Microphone access is blocked. Allow it in the browser address bar.' : `Speech input stopped: ${e.error}`);
  rec.onend = () => onEnd?.();
  rec.start();
  return () => rec.stop();
}
