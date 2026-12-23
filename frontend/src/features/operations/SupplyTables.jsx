import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BloodGroup, DataTable, Empty, Tag } from '../../shared/ui';
import { count, dateLabel, unitLabel, updateLabel } from '../../shared/format';

const risk = { critical: ['danger', 'Critical'], warning: ['warning', 'Warning'] };

export const rankShortages = (rows) => [...rows].sort((a, b) =>
  Number(b.severity === 'critical') - Number(a.severity === 'critical') ||
  a.first_needed_date.localeCompare(b.first_needed_date) ||
  b.shortage_amount - a.shortage_amount
);

const shortageKey = row => JSON.stringify([row.blood_bank_id, row.blood_group, row.component]);

export function ShortageTable({ rows, compact = false, transfers = [] }) {
  const dialog = useRef(null);
  const [selection, setSelection] = useState(null);
  const selected = rows.find(row => shortageKey(row) === selection);
  useEffect(() => {
    if (!selected) {
      if (dialog.current?.open) dialog.current.close();
      setSelection(null);
    } else if (!dialog.current.open) dialog.current.showModal();
  }, [selected]);
  const options = selected ? transfers.filter((row) => row.to_bank_id === selected.blood_bank_id &&
    row.blood_group === selected.blood_group && row.component === selected.component) : [];
  const proposed = options.reduce((sum, row) => sum + row.recommended_quantity, 0);
  if (!rows.length) return <Empty title="No projected shortages listed">
    Shortages appear when recent usage supports a forecast.
  </Empty>;
  const columns = [
    { name: 'Facility', render: row => <div className="name-cell"><strong>{row.blood_bank_name}</strong>
      <small>{row.component}</small></div> },
    { name: 'Group', render: row => <BloodGroup>{row.blood_group}</BloodGroup> },
    ...(!compact ? [
      { name: 'Demand', numeric: true, render: row => count(Math.ceil(row.predicted_demand)) },
      { name: 'Covered locally', numeric: true, render: row => count(row.available_stock) },
      { name: 'Inbound', numeric: true, render: row => count(row.committed_inbound || 0) },
    ] : []),
    { name: 'Short', numeric: true, render: row => <strong className="danger-text">{unitLabel(row.shortage_amount)}</strong> },
    { name: 'Needed', render: row => dateLabel(row.first_needed_date, true) },
    { name: 'Severity', render: row => <Tag tone={risk[row.severity][0]}>{risk[row.severity][1]}</Tag> },
    { name: 'Transfers', render: row => <button type="button" className="review-link"
      aria-label={`View options for ${row.blood_group} ${row.component} at ${row.blood_bank_name}`}
      onClick={() => setSelection(shortageKey(row))}>Review <ArrowRight size={14} aria-hidden="true"/></button> },
  ];
  return <><DataTable label="Projected shortages" columns={columns} rows={rows} rowKey={shortageKey} />
    <dialog className="shortage-detail" ref={dialog} onClose={() => setSelection(null)} aria-labelledby="shortage-detail-title">
      {selected && <>
        <button className="button" onClick={() => dialog.current.close()}>Close</button>
        <h2 id="shortage-detail-title">{selected.blood_bank_name}</h2>
        <p>{selected.blood_group} {selected.component} · First needed {dateLabel(selected.first_needed_date)}</p>
        {selected.committed_inbound > 0 && <p>{unitLabel(selected.committed_inbound)} already committed and deducted from the gap.</p>}
        <h3>{count(proposed)} of {unitLabel(selected.shortage_amount)} proposed</h3>
        <p>{unitLabel(selected.shortage_amount - proposed)} still uncovered over the forecast window.</p>
        {options.length ? <ul>{options.map((row) => <li key={JSON.stringify([row.courier_code, row.departure_at])}>
          <strong>{row.from_bank_name} · {unitLabel(row.recommended_quantity)}</strong>
          <p>Courier {row.courier_code} · Departs {updateLabel(row.departure_at)}</p>
          <p>Arrives {updateLabel(row.arrival_at)}</p>
        </li>)}</ul> : <Empty title="No eligible scheduled transfer" />}
      </>}
    </dialog></>;
}

export function ExpiryTable({ rows }) {
  if (!rows.length) return <Empty title="No upcoming expiries listed" />;
  return <DataTable label="Upcoming expiries" rows={rows}
    rowKey={(row) => JSON.stringify([row.blood_bank_id, row.blood_group, row.component, row.expiry_date, row.quantity_at_risk, row.batch])}
    columns={[
      { name: 'Facility', render: (row) => <strong>{row.blood_bank_name}</strong> },
      { name: 'Blood product', render: (row) => <div className="product-label"><BloodGroup>{row.blood_group}</BloodGroup><span>{row.component}</span></div> },
      { name: 'Units expiring', numeric: true, render: (row) => count(row.quantity_at_risk) },
      { name: 'Expiry date', render: (row) => dateLabel(row.expiry_date) },
      { name: 'Time remaining', render: (row) => <Tag tone={risk[row.severity][0]}>{row.days_until_expiry} days</Tag> },
    ]} />;
}

export function TransferTable({ rows }) {
  if (!rows.length) return <Empty title="No eligible transfers">
    Suitable surplus must reach a facility by the demand date and before expiry.
  </Empty>;
  return <DataTable label="Proposed transfers" rows={rows}
    rowKey={(row) => JSON.stringify([row.courier_code, row.departure_at, row.blood_group, row.component])}
    columns={[
      { name: 'Route', render: (row) => <div className="table-route">
        <strong>{row.from_bank_name}</strong><ArrowRight size={14} aria-hidden="true" />
        <strong><span className="sr-only">To </span>{row.to_bank_name}</strong>
      </div> },
      { name: 'Blood product', render: (row) => <div className="product-label"><BloodGroup>{row.blood_group}</BloodGroup><span>{row.component}</span></div> },
      { name: 'Units', numeric: true, render: (row) => <strong>{count(row.recommended_quantity)}</strong> },
      { name: 'Courier run', render: (row) => <div><strong>{row.courier_code}</strong><p>Departs {updateLabel(row.departure_at)}</p><p>Arrives {updateLabel(row.arrival_at)}</p></div> },
      { name: 'Units by expiry', render: (row) => <details className="expiry-details">
        <summary>{dateLabel(row.earliest_expiry_date, true)} earliest</summary>
        <ul>{row.quantity_by_expiry.map((entry) => <li key={entry.expiry_date}>
          {dateLabel(entry.expiry_date)} · {unitLabel(entry.quantity)}
        </li>)}</ul>
      </details> },
    ]} />;
}
