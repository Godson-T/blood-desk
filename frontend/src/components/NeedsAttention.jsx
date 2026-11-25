import React from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, ShieldAlert } from 'lucide-react';

export default function NeedsAttention({ expiryAlerts = [], shortageAlerts = [], onNavigate }) {
  // Extract critical & high-urgency operational items
  const criticalShortages = shortageAlerts.map(a => ({
    type: 'shortage',
    severity: a.severity || 'critical',
    blood_group: a.blood_group,
    facility: a.blood_bank_name,
    headline: `Projected shortage of ${Math.round(a.shortage_amount || 0)} units`,
    sub: `${a.blood_bank_name} · Available: ${a.available_stock} units, Predicted demand: ${Math.round(a.predicted_demand)} units`,
    targetTab: 'alerts',
    days: null,
  }));

  const urgentExpiries = expiryAlerts
    .filter(a => a.days_until_expiry <= 3 || a.severity === 'critical')
    .slice(0, 4)
    .map(a => ({
      type: 'expiry',
      severity: a.severity || (a.days_until_expiry <= 2 ? 'critical' : 'warning'),
      blood_group: a.blood_group,
      facility: a.blood_bank_name,
      headline: `${a.quantity_at_risk} units expiring in ${a.days_until_expiry} day${a.days_until_expiry === 1 ? '' : 's'}`,
      sub: `${a.blood_bank_name} · Expiry date: ${a.expiry_date}`,
      targetTab: 'alerts',
      days: a.days_until_expiry,
    }));

  const attentionItems = [...criticalShortages, ...urgentExpiries].slice(0, 5);
  const totalCount = criticalShortages.length + urgentExpiries.length;
  const hasCritical = attentionItems.some(i => i.severity === 'critical');

  return (
    <div className="needs-attention-panel">
      <div className="needs-attention-header">
        <h3>
          <ShieldAlert size={16} className={hasCritical ? 'text-critical' : 'text-warning'} aria-hidden="true" />
          Needs Attention
        </h3>
        {totalCount > 0 ? (
          <span className={`needs-attention-count ${hasCritical ? 'critical' : ''}`}>
            {totalCount} {totalCount === 1 ? 'Action required' : 'Actions required'}
          </span>
        ) : (
          <span className="status-pill status-healthy">
            <span className="dot" /> Operational
          </span>
        )}
      </div>

      {attentionItems.length === 0 ? (
        <div className="attention-empty-state">
          <CheckCircle2 size={20} className="check-icon" aria-hidden="true" />
          <div>
            <div className="empty-state-title">No critical actions required</div>
            <div className="empty-state-desc">Inventory is currently within operational thresholds across all facilities.</div>
          </div>
        </div>
      ) : (
        <div className="needs-attention-list">
          {attentionItems.map((item, index) => (
            <div key={index} className="needs-attention-item">
              <div className="attention-item-left">
                <span className="attention-group-badge">{item.blood_group}</span>
                <div className="attention-details">
                  <div className="attention-headline">{item.headline}</div>
                  <div className="attention-sub">{item.sub}</div>
                </div>
              </div>

              <div className="attention-item-right">
                <span className={`status-pill status-${item.severity}`}>
                  <span className="dot" /> {item.severity === 'critical' ? 'Critical' : 'Warning'}
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => onNavigate(item.targetTab)}
                  >
                    View <ChevronRight size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
