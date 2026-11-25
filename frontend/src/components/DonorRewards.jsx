import React, { useCallback, useEffect, useState } from 'react';
import { Award, Coins, Gift, UserCheck } from 'lucide-react';
import { getAdminDonorRewards, recordDonorDonation } from '../services/api';

const FIRST_REWARD = 1000;
const GIFT_CARD_REWARD = 10000;
const formatCoins = (value) => new Intl.NumberFormat().format(value || 0);

export function DonorRewardsPanel({ rewards }) {
  if (!rewards) return <div className="card">Loading rewards…</div>;

  const coins = rewards.bb_coins || 0;
  const nextMilestone = coins < FIRST_REWARD
    ? FIRST_REWARD
    : coins < GIFT_CARD_REWARD
      ? GIFT_CARD_REWARD
      : GIFT_CARD_REWARD;
  const nextRewardName = coins < FIRST_REWARD ? 'shirt and notebook' : 'Amazon gift card';

  return (
    <section className="donor-rewards" style={{ display: 'grid', gap: 'var(--space-5)' }}>
      {!rewards.donor && (
        <div className="alert-banner alert-info" role="status">
          Register your donor profile first to start earning BB coins.
        </div>
      )}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: 'var(--radius-sm)', background: 'var(--color-blue-soft)', border: '1px solid rgba(var(--color-blue-rgb), 0.3)', display: 'grid', placeItems: 'center', color: 'var(--color-blue)' }}>
            <Coins size={22} aria-hidden="true" />
          </div>
          <div>
            <div className="kpi-label">Verified Balance</div>
            <div style={{ fontSize: '26px', fontWeight: '700', color: 'var(--color-text)', fontFamily: 'var(--font-mono)' }}>
              {formatCoins(coins)} <span style={{ fontSize: '13px', fontWeight: '500', color: 'var(--color-text-secondary)' }}>BB Coins</span>
            </div>
          </div>
        </div>
        <p style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginTop: 'var(--space-3)' }}>
          Earn 100 BB coins for every clinical donation verified by a blood bank administrator.
        </p>
        {coins < GIFT_CARD_REWARD && (
          <div style={{ fontSize: '12px', color: 'var(--color-blue)', marginTop: 'var(--space-2)', fontWeight: '500' }}>
            {formatCoins(nextMilestone - coins)} more coins to unlock the {nextRewardName}.
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
        <div className="card" style={{ background: coins >= FIRST_REWARD ? 'var(--color-green-soft)' : 'var(--color-surface)', borderColor: coins >= FIRST_REWARD ? 'rgba(var(--color-green-rgb), 0.3)' : 'var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: coins >= FIRST_REWARD ? 'var(--color-green)' : 'var(--color-amber)', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <Award size={16} aria-hidden="true" />
            <span>{coins >= FIRST_REWARD ? 'Milestone Unlocked' : '1,000 BB Coins'}</span>
          </div>
          <h3 style={{ margin: 'var(--space-2) 0' }}>Donor Shirt + Field Notebook</h3>
          <div style={{ width: '100%', height: '4px', background: 'var(--color-surface-elevated)', borderRadius: '2px', overflow: 'hidden', margin: 'var(--space-3) 0' }}>
            <div style={{ width: `${Math.min(100, (coins / FIRST_REWARD) * 100)}%`, height: '100%', background: coins >= FIRST_REWARD ? 'var(--color-green)' : 'var(--color-blue)' }} />
          </div>
          <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
            {coins >= FIRST_REWARD ? 'Eligible for dispatch' : `${formatCoins(Math.min(coins, FIRST_REWARD))} / ${formatCoins(FIRST_REWARD)} coins`}
          </p>
        </div>

        <div className="card" style={{ background: coins >= GIFT_CARD_REWARD ? 'var(--color-green-soft)' : 'var(--color-surface)', borderColor: coins >= GIFT_CARD_REWARD ? 'rgba(var(--color-green-rgb), 0.3)' : 'var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: coins >= GIFT_CARD_REWARD ? 'var(--color-green)' : 'var(--color-amber)', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <Gift size={16} aria-hidden="true" />
            <span>{coins >= GIFT_CARD_REWARD ? 'Milestone Unlocked' : '10,000 BB Coins'}</span>
          </div>
          <h3 style={{ margin: 'var(--space-2) 0' }}>Amazon Gift Card (Value: $1,000)</h3>
          <div style={{ width: '100%', height: '4px', background: 'var(--color-surface-elevated)', borderRadius: '2px', overflow: 'hidden', margin: 'var(--space-3) 0' }}>
            <div style={{ width: `${Math.min(100, (coins / GIFT_CARD_REWARD) * 100)}%`, height: '100%', background: coins >= GIFT_CARD_REWARD ? 'var(--color-green)' : 'var(--color-blue)' }} />
          </div>
          <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
            {coins >= GIFT_CARD_REWARD ? 'Eligible for dispatch' : `${formatCoins(Math.min(coins, GIFT_CARD_REWARD))} / ${formatCoins(GIFT_CARD_REWARD)} coins`}
          </p>
        </div>
      </div>

      <div className="table-card">
        <div className="table-card-header">
          <h2>Verified Donation Log</h2>
        </div>
        {rewards.donations.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No verified donations yet</div>
            <div className="empty-state-desc">Your balance updates automatically once a donation is logged by the facility.</div>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="num-col">BB Coins Awarded</th>
                  <th>Clinical Verifier</th>
                </tr>
              </thead>
              <tbody>
                {rewards.donations.map((donation) => (
                  <tr key={donation.id}>
                    <td className="mono">{donation.donated_on}</td>
                    <td className="num-col" style={{ color: 'var(--color-green)', fontWeight: '600' }}>
                      +{formatCoins(donation.coins_awarded)}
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
  );
}

export function AdminDonorRewardsPanel() {
  const [donors, setDonors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyDonorId, setBusyDonorId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setDonors(await getAdminDonorRewards());
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Could not load donor rewards.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRecordDonation = async (donor) => {
    setBusyDonorId(donor.id);
    setError('');
    setNotice('');
    try {
      const result = await recordDonorDonation(donor.id);
      setNotice(`${donor.name} credited with ${formatCoins(result.coins_awarded)} BB coins.`);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.detail || 'Could not record this donation.');
    } finally {
      setBusyDonorId(null);
    }
  };

  const totalCoins = donors.reduce((total, donor) => total + donor.bb_coins, 0);
  const donorsWithRewards = donors.filter((donor) => donor.bb_coins >= FIRST_REWARD).length;

  return (
    <section className="section">
      <div className="dashboard-header">
        <div className="dashboard-header-main">
          <h2>Donor Community Points & Rewards Ledger</h2>
          <p>Record verified donations and manage community engagement incentives</p>
        </div>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 'var(--space-6)' }}>
        <div className="kpi-card kpi-info">
          <span className="kpi-label">Registered Donors</span>
          <div className="kpi-value">{donors.length}</div>
          <div className="kpi-context">Active community profiles</div>
        </div>

        <div className="kpi-card kpi-success">
          <span className="kpi-label">BB Coins Issued</span>
          <div className="kpi-value">{formatCoins(totalCoins)}</div>
          <div className="kpi-context">Lifetime points awarded</div>
        </div>

        <div className="kpi-card kpi-info">
          <span className="kpi-label">Milestones Unlocked</span>
          <div className="kpi-value">{donorsWithRewards}</div>
          <div className="kpi-context">Eligible reward claims</div>
        </div>
      </div>

      {error && <div className="alert-banner alert-critical" role="alert">{error}</div>}
      {notice && <div className="alert-banner alert-success" role="status">{notice}</div>}

      <div className="table-card">
        <div className="table-card-header">
          <div>
            <h2>Donor Rewards Master Ledger</h2>
            <p>100 BB coins awarded per confirmed donation (limit 1 per day per donor)</p>
          </div>
          <span className="badge badge-info">{donors.length} Donors Active</span>
        </div>

        {loading ? (
          <div className="empty-state">Loading donor community ledger…</div>
        ) : donors.length === 0 ? (
          <div className="empty-state">No donor profiles registered in network.</div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Donor Name</th>
                  <th>Blood Group</th>
                  <th>City</th>
                  <th className="num-col">Total Donations</th>
                  <th className="num-col">Verified BB Coins</th>
                  <th>Reward Milestone Status</th>
                  <th>Clinical Action</th>
                </tr>
              </thead>
              <tbody>
                {donors.map((donor) => (
                  <tr key={donor.id}>
                    <td><strong>{donor.name}</strong></td>
                    <td>
                      <span className="badge badge-info">{donor.blood_group}</span>
                    </td>
                    <td>{donor.city}</td>
                    <td className="num-col">{donor.donation_count}</td>
                    <td className="num-col">
                      <strong className="mono">{formatCoins(donor.bb_coins)}</strong>
                    </td>
                    <td>
                      {donor.amazon_gift_card_earned ? (
                        <span className="status-pill status-healthy">
                          <span className="dot" /> Shirt, Notebook + Gift Card
                        </span>
                      ) : donor.shirt_notebook_earned ? (
                        <span className="status-pill status-healthy">
                          <span className="dot" /> Shirt + Notebook
                        </span>
                      ) : (
                        <span className="status-pill status-watch">
                          <span className="dot" /> In Progress
                        </span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleRecordDonation(donor)}
                        disabled={busyDonorId === donor.id}
                      >
                        <UserCheck size={13} aria-hidden="true" />
                        {busyDonorId === donor.id ? 'Recording…' : 'Record Donation'}
                      </button>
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
}
