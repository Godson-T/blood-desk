import React, { useState, useMemo } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Filter } from 'lucide-react';

const EXPIRY_PAGE_SIZE = 10;

// ---------------------------------------------------------------------------
//  Expiry Alerts Table (Filterable, Actionable, Clinical)
// ---------------------------------------------------------------------------
export function ExpiryAlertsTable({ alerts = [] }) {
  const [page, setPage] = useState(1);
  const [severityFilter, setSeverityFilter] = useState('ALL');

  const filteredAlerts = useMemo(() => {
    if (severityFilter === 'ALL') return alerts;
    return alerts.filter((a) => (a.severity || '').toLowerCase() === severityFilter.toLowerCase());
  }, [alerts, severityFilter]);

  if (!alerts?.length) {
    return (
      <div className="table-card">
        <div className="table-card-header">
          <div>
            <h2>Units Approaching Expiration</h2>
            <p>Inventory requiring priority allocation within 7 days</p>
          </div>
        </div>
        <div className="empty-state">
          <div className="empty-state-title">No units expiring within 7 days</div>
          <div className="empty-state-desc">All blood products across registered banks are safe from near-term expiration.</div>
        </div>
      </div>
    );
  }

  const pageCount = Math.max(1, Math.ceil(filteredAlerts.length / EXPIRY_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const firstIndex = (currentPage - 1) * EXPIRY_PAGE_SIZE;
  const lastIndex = Math.min(firstIndex + EXPIRY_PAGE_SIZE, filteredAlerts.length);
  const visibleAlerts = filteredAlerts.slice(firstIndex, lastIndex);

  return (
    <div className="table-card">
      <div className="table-card-header">
        <div>
          <h2>Units Approaching Expiration</h2>
          <p>Inventory requiring priority allocation or transfer within 7 days</p>
        </div>

        {/* Severity Filter Controls */}
        <div className="filter-button-group" role="group" aria-label="Filter alerts by severity">
          <button
            type="button"
            className={`filter-btn ${severityFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => { setSeverityFilter('ALL'); setPage(1); }}
          >
            All ({alerts.length})
          </button>
          <button
            type="button"
            className={`filter-btn ${severityFilter === 'critical' ? 'active' : ''}`}
            onClick={() => { setSeverityFilter('critical'); setPage(1); }}
          >
            Critical ({alerts.filter(a => a.severity === 'critical').length})
          </button>
          <button
            type="button"
            className={`filter-btn ${severityFilter === 'warning' ? 'active' : ''}`}
            onClick={() => { setSeverityFilter('warning'); setPage(1); }}
          >
            Warning ({alerts.filter(a => a.severity !== 'critical').length})
          </button>
        </div>
      </div>

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>Blood Bank</th>
              <th>Group</th>
              <th className="num-col">Quantity</th>
              <th>Expiry Date</th>
              <th className="num-col">Days Left</th>
              <th>Severity</th>
              <th>Clinical Protocol / Explanation</th>
            </tr>
          </thead>
          <tbody>
            {visibleAlerts.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--color-text-muted)' }}>
                  No alerts match the selected severity filter.
                </td>
              </tr>
            ) : (
              visibleAlerts.map((alert, index) => {
                const isCrit = alert.severity === 'critical' || alert.days_until_expiry <= 2;
                return (
                  <tr key={`${alert.blood_bank_id}-${alert.blood_group}-${alert.expiry_date}-${index}`}>
                    <td><strong>{alert.blood_bank_name}</strong></td>
                    <td>
                      <span className="badge badge-info">{alert.blood_group}</span>
                    </td>
                    <td className="num-col"><strong>{alert.quantity_at_risk} units</strong></td>
                    <td className="mono">{alert.expiry_date}</td>
                    <td className="num-col" style={{ color: isCrit ? 'var(--color-red)' : 'var(--color-amber)', fontWeight: '600' }}>
                      {alert.days_until_expiry}d
                    </td>
                    <td>
                      <span className={`status-pill ${isCrit ? 'status-critical' : 'status-warning'}`}>
                        <span className="dot" /> {isCrit ? 'Critical' : 'Warning'}
                      </span>
                    </td>
                    <td className="explain">{alert.explanation}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-3) var(--space-5)', borderTop: '1px solid var(--color-border)', fontSize: '12px', color: 'var(--color-text-secondary)', background: 'var(--color-surface-subtle)' }}>
          <span>
            Showing <strong>{firstIndex + 1}–{lastIndex}</strong> of <strong>{filteredAlerts.length}</strong> alerts
          </span>
          <nav className="expiry-pagination" aria-label="Alert pages" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage === 1}
            >
              <ChevronLeft size={14} aria-hidden="true" /> Prev
            </button>
            <span className="mono">Page {currentPage} of {pageCount}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage === pageCount}
            >
              Next <ChevronRight size={14} aria-hidden="true" />
            </button>
          </nav>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
//  Shortage Alerts Table
// ---------------------------------------------------------------------------
export function ShortageAlertsTable({ alerts = [] }) {
  if (!alerts?.length) {
    return (
      <div className="table-card">
        <div className="table-card-header">
          <h2>Potential Shortages & Stockout Risks</h2>
        </div>
        <div className="empty-state">
          <div className="empty-state-title">No shortage risks detected</div>
          <div className="empty-state-desc">All blood banks have sufficient inventory to meet projected 14-day demands.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="table-card-header">
        <div>
          <h2>Potential Shortages & Stockout Risks</h2>
          <p>Facilities projected to deplete blood reserves below minimum buffer levels</p>
        </div>
        <span className="badge badge-critical">{alerts.length} Risk{alerts.length === 1 ? '' : 's'} Detected</span>
      </div>

      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th>Blood Bank</th>
              <th>Group</th>
              <th className="num-col">Projected Demand</th>
              <th className="num-col">Current Stock</th>
              <th className="num-col">Deficit / Shortage</th>
              <th>Severity</th>
              <th>Operational Action</th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((a, i) => (
              <tr key={i}>
                <td><strong>{a.blood_bank_name}</strong></td>
                <td>
                  <span className="badge badge-critical">{a.blood_group}</span>
                </td>
                <td className="num-col">{Math.round(a.predicted_demand)} units</td>
                <td className="num-col">{a.available_stock} units</td>
                <td className="num-col" style={{ color: 'var(--color-red)', fontWeight: '700' }}>
                  -{Math.round(a.shortage_amount)} units
                </td>
                <td>
                  <span className="status-pill status-critical">
                    <span className="dot" /> {a.severity ? a.severity.toUpperCase() : 'CRITICAL'}
                  </span>
                </td>
                <td className="explain">{a.explanation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
