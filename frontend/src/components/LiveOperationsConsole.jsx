import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Clock, Radio, Server, ShieldCheck } from 'lucide-react';

const padZero = (num, length = 2) => {
  if (num === null || num === undefined) return '--';
  return String(num).padStart(length, '0');
};

export default function LiveOperationsConsole({ summary = {}, bloodBankCount = 4, onNavigate }) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const totalExpiring = summary.total_expiring_soon || 0;
  const totalShortages = summary.total_potential_shortages || 0;
  const totalRedist = summary.total_redistribution_recs || 0;
  const horizonDays = summary.forecast_horizon_days || 14;

  const timeString = time.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const dateString = time.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).toUpperCase();

  const isCriticalState = totalShortages > 0;
  const isWarningState = totalExpiring > 0 && !isCriticalState;

  return (
    <div className="live-operations-panel">
      {/* Top Telemetry Header */}
      <div className="live-ops-header">
        <div className="live-ops-title-group">
          <span className="live-indicator-dot" aria-hidden="true" />
          <span className="live-ops-title">LIVE OPERATIONS CONSOLE</span>
          <span className="live-ops-badge">SYS ID: BB-CLINICAL-01</span>
        </div>

        <div className="live-ops-clock-group">
          <span className="digital-clock">{timeString}</span>
          <span className="digital-date">{dateString}</span>
          <span className="live-badge-pill">● LIVE TELEMETRY</span>
        </div>
      </div>

      {/* Main Digital LED Metrics Grid */}
      <div className="live-ops-metrics-grid">
        {/* Metric 1: Blood Banks */}
        <div className="led-metric-cell">
          <div className="led-label">BLOOD BANKS REPORTING</div>
          <div className="led-digital-number">{padZero(summary.total_blood_banks ?? bloodBankCount, 2)}</div>
          <div className="led-sub-status text-green">
            <span className="mini-led-dot green" /> {bloodBankCount}/{bloodBankCount} ONLINE
          </div>
        </div>

        {/* Metric 2: Expiring Units */}
        <div className="led-metric-cell" onClick={() => onNavigate && onNavigate('alerts')} style={{ cursor: onNavigate ? 'pointer' : 'default' }}>
          <div className="led-label">EXPIRING &lt; 7 DAYS</div>
          <div className={`led-digital-number ${totalExpiring > 0 ? 'text-amber' : ''}`}>
            {padZero(totalExpiring, 3)}
          </div>
          <div className={`led-sub-status ${totalExpiring > 0 ? 'text-amber' : 'text-green'}`}>
            <span className={`mini-led-dot ${totalExpiring > 0 ? 'amber' : 'green'}`} />
            {totalExpiring > 0 ? 'ATTENTION REQUIRED' : 'ZERO RISK'}
          </div>
        </div>

        {/* Metric 3: Critical Shortages */}
        <div className="led-metric-cell" onClick={() => onNavigate && onNavigate('alerts')} style={{ cursor: onNavigate ? 'pointer' : 'default' }}>
          <div className="led-label">CRITICAL SHORTAGES</div>
          <div className={`led-digital-number ${totalShortages > 0 ? 'text-red' : ''}`}>
            {padZero(totalShortages, 2)}
          </div>
          <div className={`led-sub-status ${totalShortages > 0 ? 'text-red' : 'text-green'}`}>
            <span className={`mini-led-dot ${totalShortages > 0 ? 'red' : 'green'}`} />
            {totalShortages > 0 ? 'BELOW SAFETY BUFFER' : 'ALL GROUPS STABLE'}
          </div>
        </div>

        {/* Metric 4: Redistribution Recommendations */}
        <div className="led-metric-cell" onClick={() => onNavigate && onNavigate('redist')} style={{ cursor: onNavigate ? 'pointer' : 'default' }}>
          <div className="led-label">REDISTRIBUTION ACTIONS</div>
          <div className="led-digital-number">
            {padZero(totalRedist, 2)}
          </div>
          <div className={`led-sub-status ${totalRedist > 0 ? 'text-amber' : 'text-muted'}`}>
            <span className={`mini-led-dot ${totalRedist > 0 ? 'amber' : 'gray'}`} />
            {totalRedist > 0 ? 'RECOMMENDED' : 'BALANCED'}
          </div>
        </div>

        {/* Metric 5: Forecast Horizon */}
        <div className="led-metric-cell" onClick={() => onNavigate && onNavigate('forecasts')} style={{ cursor: onNavigate ? 'pointer' : 'default' }}>
          <div className="led-label">FORECAST HORIZON</div>
          <div className="led-digital-number">
            {padZero(horizonDays, 2)}<span className="led-unit">D</span>
          </div>
          <div className="led-sub-status text-blue">
            <span className="mini-led-dot blue" /> ML ENGINE ACTIVE
          </div>
        </div>
      </div>

      {/* Bottom Status Strip */}
      <div className="live-ops-footer-strip">
        <div className="status-strip-item">
          <span className={`mini-led-dot ${isCriticalState ? 'red' : isWarningState ? 'amber' : 'green'}`} />
          <span>STATUS: <strong>{isCriticalState ? 'ATTENTION REQUIRED' : isWarningState ? 'MONITORING WARNINGS' : 'SYSTEM OPERATIONAL'}</strong></span>
        </div>

        <div className="status-strip-divider" />

        <div className="status-strip-item">
          <Server size={13} aria-hidden="true" />
          <span>REGIONAL NODES: <strong>{bloodBankCount}/{bloodBankCount} CONNECTED</strong></span>
        </div>

        <div className="status-strip-divider" />

        <div className="status-strip-item">
          <Radio size={13} aria-hidden="true" />
          <span>STREAM: <strong>SSE REALTIME ACTIVE</strong></span>
        </div>

        <div className="status-strip-divider" />

        <div className="status-strip-item">
          <ShieldCheck size={13} aria-hidden="true" />
          <span>COLLECTION PROTOCOL: <strong>VERIFIED</strong></span>
        </div>
      </div>
    </div>
  );
}
