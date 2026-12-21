import { useState } from 'react';
import { count } from '../../shared/format';
import { Empty, Panel } from '../../shared/ui';

export default function ExpiryWatch({ alerts, facilities }) {
  const [windowDays, setWindowDays] = useState(7);
  const rows = facilities.map(bank => {
    const batches = alerts.filter(batch => batch.blood_bank_id === bank.id && batch.days_until_expiry <= windowDays);
    return { bank, batches: batches.length, units: batches.reduce((sum, batch) => sum + batch.quantity_at_risk, 0) };
  }).filter(row => row.units > 0).sort((a,b) => b.units - a.units);
  return <Panel title="Expiry watch" description="Current stock reaching its expiry date within the selected window."
    actions={<label className="field field-compact"><span>Expiry window</span>
      <select value={windowDays} onChange={event => setWindowDays(Number(event.target.value))}>
        {[3,7,10].map(days => <option key={days} value={days}>Next {days} days</option>)}
      </select></label>}>
    {rows.length ? <ul className="expiry-watch">{rows.map(({bank,batches,units}) => <li key={bank.id}>
      <span>{bank.name}<small>{batches} {batches === 1 ? 'batch' : 'batches'}</small></span>
      <progress aria-label={bank.name + ' expiring units relative to the largest facility total'} value={units} max={rows[0].units}/>
      <strong>{count(units)} units</strong>
    </li>)}</ul> : <Empty title="No stock expires in this window" />}
  </Panel>;
}
