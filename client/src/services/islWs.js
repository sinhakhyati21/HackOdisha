// WebSocket client for ml/ FastAPI + OpenHands (/ws/recognize)
// Contract (plan.md §4 & check.md §B):
//   Send:    { frames: number[T][27][3] }
//   Receive: { word: string, confidence: number, top3: Array<{ word: string, confidence: number }> }
//   Constraint: Only one recognition request in flight at a time.

function resolveDefaultWsUrl() {
  if (import.meta.env.VITE_ML_WS_URL) {
    return import.meta.env.VITE_ML_WS_URL;
  }
  const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//localhost:8000/ws/recognize`;
}

export class IslRecognizerSocket {
  constructor(url = resolveDefaultWsUrl()) {
    this.url = url;
    this.ws = null;
    this.status = 'offline'; // 'connecting' | 'connected' | 'offline'
    this.inFlight = false;
    this.pendingResolve = null;
    this.pendingReject = null;
    this.onStatusChange = null;
    this.reconnectTimer = null;
    this.shouldReconnect = false;
  }

  setStatus(next) {
    this.status = next;
    if (this.onStatusChange) this.onStatusChange(next);
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.shouldReconnect = true;
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(this.url);
      this.ws = ws;

      ws.onopen = () => {
        this.setStatus('connected');
      };

      ws.onmessage = (event) => {
        this.inFlight = false;
        try {
          const payload = JSON.parse(event.data);
          if (this.pendingResolve) {
            const resolve = this.pendingResolve;
            this.pendingResolve = null;
            this.pendingReject = null;
            resolve(payload);
          }
        } catch (err) {
          if (this.pendingReject) {
            const reject = this.pendingReject;
            this.pendingResolve = null;
            this.pendingReject = null;
            reject(err);
          }
        }
      };

      ws.onerror = () => {
        this.inFlight = false;
        if (this.pendingReject) {
          const reject = this.pendingReject;
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(new Error('ML WebSocket error'));
        }
      };

      ws.onclose = () => {
        this.inFlight = false;
        this.setStatus('offline');
        if (this.pendingReject) {
          const reject = this.pendingReject;
          this.pendingResolve = null;
          this.pendingReject = null;
          reject(new Error('ML WebSocket closed'));
        }
        if (this.shouldReconnect) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => this.connect(), 5000);
        }
      };
    } catch {
      this.setStatus('offline');
    }
  }

  disconnect() {
    this.shouldReconnect = false;
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.inFlight = false;
    this.setStatus('offline');
  }

  /**
   * Sends a segmented sign [T][27][3] to OpenHands.
   * Rejects immediately if socket is offline or another request is already in flight.
   */
  recognize(frames) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('ML recognizer offline'));
    }
    if (this.inFlight) {
      return Promise.reject(new Error('Recognition already in flight'));
    }

    this.inFlight = true;
    return new Promise((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      try {
        this.ws.send(JSON.stringify({ frames }));
      } catch (err) {
        this.inFlight = false;
        this.pendingResolve = null;
        this.pendingReject = null;
        reject(err);
      }
    });
  }
}
