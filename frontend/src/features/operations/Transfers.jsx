import { useEffect, useRef, useState } from 'react';
import api from '../../shared/api';
import { useResource } from '../../shared/useResource';
import { BloodGroup, DataTable, Empty, Notice, Panel, ResourceState, Tag } from '../../shared/ui';
import { BLOOD_GROUPS, COMPONENTS, count, dateLabel, errorMessage, unitLabel, updateLabel } from '../../shared/format';
import './Transfers.css';

const fetchTransfers = () => api.get('/api/transfers').then(({ data }) => data);
const labels = {
  reserved: 'Awaiting approval', approved: 'Approved', dispatched: 'In transit',
  received: 'Received', discrepancy: 'Discrepancy', cancelled: 'Cancelled', reconciled: 'Reconciled',
};
const actions = {
  reserve: 'Reserve stock', approve: 'Approve delivery', dispatch: 'Confirm dispatch',
  receive: 'Record receipt', reconcile: 'Resolve discrepancy', cancel: 'Cancel transfer',
  delay: 'Report delay', block: 'Block departure',
};
const reasons = {
  cancel: { declined: 'Facility declined', stock_issue: 'Stock issue', no_longer_needed: 'No longer needed',
    courier_unavailable: 'Courier unavailable' },
  receive: { short_delivery: 'Short delivery', damaged: 'Damaged', expired: 'Expired',
    temperature: 'Temperature excursion', other_discrepancy: 'Other discrepancy' },
  reconcile: { loss_confirmed: 'Loss confirmed', rejection_confirmed: 'Rejection confirmed' },
};
const active = row => ['reserved', 'approved', 'dispatched', 'discrepancy'].includes(row.status);
const runKey = row => JSON.stringify([row.courier_code, row.departure_at]);
const key = row => row.id || JSON.stringify([runKey(row), row.blood_group, row.component]);
const qty = row => row.quantity ?? row.recommended_quantity;
const product = row => <><BloodGroup>{row.blood_group}</BloodGroup> {row.component}</>;

function options(row, bank) {
  if (!bank || (bank !== row.from_bank_id && bank !== row.to_bank_id)) return [];
  const sending = bank === row.from_bank_id;
  switch (row.status) {
    case undefined: return sending ? ['reserve'] : [];
    case 'reserved': return sending ? ['cancel', 'delay', 'block'] : ['approve', 'cancel'];
    case 'approved': return sending ? ['dispatch', 'cancel', 'delay', 'block'] : ['cancel'];
    case 'dispatched': return sending ? ['delay'] : ['receive'];
    case 'discrepancy': return sending ? ['reconcile'] : [];
    default: return [];
  }
}

function Review({ row, bank, transfers, onClose, onSaved }) {
  const dialog = useRef(null);
  const choices = options(row, bank);
  const [action, setAction] = useState(choices.length === 1 ? choices[0] : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [accepted, setAccepted] = useState({});
  const short = row.batches?.some(b => accepted[b.inventory_id] !== undefined &&
    Number(accepted[b.inventory_id]) !== b.quantity);
  const disrupted = transfers.filter(item => runKey(item) === runKey(row) &&
    ['reserved', 'approved', 'dispatched'].includes(item.status));
  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (!action || saving) return;
    const fields = new FormData(event.currentTarget);
    const body = { version: row.version };
    if (fields.get('reason')) body.reason = fields.get('reason');
    if (action === 'delay') body.arrival_at = fields.get('arrival');
    if (action === 'receive') {
      body.accepted = Object.fromEntries(Object.entries(accepted).map(([id, amount]) => [id, Number(amount)]));
    }
    setSaving(true);
    setError('');
    try {
      const result = action === 'reserve' ? await api.post('/api/transfers', row)
        : await api.put('/api/transfers/' + row.id + '/' + action, body);
      onSaved(result.data);
    } catch (err) {
      setError(errorMessage(err, 'Unable to confirm this change. Refresh the register to check its status.'));
      setSaving(false);
    }
  }

  return <dialog className="transfer-review" aria-labelledby="transfer-title" ref={dialog}
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <form onSubmit={submit}>
      <header>
        <h2 id="transfer-title">{row.id ? 'Transfer #' + row.id : 'Review proposal'} · {row.courier_code}</h2>
        <p>{row.from_bank_name} → {row.to_bank_name}</p>
        <p>{product(row)} · <strong>{unitLabel(qty(row))}</strong></p>
      </header>
      <div className="transfer-timing">
        <span>Depart {updateLabel(row.departure_at)}</span>
        <span>Expected {updateLabel(row.arrival_at)}</span>
        <strong>Needed by {updateLabel(row.latest_arrival_at)}</strong>
      </div>
      {row.reason && <p>Reason · {row.reason.replaceAll('_', ' ')}{row.resolution && ' · ' + row.resolution.replaceAll('_', ' ')}</p>}
      {row.id ? <div>
        {['created', 'approved', 'dispatched', 'received', 'closed'].map(step => row[step + '_at'] &&
          <p key={step}>{step[0].toUpperCase() + step.slice(1)} · {updateLabel(row[step + '_at'])}</p>)}
      </div> : <p>{row.reason} The run has space for {unitLabel(row.run_capacity)} across all products.</p>}
      {choices.length > 1 && <label className="field"><span>Action</span>
        <select required value={action} disabled={saving} onChange={e => { setAction(e.target.value); setError(''); }}>
          <option value="">Choose an action</option>
          {choices.map(id => <option key={id} value={id}>{actions[id]}</option>)}
        </select>
      </label>}
      <div className="transfer-lots">
        {(row.batches || row.quantity_by_expiry).map(batch => <div key={batch.inventory_id || batch.expiry_date}>
          <div><strong>{batch.inventory_id && 'Batch #' + batch.inventory_id + ' · '}{unitLabel(batch.quantity)}</strong>
            <p>Expires {dateLabel(batch.expiry_date)}</p>
            {batch.accepted != null && <p>{batch.accepted} accepted · {batch.quantity - batch.accepted} unaccepted
              {batch.destination_inventory_id && ' · New batch #' + batch.destination_inventory_id}</p>}
          </div>
          {action === 'receive' && <label className="field"><span>Accepted <span className="sr-only">from batch {batch.inventory_id}</span></span>
            <input required type="number" min="0" max={batch.quantity} step="1" value={accepted[batch.inventory_id] ?? ''}
              onChange={e => setAccepted({ ...accepted, [batch.inventory_id]: e.target.value })}/>
          </label>}
        </div>)}
      </div>
      {action === 'reserve' && <p>Reserve these batches and courier capacity for destination approval. Arrange transport separately.</p>}
      {action === 'approve' && <p>Confirm that the receiving bank can accept this product, quantity and delivery time.</p>}
      {action === 'dispatch' && <p>Confirm handoff to the courier. This removes the reserved units from sending stock.</p>}
      {action === 'receive' && <p>Enter only the units verified for stock. Any difference enters discrepancy review.</p>}
      {action === 'reconcile' && <p>Close the outstanding difference after investigation. This does not add stock.</p>}
      {action === 'cancel' && <p>Release this transfer’s reserved stock and courier space.</p>}
      {['delay', 'block'].includes(action) && <Notice>
        This closes the departure to new bookings and cancels all undispatched transfers on this run.
        {action === 'delay' && ' In-transit shipments keep their stock in transit with the updated arrival.'}
        {' '}Affected transfers {disrupted.map(t => '#' + t.id).join(', ')}.
      </Notice>}
      {action === 'delay' && <label className="field"><span>New arrival in facility time</span>
        <input name="arrival" type="datetime-local" required min={row.arrival_at.slice(0, 16)}/>
      </label>}
      {reasons[action] && (action !== 'receive' || short) && <label className="field" key={action}>
        <span>{action === 'reconcile' ? 'Disposition' : 'Reason'}</span>
        <select name="reason" required><option value="">Choose one</option>
          {Object.entries(reasons[action]).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>}
      {error && <Notice tone="danger">{error}</Notice>}
      <footer>
        <button type="button" className="button" disabled={saving} onClick={onClose}>Close</button>
        {action && <button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : actions[action]}</button>}
      </footer>
    </form>
  </dialog>;
}

export default function Transfers({ data, user, onRefresh }) {
  const register = useResource(fetchTransfers, 'Could not load transfers.');
  const [component, setComponent] = useState('');
  const [group, setGroup] = useState('');
  const [destination, setDestination] = useState('');
  const [view, setView] = useState('proposed');
  const [selection, setSelection] = useState(null);
  const [message, setMessage] = useState('');
  const bank = user.role === 'bloodbank' && !data.summary?.read_only ? user.blood_bank_id : null;
  const names = new Map(data.blood_banks.map(item => [item.id, item.name]));
  const transfers = (register.data || []).map(row => ({
    ...row, from_bank_name: names.get(row.from_bank_id), to_bank_name: names.get(row.to_bank_id),
  }));
  const filter = row => (!component || row.component === component) && (!group || row.blood_group === group) && (!destination || String(row.to_bank_id) === destination);
  const pools = {
    proposed: data.redistribution_recs.filter(filter).sort((a, b) =>
      Number(b.from_bank_id === bank) - Number(a.from_bank_id === bank) || a.departure_at.localeCompare(b.departure_at)),
    active: transfers.filter(row => active(row) && filter(row)),
    history: transfers.filter(row => !active(row) && filter(row)),
  };
  const rows = pools[view];
  const proposed = view === 'proposed';
  const review = data.summary?.redistribution_review;
  const study = review?.benchmark;
  const outside = review?.external_issues?.months;
  const outsideTotal = key => outside.reduce((total, row) => total + row[key], 0);
  const refresh = () => { register.reload(); onRefresh(); };
  const saved = row => {
    setSelection(null);
    setMessage('Transfer #' + row.id + ' · ' + labels[row.status]);
    setView(active(row) ? 'active' : 'history');
    refresh();
  };
  return <>
    <div className="tabs" role="group" aria-label="Transfer list">
      {Object.entries({ proposed: 'Proposed routes', active: 'Active transfers', history: 'History' }).map(([id, title]) =>
        <button key={id} aria-pressed={view === id} onClick={() => { setView(id); setMessage(''); }}>
          {title} <span>{pools[id].length}</span>
        </button>)}
    </div>
    {message && <Notice>{message}</Notice>}
    <Panel title={proposed ? 'Proposed routes' : view === 'active' ? 'Active transfers' : 'Transfer history'}
      description={review ? 'Historical records only · No dispatches authorized' : unitLabel(rows.reduce((sum, row) => sum + qty(row), 0)) + ' · ' + new Set(rows.map(runKey)).size + ' departures'}
      actions={<div className="filter-row">
        <label className="field field-compact"><span>Destination</span>
          <select value={destination} onChange={event => setDestination(event.target.value)}>
            <option value="">All destinations</option>
            {data.blood_banks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="field field-compact"><span>Component</span>
          <select value={component} onChange={event => setComponent(event.target.value)}>
            <option value="">All components</option>{COMPONENTS.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="field field-compact"><span>Blood group</span>
          <select value={group} onChange={event => setGroup(event.target.value)}>
            <option value="">All groups</option>{BLOOD_GROUPS.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        <button className="button" disabled={register.loading} onClick={refresh}>Refresh</button>
      </div>}>
      <ResourceState resource={register}>
        {!rows.length ? <Empty title={group || component || destination ? 'No matches for these filters' : review ? 'No verified route records' : proposed ?
          'No eligible transfers' : 'No transfers here'}>{review ? review.reasons.join(' · ') : proposed && 'A route must reach the receiving bank by the demand deadline and before expiry.'}</Empty> :
          <DataTable label={proposed ? 'Proposed transfers' : 'Transfer register'} rows={rows} rowKey={key} columns={[
            { name: 'Route', render: row => <div className="name-cell"><strong>{row.from_bank_name}</strong><p>→ {row.to_bank_name}</p></div> },
            { name: 'Product', render: product },
            { name: 'Units', numeric: true, render: row => <strong>{qty(row)}</strong> },
            { name: 'Courier run', render: row => <div><strong>{row.courier_code}</strong><p>Departs {updateLabel(row.departure_at)}</p>
              <p>Arrives {updateLabel(row.arrival_at)}</p></div> },
            proposed ? { name: 'First expiry', render: row => dateLabel(row.earliest_expiry_date, true) } :
              { name: 'Status', render: row => <div>#{row.id} <Tag tone={row.status === 'discrepancy' ? 'danger' :
                active(row) ? 'warning' : 'neutral'}>{labels[row.status]}</Tag>
                {row.reason === 'delay' && <p>Delayed</p>}</div> },
            { name: 'Details', render: row => <button type="button" className="button"
              onClick={() => setSelection(row)}>{options(row, bank).length ? 'Review' : 'View'}</button> },
          ]}/>}
      </ResourceState>
      <div className="panel-footnote">{review ? <>
        {outside && <>SMIMER reported {count(outsideTotal('observed'))} units issued to other hospitals in 2024.
          The historical forecast was {count(outsideTotal('predicted'))} units. These figures do not identify routes. </>}
        In a separate Ontario study, courier delays accounted for {study.delay_failures} of {study.failed_shipments} failed shipments
        ({review.delay_share_of_failures_pct}%). <a href={study.source}>Study details</a>
      </> : 'Sending staff reserve and dispatch. Receiving staff approve and record delivery. Times use the facility clock.'}</div>
    </Panel>
    {selection && <Review row={selection} transfers={transfers} bank={bank} onClose={() => setSelection(null)} onSaved={saved}/>}
  </>;
}
