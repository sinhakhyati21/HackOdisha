import { useEffect, useRef, useState } from 'react';

// Webcam preview. `videoRef` is passed up so MediaPipe can read frames; `canvasRef` (optional)
// is an overlay where the tracked hand points are drawn. Both are mirrored by CSS only.
export default function Camera({ on, onToggle, videoRef, canvasRef, status, tour }) {
  const localRef = useRef(null);
  const ref = videoRef || localRef;
  const [error, setError] = useState('');

  useEffect(() => {
    if (!on) return;
    let stream;
    setError('');
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then((s) => {
        stream = s;
        if (ref.current) ref.current.srcObject = s;
      })
      .catch(() => {
        setError('Camera access is blocked. Allow it in the browser address bar, then try again.');
        onToggle(false);
      });
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="camera" data-tour={tour}>
      {on ? (
        <>
          <video ref={ref} autoPlay playsInline muted />
          {canvasRef && <canvas ref={canvasRef} className="camera-overlay" aria-hidden="true" />}
          {status && <span className="camera-status">{status}</span>}
        </>
      ) : (
        <div className="camera-empty">
          <p>{error || 'Turn on the camera and sign one word at a time. A brief stop or a change of handshape starts the next word.'}</p>
          <button className="btn btn-signed" onClick={() => onToggle(true)}>
            Turn on camera
          </button>
        </div>
      )}
    </div>
  );
}
