import { useEffect, useRef, useState } from 'react';
import { updateRequest } from '../../shared/api';
import { errorMessage, unitLabel, updateLabel } from '../../shared/format';
import { Notice } from '../../shared/ui';

const reasons = {
  cancel: ['No longer required', 'Supplied elsewhere', 'Duplicate request', 'Incorrect request details'],
  reject: ['Wrong blood bank', 'Duplicate request', 'Incorrect request details', 'Component not supplied'],
  unmet: ['Insufficient stock', 'No stock valid through deadline', 'Transport unavailable', 'Deadline passed'],
};
const actions = {
  reserve: 'Reserve units', release: 'Release units', fulfill: 'Fulfill units',
  reject: 'Reject request', unmet: 'Mark balance unmet', cancel: 'Cancel request',
};
const messages = {
  reserve: 'Units reserved', release: 'Units released', fulfill: 'Fulfillment recorded',
  reject: 'Request rejected', unmet: 'Unmet balance recorded', cancel: 'Request cancelled',
};

export default function RequestAction({ request, hospital, admin, facility, onDone, onClose }) {
  const dialog = useRef(null);
  const [action, setAction] = useState(hospital ? 'cancel' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remaining = request.quantity - request.fulfilled_quantity;
  const reserved = request.reserved_quantity;
  const limits = { reserve: remaining - reserved, release: reserved, fulfill: remaining };
  const allowed = Object.keys(actions).filter(key => {
    if (key === 'cancel') return hospital || admin;
    if (hospital || !request.destination_bank_id) return false;
    if (key === 'reject') return !request.fulfilled_quantity;
    return limits[key] !== 0;
  });

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy || !allowed.includes(action)) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await updateRequest(request.id, action, {
        expected_reserved: reserved, expected_fulfilled: request.fulfilled_quantity,
        ...(reasons[action] ? { reason: data.get('reason') } : { quantity: Number(data.get('quantity')) }),
      });
      onDone(`${messages[action]} for #${request.id}.`);
    } catch (failure) {
      setError(errorMessage(failure, 'Could not update this request. Close and refresh before retrying.'));
      setBusy(false);
    }
  }

  return <dialog className="shortage-detail" ref={dialog} aria-labelledby="request-heading"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <button type="button" className="button" disabled={busy} onClick={onClose}>Close</button>
    <h2 id="request-heading">{hospital ? 'Cancel request' : 'Review request'} #{request.id}</h2>
    <form className="form-layout" onSubmit={submit}>
      <p>{facility} · {request.blood_group} {request.component}
        {request.needed_by && <><br />Needed by {updateLabel(request.needed_by)}</>}</p>
      <div><strong>{unitLabel(remaining)} outstanding</strong>
        <p>{request.fulfilled_quantity} of {request.quantity} fulfilled · {reserved} reserved</p>
      </div>
      {!hospital && <label className="field"><span>Action</span>
        <select required value={action} disabled={busy} onChange={event => { setAction(event.target.value); setError(''); }}>
          <option value="" disabled>Choose an action</option>
          {allowed.map(key => <option key={key} value={key}>{actions[key]}</option>)}
        </select>
      </label>}
      {action && (reasons[action] ? <>
        <label className="field" key={action}><span>Reason</span>
          <select name="reason" required defaultValue="" disabled={busy}>
            <option value="" disabled>Choose a reason</option>
            {reasons[action].map(reason => <option key={reason}>{reason}</option>)}
          </select>
        </label>
        <p>This closes the remaining {unitLabel(remaining)} and releases any reservations. Previously fulfilled units stay recorded.</p>
      </> : <>
        <label className="field" key={action}><span>Units (up to {limits[action]})</span>
          <input name="quantity" required type="number" min="1" max={limits[action]} disabled={busy} />
        </label>
        {action === 'fulfill' && <p>Fulfillment deducts stock, starting with this request’s reserved units.</p>}
      </>)}
      {error && <Notice tone="danger">{error}</Notice>}
      {action && <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : actions[action]}</button>}
    </form>
  </dialog>;
}
