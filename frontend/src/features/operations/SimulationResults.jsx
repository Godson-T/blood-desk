import { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import api from '../../shared/api';
import { count, errorMessage, unitLabel, updateLabel } from '../../shared/format';
import { DataTable, Notice, Panel } from '../../shared/ui';

export function SimulationControls({ admin, pending, ready }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function reset() {
    if (busy) return;
    setBusy(true);
    try {
      await api.post('/api/simulation/reset?confirmed=true');
      localStorage.setItem('simulation-reset', String(Date.now()));
      window.location.reload();
    } catch (err) {
      setError(errorMessage(err, 'Unable to reset. Refresh and check the simulation.'));
      setBusy(false);
    }
  }
  return <section className="simulation-guide">
    <div>
      <strong>Platelet transfer · bank1 to bank2</strong>
      <p>Reserve O+ platelets on R12 as bank1. Switch to bank2 for approval, bank1 for dispatch and bank2 for receipt. Use Active transfers after reservation.</p>
      <details><summary>How the simulation uses hospital data</summary>
        <p><a href="https://www.suratmunicipal.gov.in/smimer/Hospital/SHMiscellaneousStatistics">SMIMER Hospital</a> issued 336 platelet units in October 2024. The simulator distributes August–October component totals across four fictional banks. Daily activity, blood groups, stock, orders, expiry dates and courier runs are simulated.</p>
        <p>Time stays fixed. Progress is saved locally until an administrator resets the demo. A receipt changes the after-arrival balance. Stock that arrives later cannot cover earlier requests.</p>
      </details>
    </div>
    {admin && <>
      <button className="button" disabled={!ready} onClick={() => { setError(''); dialog.current.showModal(); }}>
        <RotateCcw size={15} aria-hidden="true"/> Reset Demo
      </button>
      <dialog ref={dialog} aria-labelledby="reset-heading" className="transfer-review"
        onCancel={event => { if (busy) event.preventDefault(); }}>
        <h2 id="reset-heading">Reset the simulation for all banks?</h2>
        <p>{pending} transfers in progress. Resetting clears all simulated activity and restores the starting stock, orders and courier capacity. This cannot be undone.</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <footer>
          <button className="button" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
          <button className="button button-primary" disabled={busy} onClick={reset}>{busy ? 'Resetting…' : 'Confirm reset'}</button>
        </footer>
      </dialog>
    </>}
  </section>;
}

export function SimulationResults({ row }) {
  const { before, after } = row.comparison;
  const accepted = row.batches.reduce((n, batch) => n + (batch.accepted || 0), 0);
  const booked = value => value.booked + ' / ' + value.capacity + ' (' + Math.round(100 * value.booked / value.capacity) + '%)';
  const metrics = [
    ['Sender stock', 'sender'], ['Receiver stock', 'receiver'],
    ['Uncovered by deadline', 'shortage'], ['Sender expiring in 7 days', 'sender_expiring'],
    ['Receiver expiring in 7 days', 'receiver_expiring'], ['Courier slots booked', 'booked'],
  ];
  const value = (state, key) => key === 'booked' ? booked(state) : count(state[key]);
  const difference = before.shortage - after.shortage;
  return <Panel className="simulation-impact" title={'Transfer #' + row.id + ' · Before and after'}
    description={row.blood_group + ' ' + row.component + ' · ' + row.from_bank_name + ' → ' + row.to_bank_name}>
    <div className="simulation-outcome">
      <strong>{unitLabel(accepted)} accepted of {row.quantity} sent</strong>
      <span>{difference === 0 ? 'Shortage unchanged' : unitLabel(Math.abs(difference)) + (difference > 0 ? ' fewer uncovered' : ' more uncovered')}</span>
      {row.quantity !== accepted && <span>{unitLabel(row.quantity - accepted)} unaccepted · {row.resolution || row.reason?.replaceAll('_', ' ')}</span>}
    </div>
    <DataTable label="Transfer impact" rows={metrics} rowKey={item => item[1]} columns={[
      {name: 'Measure', render: item => item[0]},
      {name: 'Before reservation', numeric: true, render: item => value(before, item[1])},
      {name: 'After arrival', numeric: true, render: item => value(after, item[1])},
    ]} />
    <p className="panel-footnote">Shortage uses accepted deliveries available by {updateLabel(row.latest_arrival_at)}. Expiry uses the same seven-day window in both columns. Other activity between snapshots can change these totals.</p>
  </Panel>;
}
