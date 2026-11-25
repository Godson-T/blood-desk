import React from 'react';
import { AlertCircle, ArrowRight, Clock } from 'lucide-react';

const padZero = (num, len = 2) => String(num || 0).padStart(len, '0');

export default function ExpiryMonitor({ alerts = [], onNavigate }) {
  // Sort by urgency (shortest days until expiry first)
  const sortedExpiries = [...alerts]
    .sort((a, b) => a.days_until_expiry - b.days_until_expiry)
    .slice(0, 5);

  return (
    <div className="card expiry-monitor-widget">
      <div className="card-header-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={15} style={{ color: 'var(--color-amber)' }} aria-hidden="true" />
          <h3 style={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '13px', fontWeight: '700' }}>
            Expiry Monitor
          </h3>
        </div>

        {alerts.length > 0 && onNavigate && (
          <button
            type="button"
            className="btn-text"
            onClick={() => onNavigate('alerts')}
            style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            View all ({alerts.length}) <ArrowRight size={12} aria-hidden="true" />
          </button>
        )}
      </div>

      {sortedExpiries.length === 0 ? (
        <div className="empty-state" style={{ padding: 'var(--space-5) var(--space-3)' }}>
          <div className="empty-state-title" style={{ fontSize: '13px' }}>Zero impending batch expiries</div>
          <div className="empty-state-desc">All stocked units maintain &gt;7 days shelf life.</div>
        </div>
      ) : (
        <div className="expiry-monitor-list">
          {sortedExpiries.map((item, idx) => {
            const isCrit = item.days_until_expiry <= 2 || item.severity === 'critical';
            return (
              <div key={idx} className="expiry-monitor-row">
                <div className="expiry-group-box">
                  <span className="mono" style={{ fontWeight: '700', fontSize: '13px' }}>{item.blood_group}</span>
                </div>

                <div className="expiry-qty-box">
                  <span className="digital-number-sm">{padZero(item.quantity_at_risk, 2)}</span>
                  <span className="digital-unit-sm">UNITS</span>
                </div>

                <div className="expiry-days-box">
                  <span className={`digital-number-sm ${isCrit ? 'text-red' : 'text-amber'}`}>
                    {padZero(item.days_until_expiry, 2)}
                  </span>
                  <span className="digital-unit-sm">DAYS</span>
                </div>

                <div className="expiry-status-box">
                  <span className={`status-pill ${isCrit ? 'status-critical' : 'status-warning'}`}>
                    <span className="dot" /> {isCrit ? 'CRITICAL' : 'WARNING'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
