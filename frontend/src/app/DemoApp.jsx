import { lazy, Suspense, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import Login from '../features/auth/Login';
import { getDashboard, simulation, facilityNow } from '../shared/api';
import { useResource } from '../shared/useResource';
import { Loading } from '../shared/ui';
import { workspaces } from './navigation';
import Shell from './Shell';
import { useTheme } from './useTheme';

const Evidence = lazy(() => import('../features/operations/Evidence'));
const Operations = lazy(() => import('../features/operations/Operations'));
const Hospital = lazy(() => import('../features/requests/Hospital'));
const Donor = lazy(() => import('../features/donors/Donor'));

function Workspace({ user, theme, onTheme, records }) {
  const { logout } = useAuth();
  const workspace = workspaces[user.role];
  const allPages = workspace.sections.flatMap((section) => section.links);
  const [hash, setHash] = useState(() => window.location.hash.slice(1));
  const page = allPages.some((link) => link.id === hash) ? hash : allPages[0].id;
  const operations = user.role === 'admin' || user.role === 'bloodbank';
  const dashboard = useResource(getDashboard, 'Could not load the operations dashboard.', operations && !['evidence', 'audit'].includes(page));

  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    if (!simulation) return;
    const onReset = event => {
      if (event.key === 'simulation-reset') window.location.reload();
    };
    window.addEventListener('storage', onReset);
    return () => window.removeEventListener('storage', onReset);
  }, []);

  useEffect(() => {
    const link = workspace.sections.flatMap((section) => section.links).find((item) => item.id === page);
    document.title = `${link.label} · The Blood Desk`;
  }, [page, workspace]);

  const alertCount = dashboard.data ? dashboard.data.shortage_alerts.length +
    new Set(dashboard.data.expiry_alerts.map(row => JSON.stringify([row.blood_bank_id, row.blood_group, row.component]))).size : 0;
  return <Shell workspace={workspace} page={page} alerts={alertCount} user={user} theme={theme} onTheme={onTheme}
    onLogout={() => { window.history.replaceState(null, '', window.location.pathname + window.location.search); logout(); }}>
    <Suspense fallback={<Loading>Opening your workspace…</Loading>}>
      {page !== 'evidence' && (simulation ? <div className="simulation-clock">
        <strong>Simulation</strong>
        <span>{facilityNow().toLocaleString('en-IN', {dateStyle: 'medium', timeStyle: 'short'})} IST</span>
      </div> : <div className="scope-note">
        <span>{records ? 'Historical records · SMIMER issues through 2024 · NMMC stock on 30 Jun 2025 · Read-only, no live transfers' :
          <>{user.read_only ? 'Read-only demo' : 'Simulation'} · Synthetic facilities and activity · For evaluation only</>}</span>
        {user.role !== 'donor' && <a href="#evidence">Published hospital data</a>}
      </div>)}
      {['evidence', 'audit'].includes(page) ? <Evidence page={page} /> : <>
      {operations && <Operations page={page} user={user} dashboard={dashboard} />}
      {user.role === 'hospital' && <Hospital page={page} user={user} readOnly={user.read_only} />}
      {user.role === 'donor' && <Donor page={page} readOnly={user.read_only} />}
      </>}
    </Suspense>
  </Shell>;
}

function Entry({ records }) {
  const { user, loading } = useAuth();
  const [theme, toggleTheme] = useTheme();
  useEffect(() => {
    if (!user) document.title = 'Sign in · The Blood Desk';
  }, [user]);
  if (loading) return <main className="entry-loading"><Loading>Opening your workspace…</Loading></main>;
  if (!user || !Object.hasOwn(workspaces, user.role)) return <Login />;
  return <Workspace records={records} key={user.id} user={user} theme={theme} onTheme={toggleTheme} />;
}

export default function DemoApp({ records }) {
  return <AuthProvider><Entry records={records} /></AuthProvider>;
}
