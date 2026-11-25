import React, { useState, useEffect, useCallback } from 'react';
import { getDashboard } from './services/api';
import { useAuth } from './context/AuthContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import RealtimeAlerts from './components/RealtimeAlerts';
import AdminPage from './pages/AdminPage';
import DonorPage from './pages/DonorPage';
import HospitalPage from './pages/HospitalPage';
import BloodBankPage from './pages/BloodBankPage';

const DEFAULT_NAV_BY_ROLE = {
  admin: 'dashboard',
  bloodbank: 'dashboard',
  hospital: 'new-request',
  donor: 'donate',
};

export default function AuthenticatedApp() {
  const { logout, role, user } = useAuth();
  const [nav, setNav] = useState(DEFAULT_NAV_BY_ROLE[role] || 'dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const d = await getDashboard();
      setData(d);
      setError(null);
    } catch (e) {
      setError('Could not reach the backend. Is FastAPI running on port 8000?');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const alertCount = data
    ? (data.summary?.total_expiring_soon || 0) + (data.summary?.total_potential_shortages || 0)
    : 0;

  const renderPage = () => {
    if (error) return <div className="alert-banner alert-critical">{error}</div>;
    if (!data) return (
      <div className="card empty-state" style={{ minHeight: '300px' }}>
        <div className="empty-state-title">Loading Operations Console…</div>
        <div className="empty-state-desc">Synchronizing with regional blood bank telemetry nodes.</div>
      </div>
    );

    if (role === 'donor') return <DonorPage activePage={nav} />;
    if (role === 'hospital') return <HospitalPage activePage={nav} />;
    if (role === 'bloodbank') return <BloodBankPage data={data} activePage={nav} onNavigate={setNav} />;
    return <AdminPage data={data} activePage={nav} onNavigate={setNav} />;
  };

  return (
    <div className="app-layout">
      <Sidebar
        role={role}
        active={nav}
        onChange={setNav}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        alertCount={alertCount}
      />
      <div className="main">
        <Header
          role={role}
          fullName={user?.full_name}
          onSwitchRole={logout}
          alertCount={alertCount}
          onOpenMenu={() => setDrawerOpen(true)}
          onNavigateAlerts={() => setNav('alerts')}
        />
        <div className="content">
          <div key={nav} className="page-transition-root">
            {renderPage()}
          </div>
          <RealtimeAlerts onNewAlert={load} />
        </div>
      </div>
    </div>
  );
}
