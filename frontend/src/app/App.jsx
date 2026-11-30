import { lazy, Suspense, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import Login from '../features/auth/Login';
import { getDashboard } from '../shared/api';
import { useResource } from '../shared/useResource';
import { Loading } from '../shared/ui';
import { workspaces } from './navigation';
import Shell from './Shell';
import { useTheme } from './useTheme';

const Operations = lazy(() => import('../features/operations/Operations'));
const Hospital = lazy(() => import('../features/requests/Hospital'));
const Donor = lazy(() => import('../features/donors/Donor'));

function Workspace({ user, theme, onTheme }) {
  const { logout } = useAuth();
  const workspace = workspaces[user.role];
  const allPages = workspace.sections.flatMap((section) => section.links);
  const [hash, setHash] = useState(() => window.location.hash.slice(1));
  const page = allPages.some((link) => link.id === hash) ? hash : allPages[0].id;
  const operations = user.role === 'admin' || user.role === 'bloodbank';
  const dashboard = useResource(getDashboard, 'Could not load the operations dashboard.', operations);

  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    const link = workspace.sections.flatMap((section) => section.links).find((item) => item.id === page);
    document.title = `${link.label} · BloodBank Pro`;
  }, [page, workspace]);

  const alertCount = dashboard.data ? dashboard.data.expiry_alerts.length + dashboard.data.shortage_alerts.length : 0;
  return <Shell workspace={workspace} page={page} alerts={alertCount} user={user} theme={theme} onTheme={onTheme}
    onLogout={() => { window.history.replaceState(null, '', window.location.pathname + window.location.search); logout(); }}>
    <Suspense fallback={<Loading>Opening your workspace…</Loading>}>
      {operations && <Operations page={page} user={user} dashboard={dashboard} />}
      {user.role === 'hospital' && <Hospital page={page} />}
      {user.role === 'donor' && <Donor page={page} />}
    </Suspense>
  </Shell>;
}

function Entry() {
  const { user, loading } = useAuth();
  const [theme, toggleTheme] = useTheme();
  useEffect(() => {
    if (!user) document.title = 'Sign in · BloodBank Pro';
  }, [user]);
  if (loading) return <main className="entry-loading"><Loading>Opening your workspace…</Loading></main>;
  if (!user || !Object.hasOwn(workspaces, user.role)) return <Login />;
  return <Workspace key={user.id} user={user} theme={theme} onTheme={toggleTheme} />;
}

export default function App() {
  return <AuthProvider><Entry /></AuthProvider>;
}
