import { useCallback, useState } from 'react';
import './Evidence.css';
import { HospitalFigures } from '../reports/HospitalReports';
import api from '../../shared/api';
import { useResource } from '../../shared/useResource';
import { updateLabel } from '../../shared/format';
import { DataTable, Empty, PageHeading, Panel, ResourceState } from '../../shared/ui';


const load = () => api.get('/api/evidence').then(response => response.data);

function AuditLog() {
  const [pages, setPages] = useState([]);
  const before = pages.at(-1);
  const fetchRows = useCallback(() => api.get('/api/audit', {params:{before}}).then(r => r.data), [before]);
  const events = useResource(fetchRows, 'Could not load the audit log.');
  const rows = events.data || [];
  return <>
    <PageHeading title="Audit log" description="Successful sign-ins and recorded changes, newest first."
      actions={<button className="button" onClick={events.reload} disabled={events.loading}>Refresh</button>} />
    <ResourceState resource={events}>
      <Panel title="Activity" actions={<div className="filter-row">
        <button className="button" disabled={!before || events.loading} onClick={() => setPages(pages.slice(0,-1))}>Newer</button>
        <button className="button" disabled={rows.length < 50 || events.loading} onClick={() => setPages([...pages,rows.at(-1).id])}>Older</button>
      </div>}>
        {rows.length ? <DataTable label="Recorded changes" rows={rows} rowKey={row => row.id} columns={[
          {name:'Local time', render: row => <time dateTime={row.time}>{updateLabel(row.time)}</time>},
          {name:'Account', render: row => row.role + ' #' + row.actor_id},
          {name:'Action', render: row => <strong>{row.action}</strong>},
          {name:'Record', render: row => row.entity + ' #' + row.entity_id},
          {name:'Details', render: row => Object.keys(row.details).length ? <details className="audit-entry">
            <summary>View details</summary><pre>{JSON.stringify(row.details, null, 2)}</pre>
          </details> : '—'},
        ]}/> : <Empty title="No more entries" />}
      </Panel>
    </ResourceState>
  </>;
}

export default function Evidence({ page }) {
  const resource = useResource(load, 'Could not load hospital reports.', page === 'evidence');
  if (page === 'audit') return <AuditLog/>;
  return <>
    <PageHeading title="Published hospital data" description="Historical activity from two public reports. These hospitals do not supply live inventory to this workspace."/>
    <ResourceState resource={resource}>{resource.data && <HospitalFigures data={resource.data}/>}</ResourceState>
  </>;
}
