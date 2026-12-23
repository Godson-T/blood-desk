import { lazy, Suspense } from 'react';
import { getWorkspace } from '../shared/api';
import { useResource } from '../shared/useResource';
import { Loading, ResourceState } from '../shared/ui';
import HospitalReports from '../features/reports/HospitalReports';

const DemoApp = lazy(() => import('./DemoApp'));

export default function App() {
  const workspace = useResource(getWorkspace, 'Could not connect to The Blood Desk.');
  if (!workspace.data) return <main className="entry-loading"><ResourceState resource={workspace} /></main>;
  if (['demo', 'records'].includes(workspace.data.mode)) {
    return <Suspense fallback={<Loading>Opening your workspace…</Loading>}><DemoApp records={workspace.data.mode === 'records'} /></Suspense>;
  }
  return <HospitalReports />;
}
