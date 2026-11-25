import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Radio } from 'lucide-react';
import { API_BASE_URL } from '../services/api';

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * useFocalRing — returns the current ring severity class and a trigger function.
 * When a critical/warning alert arrives, briefly applies a border-ring animation
 * to the card, then self-clears. One-shot; terminates automatically.
 */
function useFocalRing() {
  const [ring, setRing] = useState(null);
  const timerRef = useRef(null);

  const trigger = useCallback((severity) => {
    if (reducedMotion()) return;
    if (severity !== 'critical' && severity !== 'warning') return;
    // Clear then re-set on next frame so CSS animation restarts on repeated arrivals
    setRing(null);
    requestAnimationFrame(() => {
      setRing(severity);
      if (timerRef.current) clearTimeout(timerRef.current);
      // Ring keyframe is 600ms; clear state after it finishes
      timerRef.current = setTimeout(() => setRing(null), 700);
    });
  }, []);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return [ring, trigger];
}

export default function RealtimeAlerts({ onNewAlert }) {
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);
  const [ring, triggerRing] = useFocalRing();
  const esRef = useRef(null);

  useEffect(() => {
    const eventSource = new EventSource(`${API_BASE_URL}/api/events`);
    esRef.current = eventSource;

    eventSource.addEventListener('connected', () => setConnected(true));

    eventSource.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        setAlerts((prev) => [msg, ...prev].slice(0, 20));
        // Focal moment: fire the border ring on consequential alerts
        triggerRing(msg.severity);
        if (onNewAlert) onNewAlert(msg);
      } catch {
        // ignore malformed events
      }
    };

    eventSource.onerror = () => {
      setConnected(false);
      // EventSource auto-reconnects; onopen will flip us back to connected.
    };
    eventSource.onopen = () => setConnected(true);

    return () => eventSource.close();
  }, [onNewAlert, triggerRing]);

  const clear = () => setAlerts([]);

  return (
    <div
      className={`card realtime-alerts-card${ring ? ` alert-ring alert-ring-${ring}` : ''}`}
      aria-live="polite"
      aria-relevant="additions"
    >
      <div className="realtime-alerts-header">
        <h2>
          <span className={`pulse-dot ${connected ? 'is-live' : ''}`} aria-hidden="true" />
          Real-Time Alerts
        </h2>
        {alerts.length > 0 && (
          <button type="button" className="btn btn-outline btn-sm" onClick={clear}>Clear</button>
        )}
      </div>

      {alerts.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon" aria-hidden="true"><Radio size={30} /></div>
          {connected ? 'Listening for alerts\u2026' : 'Connecting\u2026'}
        </div>
      ) : (
        <div className="realtime-alerts-list">
          {alerts.map((a, i) => (
            <div key={i} className={`alert-banner alert-${a.severity || 'warning'}`}>
              <div className="alert-banner-row">
                <span className="alert-banner-title">{a.title || 'Alert'}</span>
                <span className="alert-banner-time">
                  {a.time ? new Date(a.time).toLocaleTimeString() : ''}
                </span>
              </div>
              <div className="alert-banner-message">{a.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
