import React, { useEffect, useState, useCallback } from 'react';
import { getRequests, createRequest, getDashboard } from '../services/api';
import { CheckCircle2, Clock, PlusCircle } from 'lucide-react';

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export default function HospitalPage({ activePage }) {
  const [requests, setRequests] = useState([]);
  const [stock, setStock] = useState([]);
  const [form, setForm] = useState({ blood_group: 'O+', quantity: 2, priority: 'normal' });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    try {
      const [reqs, dash] = await Promise.all([getRequests(), getDashboard()]);
      setRequests(reqs);
      setStock(dash.inventory_by_group);
    } catch (e) {
      setMessage({ type: 'critical', text: 'Could not load hospital data.' });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      await createRequest(form);
      setMessage({ type: 'success', text: `Requisition submitted successfully for ${form.quantity} unit(s) of ${form.blood_group}.` });
      await load();
    } catch (err) {
      setMessage({ type: 'critical', text: 'Could not submit the requisition. Please verify connection.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {activePage === 'new-request' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>New Blood Product Requisition</h2>
              <p>Dispatch automated requisition across the connected regional blood banking network</p>
            </div>
          </div>

          <div className="card" style={{ maxWidth: '640px' }}>
            <div className="card-header-row">
              <h3>Requisition Details</h3>
              <span className="badge badge-info">Clinical Protocol</span>
            </div>

            {message && <div className={`alert-banner alert-${message.type}`}>{message.text}</div>}

            <form onSubmit={handleSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                <div className="form-group">
                  <label htmlFor="blood_group">Blood Product Type / Group</label>
                  <select
                    id="blood_group"
                    value={form.blood_group}
                    onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                  >
                    {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="quantity">Required Quantity (Units)</label>
                  <input
                    id="quantity"
                    type="number"
                    min={1}
                    max={50}
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="priority">Clinical Urgency / Priority Level</label>
                <select
                  id="priority"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                >
                  <option value="normal">Normal (Standard Inpatient Reserve)</option>
                  <option value="urgent">Urgent STAT (Trauma / Surgical Emergency)</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)' }}>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  <PlusCircle size={15} aria-hidden="true" />
                  {submitting ? 'Submitting Requisition…' : 'Submit Clinical Request'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {activePage === 'requests' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Hospital Requisition History</h2>
              <p>Status tracking and fulfillment verification for all submitted hospital orders</p>
            </div>
          </div>

          <div className="table-card">
            <div className="table-card-header">
              <h2>Requisition Log</h2>
              <span className="badge badge-info">{requests.length} Orders Logged</span>
            </div>

            {requests.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">No requisitions submitted yet</div>
                <div className="empty-state-desc">Use the New Request tab to initiate a blood product requisition.</div>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Requisition #</th>
                      <th>Blood Group</th>
                      <th className="num-col">Quantity</th>
                      <th>Priority Level</th>
                      <th>Fulfillment Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((r) => {
                      const isUrgent = r.priority === 'urgent';
                      const isFulfilled = r.status === 'fulfilled';
                      return (
                        <tr key={r.id}>
                          <td className="mono">#{r.id}</td>
                          <td>
                            <span className="badge badge-info">{r.blood_group}</span>
                          </td>
                          <td className="num-col"><strong>{r.quantity} units</strong></td>
                          <td>
                            <span className={`status-pill ${isUrgent ? 'status-critical' : 'status-healthy'}`}>
                              <span className="dot" /> {isUrgent ? 'URGENT STAT' : 'Normal'}
                            </span>
                          </td>
                          <td>
                            <span className={`status-pill ${isFulfilled ? 'status-healthy' : 'status-warning'}`}>
                              <span className="dot" /> {isFulfilled ? 'Fulfilled' : 'Pending Allocation'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {activePage === 'stock' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Regional Blood Inventory Status</h2>
              <p>Aggregated blood product reserves across the regional network</p>
            </div>
          </div>

          <div className="table-card">
            <div className="table-card-header">
              <h2>Regional Availability by Blood Group</h2>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Blood Group</th>
                    <th className="num-col">Total Available Units</th>
                    <th className="num-col">Units Expiring ≤ 7 Days</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stock.map((s) => {
                    const isWatch = s.units_expiring_soon > 0;
                    return (
                      <tr key={s.blood_group}>
                        <td>
                          <span className="badge badge-info">{s.blood_group}</span>
                        </td>
                        <td className="num-col"><strong>{s.total_quantity?.toLocaleString()} units</strong></td>
                        <td className="num-col" style={{ color: isWatch ? 'var(--color-amber)' : 'inherit' }}>
                          {s.units_expiring_soon} units
                        </td>
                        <td>
                          <span className={`status-pill ${isWatch ? 'status-watch' : 'status-healthy'}`}>
                            <span className="dot" /> {isWatch ? 'Watch Expiry' : 'Healthy Stock'}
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
}
