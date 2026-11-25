import React, { useEffect, useState, useCallback } from 'react';
import { HeartHandshake, MapPin, PlusCircle, Users } from 'lucide-react';
import { createDonor, getBloodBanks, getMyRewards } from '../services/api';
import { DonorRewardsPanel } from '../components/DonorRewards';

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export default function DonorPage({ activePage }) {
  const [rewards, setRewards] = useState(null);
  const [centers, setCenters] = useState([]);
  const [form, setForm] = useState({ name: '', phone: '', blood_group: 'O+', city: '' });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    try {
      const [rewardSummary, bankList] = await Promise.all([getMyRewards(), getBloodBanks()]);
      setRewards(rewardSummary);
      setCenters(bankList);
    } catch (e) {
      setMessage({ type: 'critical', text: 'Could not load donor data.' });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.phone || !form.city) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await createDonor(form);
      setMessage({ type: 'success', text: `Registration confirmed for ${form.name}. You are registered in the regional donor registry.` });
      setForm({ name: '', phone: '', blood_group: 'O+', city: '' });
      await load();
    } catch (err) {
      setMessage({ type: 'critical', text: 'Could not complete registration. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {activePage === 'donate' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Register as an Active Blood Donor</h2>
              <p>Join the regional clinical donor registry to save lives and earn BB Community Coins</p>
            </div>
          </div>

          <div className="card" style={{ maxWidth: '640px' }}>
            <div className="card-header-row">
              <h3>Donor Profile Enrollment</h3>
              <span className="badge badge-info">Community Registry</span>
            </div>

            {message && <div className={`alert-banner alert-${message.type}`}>{message.text}</div>}

            <form onSubmit={handleSubmit}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                <div className="form-group">
                  <label htmlFor="name">Full Legal Name</label>
                  <input
                    id="name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Sarah Jenkins"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="phone">Contact Phone Number</label>
                  <input
                    id="phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="e.g. +1 (555) 234-5678"
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
                <div className="form-group">
                  <label htmlFor="blood_group">Blood Group</label>
                  <select
                    id="blood_group"
                    value={form.blood_group}
                    onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                  >
                    {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="city">City / Jurisdiction</label>
                  <input
                    id="city"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="e.g. Springfield"
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-4)' }}>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  <HeartHandshake size={15} aria-hidden="true" />
                  {submitting ? 'Registering…' : 'Register as Donor'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {activePage === 'centers' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Certified Blood Donation Centers</h2>
              <p>Find clinical blood banks and authorized collection facilities nearby</p>
            </div>
          </div>

          <div className="table-card">
            <div className="table-card-header">
              <h2>Collection Centers</h2>
              <span className="badge badge-info">{centers.length} Centers Active</span>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Center Name</th>
                    <th>City / Location</th>
                    <th>Direct Contact</th>
                    <th>Operational Status</th>
                  </tr>
                </thead>
                <tbody>
                  {centers.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <MapPin size={15} style={{ color: 'var(--color-blue)' }} aria-hidden="true" />
                          <strong>{c.name}</strong>
                        </div>
                      </td>
                      <td>{c.city}</td>
                      <td className="mono">{c.contact || '—'}</td>
                      <td>
                        <span className="status-pill status-healthy">
                          <span className="dot" /> Accepting Donors
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {activePage === 'history' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>My Donation History</h2>
              <p>Verified clinical donation records and coin award log</p>
            </div>
          </div>

          <div className="table-card">
            <div className="table-card-header">
              <h2>Verified Donations</h2>
            </div>
            {!rewards ? (
              <div className="empty-state">Loading donation history…</div>
            ) : rewards.donations.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">No verified donations yet</div>
                <div className="empty-state-desc">Your clinical records will appear here once verified by a blood bank node.</div>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Donation Date</th>
                      <th className="num-col">BB Coins Earned</th>
                      <th>Verifying Facility</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rewards.donations.map((donation) => (
                      <tr key={donation.id}>
                        <td className="mono">{donation.donated_on}</td>
                        <td className="num-col" style={{ color: 'var(--color-green)', fontWeight: '600' }}>
                          +{donation.coins_awarded} coins
                        </td>
                        <td>{donation.verified_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {activePage === 'rewards' && (
        <section className="section">
          <div className="dashboard-header">
            <div className="dashboard-header-main">
              <h2>Donor Rewards & Milestones</h2>
              <p>Redeem your earned BB Coins for community recognition and verified rewards</p>
            </div>
          </div>
          <DonorRewardsPanel rewards={rewards} />
        </section>
      )}
    </>
  );
}
