import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'qrcode';
import { PhoneCall, QrCode, ShieldAlert, Volume2, X } from 'lucide-react';
import { EMERGENCY_PHRASES } from '../data/islData.js';
import { speakText } from '../services/api.js';

export default function EmergencyModal({ open, onClose }) {
  const [showQr, setShowQr] = useState(false);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('I am deaf and need assistance. Please type or speak slowly.');
  const [includeContact, setIncludeContact] = useState(false); // Off by default (check.md §C)
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!open || !showQr) return;
    const payload = {
      app: 'Sanket',
      name: name.trim() || 'Sanket User',
      message: message.trim(),
      ...(includeContact && emergencyPhone.trim() ? { emergencyContact: emergencyPhone.trim() } : {}),
    };
    QRCode.toDataURL(JSON.stringify(payload), { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [open, showQr, name, message, includeContact, emergencyPhone]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Emergency and QR Card"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <motion.div
            className="modal-card"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
        <div
          style={{
            padding: '14px 18px',
            background: 'var(--terracotta-soft)',
            borderBottom: '1px solid #efd0c9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--terracotta)' }}>
            <ShieldAlert size={18} />
            <strong style={{ fontSize: '0.96rem' }}>Emergency Quick Actions &amp; QR Card</strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)' }}
            aria-label="Close emergency modal"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${!showQr ? 'btn-primary' : ''}`}
              onClick={() => setShowQr(false)}
            >
              <Volume2 size={14} />
              Emergency Phrases
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showQr ? 'btn-primary' : ''}`}
              onClick={() => setShowQr(true)}
            >
              <QrCode size={14} />
              QR Communication Card
            </button>
          </div>

          {!showQr ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {EMERGENCY_PHRASES.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="phrase-btn"
                  style={{ borderColor: '#e9c4bc' }}
                  onClick={() => speakText(p.text, 'en')}
                >
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--terracotta)' }}>
                    {p.label}
                  </span>
                  <span style={{ fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                    {p.text}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name (optional)"
                  style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.84rem' }}
                />
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.84rem' }}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.8rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeContact}
                    onChange={(e) => setIncludeContact(e.target.checked)}
                  />
                  Include emergency contact (off by default)
                </label>

                {includeContact && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--terracotta)', fontWeight: 600 }}>
                      Warning: Visible to anyone who scans this QR code.
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <PhoneCall size={14} color="#5c574f" />
                      <input
                        type="tel"
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        style={{ flex: 1, padding: '6px 9px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.83rem' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {qrDataUrl && (
                <div
                  style={{
                    padding: 10,
                    background: '#fff',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    textAlign: 'center',
                  }}
                >
                  <img src={qrDataUrl} alt="Sanket QR Card" width={150} height={150} />
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    Scan to view card
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
