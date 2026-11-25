import React from 'react';
import LiveOperationsConsole from '../components/LiveOperationsConsole';
import NeedsAttention from '../components/NeedsAttention';
import ExpiryMonitor from '../components/ExpiryMonitor';
import {
  DemandForecastChart,
  InventoryBarChart,
  BloodGroupStatusTable,
  ShortageChart,
} from '../components/Charts';
import { ExpiryAlertsTable, ShortageAlertsTable } from '../components/AlertsTable';
import RedistributionPanel from '../components/RedistributionPanel';
import { AdminDonorRewardsPanel } from '../components/DonorRewards';
import { Building2, CheckCircle2, Clock, RefreshCw } from 'lucide-react';

export default function AdminPage({ data, activePage, onNavigate }) {
  const bloodGroups = (data.inventory_by_group || []).map((i) => i.blood_group);
  const now = new Date();
  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const bankCount = data.blood_banks?.length || 4;

  // ---------------------------------------------------------------------------
  //  Blood Banks Directory Tab
  // ---------------------------------------------------------------------------
  if (activePage === 'banks') {
    return (
      <section className="section">
        <div className="table-card">
          <div className="table-card-header">
            <div>
              <h2>Blood Bank Network & Node Telemetry</h2>
              <p>{bankCount} of {bankCount} regional facilities online & active</p>
            </div>
            <span className="status-pill status-healthy">
              <span className="dot" /> All Nodes Connected
            </span>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Facility Name</th>
                  <th>City / Region</th>
                  <th>Primary Contact</th>
                  <th className="num-col">Storage Capacity</th>
                  <th>Status</th>
                  <th>Last Telemetry Sync</th>
                </tr>
              </thead>
              <tbody>
                {data.blood_banks.map((bank) => (
                  <tr key={bank.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Building2 size={16} style={{ color: 'var(--color-blue)' }} aria-hidden="true" />
                        <strong>{bank.name}</strong>
                      </div>
                    </td>
                    <td>{bank.city}</td>
                    <td className="mono">{bank.contact || '—'}</td>
                    <td className="num-col"><strong>{bank.capacity?.toLocaleString()} units</strong></td>
                    <td>
                      <span className="status-pill status-healthy">
                        <span className="dot" /> Operational
                      </span>
                    </td>
                    <td className="mono" style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
                      Active · 2m ago
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  // ---------------------------------------------------------------------------
  //  Inventory Tab
  // ---------------------------------------------------------------------------
  if (activePage === 'inventory') {
    return (
      <>
        <div className="dashboard-header">
          <div className="dashboard-header-main">
            <h2>Inventory Analytics</h2>
            <p>Comprehensive shelf reserves, buffer thresholds, and batch expiry surveillance</p>
          </div>
          <div className="dashboard-header-meta">
            <span className="meta-item">
              <Clock size={14} aria-hidden="true" />
              <span>Updated <strong>{timeString}</strong></span>
            </span>
          </div>
        </div>

        <section className="section-row">
          <InventoryBarChart inventoryByGroup={data.inventory_by_group} />
          <BloodGroupStatusTable inventoryByGroup={data.inventory_by_group} />
        </section>

        <section className="section">
          <div className="table-card">
            <div className="table-card-header">
              <div>
                <h2>Detailed Blood Group Stock & Expiry Audit</h2>
                <p>Real-time units on hand vs units reaching expiration threshold in ≤7 days</p>
              </div>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Blood Group</th>
                    <th className="num-col">Total Available Units</th>
                    <th className="num-col">Units Expiring ≤ 7 Days</th>
                    <th>Soonest Expiration Date</th>
                    <th>Reserve Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inventory_by_group.map((item) => {
                    const isWarning = item.units_expiring_soon > 0;
                    return (
                      <tr key={item.blood_group}>
                        <td>
                          <span className="badge badge-info">{item.blood_group}</span>
                        </td>
                        <td className="num-col">
                          <strong>{item.total_quantity?.toLocaleString()} units</strong>
                        </td>
                        <td className="num-col" style={{ color: isWarning ? 'var(--color-amber)' : 'inherit', fontWeight: isWarning ? '600' : 'normal' }}>
                          {item.units_expiring_soon} units
                        </td>
                        <td className="mono">{item.expiry_date_soonest || '—'}</td>
                        <td>
                          <span className={`status-pill ${isWarning ? 'status-watch' : 'status-healthy'}`}>
                            <span className="dot" /> {isWarning ? 'Expiry Watch' : 'Healthy Stock'}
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
      </>
    );
  }

  // ---------------------------------------------------------------------------
  //  Forecasts Tab
  // ---------------------------------------------------------------------------
  if (activePage === 'forecasts') {
    return (
      <>
        <div className="dashboard-header">
          <div className="dashboard-header-main">
            <h2>Demand Forecasting & Prediction Engine</h2>
            <p>14-day projection model accounting for admission velocities and emergency request trends</p>
          </div>
        </div>
        <section className="section">
          <DemandForecastChart forecasts={data.forecasts} bloodGroups={bloodGroups} />
        </section>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  //  Alerts Tab
  // ---------------------------------------------------------------------------
  if (activePage === 'alerts') {
    return (
      <>
        <div className="dashboard-header">
          <div className="dashboard-header-main">
            <h2>Active Clinical Alerts</h2>
            <p>Real-time surveillance on impending stockouts and units approaching expiration</p>
          </div>
        </div>
        <section className="section">
          <ExpiryAlertsTable alerts={data.expiry_alerts} />
        </section>
        <section className="section">
          <ShortageChart shortageAlerts={data.shortage_alerts} />
        </section>
        <section className="section">
          <ShortageAlertsTable alerts={data.shortage_alerts} />
        </section>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  //  Redistribution Tab
  // ---------------------------------------------------------------------------
  if (activePage === 'redist') {
    return (
      <>
        <div className="dashboard-header">
          <div className="dashboard-header-main">
            <h2>Inventory Redistribution Engine</h2>
            <p>Algorithmic re-balancing protocols to prevent wastage and mitigate hospital shortages</p>
          </div>
        </div>
        <section className="section">
          <RedistributionPanel recommendations={data.redistribution_recs} />
        </section>
      </>
    );
  }

  // ---------------------------------------------------------------------------
  //  Donor Points Tab
  // ---------------------------------------------------------------------------
  if (activePage === 'donors') {
    return <AdminDonorRewardsPanel />;
  }

  // ---------------------------------------------------------------------------
  //  Default: Main Operational Dashboard
  // ---------------------------------------------------------------------------
  return (
    <>
      {/* 1. Dashboard Header */}
      <div className="dashboard-header">
        <div className="dashboard-header-main">
          <h2>Dashboard</h2>
          <p>Blood inventory and operational command overview</p>
        </div>
        <div className="dashboard-header-meta">
          <span className="meta-item">
            <Clock size={14} aria-hidden="true" />
            <span>Last updated <strong>{timeString}</strong></span>
          </span>
          <span className="meta-item">
            <CheckCircle2 size={14} style={{ color: 'var(--color-green)' }} aria-hidden="true" />
            <span><strong>{bankCount} of {bankCount}</strong> facilities reporting</span>
          </span>
        </div>
      </div>

      {/* 2. Hero Live Operations Digital Console (Section 4, 17) */}
      <LiveOperationsConsole
        summary={data.summary}
        bloodBankCount={bankCount}
        onNavigate={onNavigate}
      />

      {/* 3. Actionable "Needs Attention" Triage Panel (Section 18) */}
      <NeedsAttention
        expiryAlerts={data.expiry_alerts}
        shortageAlerts={data.shortage_alerts}
        onNavigate={onNavigate}
      />

      {/* 4. Side-by-Side: Inventory by Blood Group + Expiry Monitor Widget (Section 19, 24, 44) */}
      <section className="section-row">
        <InventoryBarChart inventoryByGroup={data.inventory_by_group} />
        <ExpiryMonitor alerts={data.expiry_alerts} onNavigate={onNavigate} />
      </section>

      {/* 5. Blood Group Distribution & Status Table */}
      <section className="section">
        <BloodGroupStatusTable inventoryByGroup={data.inventory_by_group} />
      </section>

      {/* 6. 14-Day Demand Forecast with Group Filter & Digital Instrument Strip (Section 21, 22) */}
      <section className="section">
        <DemandForecastChart forecasts={data.forecasts} bloodGroups={bloodGroups} />
      </section>

      {/* 7. Shortage Risk Analysis */}
      <section className="section">
        <ShortageChart shortageAlerts={data.shortage_alerts} />
      </section>
    </>
  );
}
