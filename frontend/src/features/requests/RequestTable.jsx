import WorkspaceBrief from '../../shared/WorkspaceBrief';
import { Clock3, Package, ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { getRequests, facilityNow } from '../../shared/api';
import { count, updateLabel } from '../../shared/format';
import { useResource } from '../../shared/useResource';
import { BloodGroup, DataTable, Empty, Notice, Panel, ResourceState, Tag } from '../../shared/ui';
import RequestAction from './RequestAction';

const views = [
  ['all', 'All requests'], ['urgent', 'Urgent and pending'], ['pending', 'Pending'],
  ['fulfilled', 'Fulfilled'], ['unmet', 'Unmet'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled'],
];
const pending = row => row.status === 'pending';
const urgent = row => pending(row) && row.priority === 'urgent';
const matches = (row, status) => status === 'all' || (status === 'urgent' ? urgent(row) : row.status === status);
const deadline = row => row.needed_by || '9999';

function outcome(row) {
  if (pending(row) && row.fulfilled_quantity) return <Tag tone="warning">Partly fulfilled</Tag>;
  const tone = { fulfilled: 'success', pending: 'warning', unmet: 'danger', rejected: 'danger' }[row.status];
  return <Tag tone={tone}>{views.find(([key]) => key === row.status)?.[1] || row.status}</Tag>;
}

export default function RequestTable({ overview, user, banks, hospitals, readOnly, onRefresh }) {
  const resource = useResource(getRequests, 'Could not load hospital requests.');
  const hospital = user?.role === 'hospital';
  const admin = user?.role === 'admin';
  const [status, setStatus] = useState(hospital ? 'all' : 'pending');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const rows = (resource.data || []).filter(row => admin || (hospital
    ? user.hospital_id && row.hospital_id === user.hospital_id
    : user?.role === 'bloodbank' && user.blood_bank_id && row.destination_bank_id === user.blood_bank_id));
  const open = rows.filter(pending);
  const reserved = open.reduce((n, row) => n + row.reserved_quantity, 0);
  const outstanding = open.reduce((n, row) => n + row.quantity - row.fulfilled_quantity, 0);
  const visible = (overview ? open : rows.filter(row => matches(row, status))).sort((a, b) =>
    Number(pending(b)) - Number(pending(a)) || Number(urgent(b)) - Number(urgent(a)) ||
    (pending(a) && deadline(a).localeCompare(deadline(b))) || b.id - a.id);

  const bankName = row => {
    const id = row.destination_bank_id ?? row.blood_bank_id;
    return banks?.find(bank => bank.id === id)?.name || (id ? `Bank #${id}` : 'Unassigned');
  };
  const hospitalName = row => hospitals?.find(site => site.id === row.hospital_id)?.name || `Hospital #${row.hospital_id}`;
  const refresh = () => {
    resource.reload();
    onRefresh?.();
  };
  const done = message => {
    setSelected(null);
    setNotice(message);
    refresh();
  };
  return <>
    {notice && <Notice tone="success">{notice}</Notice>}
    <ResourceState resource={resource}>
      {overview && <WorkspaceBrief title="Open requests" action="See all requests" href="#requests" metrics={[
        ['Units awaiting reservation', outstanding - reserved, ClipboardList],
        ['Units reserved', reserved, Package],
        ['Past deadline', open.filter(row => row.needed_by && Date.parse(row.needed_by) < facilityNow().getTime()).length, Clock3],
      ]}/>}
      <Panel title={overview ? 'Awaiting fulfillment' : hospital ? 'Request history' : 'Request queue'}
        description="Urgent requests appear first, then other open requests by deadline."
        actions={<button className="button button-small" disabled={resource.loading} onClick={refresh}>Refresh</button>}>
        {!overview && <div className="request-filters" role="group" aria-label="Request status">
          {views.map(([value, label]) => <button key={value} type="button" aria-pressed={status === value}
            onClick={() => setStatus(value)}>
            {label} <b>{rows.filter(row => matches(row, value)).length}</b>
          </button>)}
        </div>}
        {!visible.length ? <Empty title={overview ? 'No open requests' : rows.length ? 'No requests match this status' : 'No requests to show'} /> :
          <DataTable label="Blood requests" rows={visible} rowKey={row => row.id} columns={[
            { name: 'Request', render: row => <div className="name-cell">
              <strong>#{row.id}</strong> {hospital ? bankName(row) : hospitalName(row)}
              {admin && <small>{bankName(row)}</small>}
            </div> },
            { name: 'Product', render: row => <div className="name-cell">
              <BloodGroup>{row.blood_group}</BloodGroup><small>{row.component}</small>
            </div> },
            { name: 'Needed by', render: row => <div className="name-cell">
              {row.needed_by ? updateLabel(row.needed_by) : 'Unspecified'}
              <small><Tag tone={row.priority === 'urgent' ? 'danger' : 'neutral'}>{row.priority === 'urgent' ? 'Urgent' : 'Normal'}</Tag></small>
            </div> },
            { name: 'Units fulfilled', numeric: true, render: row => <div className="name-cell">
              <strong>{count(row.fulfilled_quantity)} of {count(row.quantity)}</strong>
              <small>{pending(row) ? `${count(row.reserved_quantity)} reserved` :
                row.quantity > row.fulfilled_quantity && `${count(row.quantity - row.fulfilled_quantity)} unfilled`}</small>
            </div> },
            { name: 'Status', render: row => <div className="name-cell">
              {outcome(row)}{row.closed_reason && <small>{row.closed_reason}</small>}
            </div> },
            ...(!readOnly && visible.some(pending) ? [{ name: 'Action', render: row => pending(row) &&
              <button className="button button-small" disabled={resource.loading || !!resource.error}
                onClick={() => { setSelected(row); setNotice(''); }}
                aria-label={`${hospital ? 'Cancel' : 'Review'} request ${row.id}`}>{hospital ? 'Cancel' : 'Review'}</button> }] : []),
          ]} />}
      </Panel>
    </ResourceState>
    {selected && !readOnly && <RequestAction request={selected} hospital={hospital} admin={admin}
      facility={hospital ? bankName(selected) : hospitalName(selected)}
      onDone={done} onClose={() => { setSelected(null); resource.reload(); }} />}
  </>;
}
