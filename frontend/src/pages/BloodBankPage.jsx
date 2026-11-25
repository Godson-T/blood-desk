import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Clock, Package } from 'lucide-react';
import LiveOperationsConsole from '../components/LiveOperationsConsole';
import NeedsAttention from '../components/NeedsAttention';
import ExpiryMonitor from '../components/ExpiryMonitor';
import { InventoryBarChart, BloodGroupStatusTable } from '../components/Charts';
import { ExpiryAlertsTable, ShortageAlertsTable } from '../components/AlertsTable';
import RedistributionPanel from '../components/RedistributionPanel';
import { getRequests, fulfillRequest, getBloodBanks } from '../services/api';

export default function BloodBankPage({ data, activePage, onNavigate }) {
  const [requests, setRequests] = useState([]);
  const [banks, setBanks] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const now = new Date();
  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const load = useCallback(async () => {
    try {
      const [reqs, bankList] = await Promise.all([getRequests(), getBloodBanks()]);
      setRequests(reqs);
      setBanks(bankList);
    } catch (e) {
      setError('Could not load requests.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleFulfill = async (reqId, bankId) => {
    if (!bankId) return;
    setBusyId(reqId);
    try {
      await fulfillRequest(reqId, bankId);
      await load();
    } catch (e) {
      setError('Could not fulfil that request.');
    } finally {
      setBusyId(null);
    }
  };

  const pending = requests.filter((r) => r.status === 'pending');

  const inventorySection = (
    <>
      <section className="section-row">
        <InventoryBarChart inventoryByGroup={data.inventory_by_group} />
        <ExpiryMonitor alerts={data.expiry_alerts} onNavigate={onNavigate} />
      </section>

      <section className="section">
        <BloodGroupStatusTable inventoryByGroup={data.inventory_by_group} />
      </section>

      {activePage === 'inventory' && (
        <section className="section">
          <div className="table-card">
            <div className="table-card-header">
              <div>
                <h2>Inventory Breakdown by Blood Group</h2>
                <p>Detailed unit counts, minimum safety buffers, and batch shelf lives</p>
              </div>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Blood Group</th>
                    <th className="num-col">Total Units</th>
                    <th className="num-col">Expiring in ≤ 7 Days</th>
                    <th>Soonest Expiry</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inventory_by_group.map((item) => {
                    const isWatch = item.units_expiring_soon > 0;
                    return (
                      <tr key={item.blood_group}>
                        <td>
                          <span className="badge badge-info">{item.blood_group}</span>
                        </td>
                        <td className="num-col">
                          <strong className="mono">{item.total_quantity} units</strong>
                        </td>
                        <td className="num-col" style={{ color: isWatch ? 'var(--color-amber)' : 'inherit', fontWeight: isWatch ? '600' : 'normal' }}>
                          <span className="mono">{item.units_expiring_soon} units</span>
                        </td>
                        <td className="mono">{item.expiry_date_soonest || '—'}</td>
                        <td>
                          <span className={`status-pill ${isWatch ? 'status-watch' : 'status-healthy'}`}>
                            <span className="dot" /> {isWatch ? 'Watch Expiry' : 'Healthy'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </>
  );

  const requestsSection = (
    <section className="section">
      <div className="table-card">
        <div className="table-card-header">
          <div>
            <h2>Pending Hospital Requisitions</h2>
            <p>Clinical emergency and standard blood requests awaiting fulfillment allocation</p>
          </div>
          {pending.length > 0 && (
            <span className="badge badge-warning">{pending.length} Pending</span>
          )}
        </div>

        {error && <div className="alert-banner alert-critical">{error}</div>}

        {pending.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <CheckCircle2 size={24} style={{ color: 'var(--color-green)' }} aria-hidden="true" />
            </div>
            <div className="empty-state-title">No pending hospital requests</div>
            <div className="empty-state-desc">All blood supply requisitions have been fulfilled and dispatched.</div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Blood Group</th>
                  <th className="num-col">Quantity</th>
                  <th>Priority Level</th>
                  <th>Fulfillment Source</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((request) => (
                  <tr key={request.id}>
                    <td className="mono">#{request.id}</td>
                    <td>
                      <span className="badge badge-info">{request.blood_group}</span>
                    </td>
                    <td className="num-col">
                      <strong className="mono">{request.quantity} units</strong>
                    </td>
                    <td>
                      <span className={`status-pill ${request.priority === 'urgent' ? 'status-critical' : 'status-healthy'}`}>
                        <span className="dot" /> {request.priority === 'urgent' ? 'URGENT STAT' : 'Normal'}
                      </span>
                    </td>
                    <td>
                      <select
                        defaultValue=""
                        disabled={busyId === request.id}
                        onChange={(event) => handleFulfill(request.id, Number(event.target.value))}
                        style={{ minWidth: '180px', padding: '4px 8px', fontSize: '12px' }}
                      >
                        <option value="" disabled>Select inventory node…</option>
                        {banks.map((bank) => (
                          <option key={bank.id} value={bank.id}>{bank.name}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );

  return (
    <>
      {activePage === 'dashboard' && (
        <>
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Blood Bank Operations</h2>
              <p>Facility stock control, triage alerts, and hospital request processing</p>
            </div>
            <div className="dashboard-header-meta">
              <span className="meta-item">
                <Clock size={14} aria-hidden="true" />
                <span>Last updated <strong>{timeString}</strong></span>
              </span>
            </div>
          </div>

          <LiveOperationsConsole
            summary={data.summary}
            bloodBankCount={data.blood_banks?.length || 4}
            onNavigate={onNavigate}
          />

          <NeedsAttention
            expiryAlerts={data.expiry_alerts}
            shortageAlerts={data.shortage_alerts}
            onNavigate={onNavigate}
          />

          {inventorySection}
        </>
      )}

      {activePage === 'inventory' && (
        <>
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Inventory Management</h2>
              <p>Current stocks, reserve thresholds, and lot tracking</p>
            </div>
          </div>
          {inventorySection}
        </>
      )}

      {activePage === 'requests' && requestsSection}

      {activePage === 'alerts' && (
        <>
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Operational Alerts</h2>
              <p>Impending expirations and reserve shortfall risks</p>
            </div>
          </div>
          <section className="section">
            <ExpiryAlertsTable alerts={data.expiry_alerts} />
          </section>
          <section className="section">
            <ShortageAlertsTable alerts={data.shortage_alerts} />
          </section>
        </>
      )}

      {activePage === 'redist' && (
        <section className="section">
          <RedistributionPanel recommendations={data.redistribution_recs} />
        </section>
      )}
    </>
  );
}
