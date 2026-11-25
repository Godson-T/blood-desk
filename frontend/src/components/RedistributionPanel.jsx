import React from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Truck } from 'lucide-react';

export default function RedistributionPanel({ recommendations = [] }) {
  if (!recommendations?.length) {
    return (
      <div className="table-card">
        <div className="table-card-header">
          <div>
            <h2>Redistribution Recommendations</h2>
            <p>Inter-facility logistics to balance surplus stock against impending regional shortages</p>
          </div>
        </div>
        <div className="empty-state">
          <CheckCircle2 size={24} className="check-icon" style={{ color: 'var(--color-green)' }} aria-hidden="true" />
          <div className="empty-state-title">Inventory is currently balanced</div>
          <div className="empty-state-desc">No inter-facility redistribution transfers are required at this time.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="table-card-header">
        <div>
          <h2>Redistribution Recommendations</h2>
          <p>Automated transfer protocols — requiring clinical administrator review & sign-off</p>
        </div>
        <span className="badge badge-info">
          <Truck size={13} aria-hidden="true" /> {recommendations.length} Action{recommendations.length === 1 ? '' : 's'}
        </span>
      </div>

      <div style={{ padding: 'var(--space-3) var(--space-5)', background: 'var(--color-surface-subtle)', borderBottom: '1px solid var(--color-border)', fontSize: '12px', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ShieldCheck size={16} style={{ color: 'var(--color-blue)', flexShrink: 0 }} aria-hidden="true" />
        <span>
          <strong>Clinical Verification Protocol:</strong> Transfers optimize shelf-life utilization. No physical transfer is dispatched automatically.
        </span>
      </div>

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>Source Facility (From)</th>
              <th>Destination Facility (To)</th>
              <th>Group</th>
              <th className="num-col">Transfer Qty</th>
              <th>Urgency</th>
              <th className="num-col">Algorithm Confidence</th>
              <th>Optimization Rationale</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {recommendations.map((r, i) => {
              const isHigh = r.expiry_urgency === 'HIGH' || r.expiry_urgency === 'CRITICAL';
              return (
                <tr key={i}>
                  <td>
                    <strong>{r.from_bank_name}</strong>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ArrowRight size={13} style={{ color: 'var(--color-text-muted)' }} aria-hidden="true" />
                      <strong>{r.to_bank_name}</strong>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-info">{r.blood_group}</span>
                  </td>
                  <td className="num-col">
                    <strong>{r.recommended_quantity} units</strong>
                  </td>
                  <td>
                    <span className={`status-pill ${isHigh ? 'status-critical' : 'status-warning'}`}>
                      <span className="dot" /> {r.expiry_urgency}
                    </span>
                  </td>
                  <td className="num-col">
                    <span className="mono" style={{ fontWeight: '600' }}>
                      {(r.confidence * 100).toFixed(0)}%
                    </span>
                  </td>
                  <td className="explain">{r.reason}</td>
                  <td>
                    <button type="button" className="btn btn-primary btn-sm">
                      Authorize
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
