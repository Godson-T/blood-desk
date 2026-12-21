import { useState } from 'react';
import { BloodGroup, DataTable, Empty } from './ui';
import { count, dateLabel } from './format';

export function StockTable({ rows: all }) {
  const [product, setProduct] = useState('');
  const products = [...new Set(all.map(row => row.component))];
  const selected = products.includes(product) ? product : products[0];
  const rows = all.filter(row => row.component === selected);
  if (!rows.length) return <Empty title="No stock reported" />;
  const maximum = Math.max(1, ...rows.map(row => row.total_quantity));
  return <>
    {products.length > 1 && <label className="field field-compact product-picker"><span>Component</span>
      <select value={selected} onChange={e => setProduct(e.target.value)}>
        {products.map(p => <option key={p}>{p}</option>)}
      </select>
    </label>}
    <DataTable label="Inventory by blood group" rows={rows} rowKey={(row) => row.blood_group}
    columns={[
      { name: 'Blood group', render: (row) => <BloodGroup>{row.blood_group}</BloodGroup> },
      { name: rows[0].snapshot_at ? 'Reported units' : 'Usable units', numeric: true, render: (row) => <div className="stock-amount">
        <span className="stock-bar" aria-hidden="true"><i style={{ width: (100 * row.total_quantity / maximum) + '%' }} /></span>
        <strong>{count(row.total_quantity)}</strong>
      </div> },
      { name: 'Reserved', numeric: true, render: row => row.reserved_quantity == null ? '—' : count(row.reserved_quantity) },
      { name: 'Expiring in 7 days', numeric: true, render: (row) => row.units_expiring_soon == null ? '—' : count(row.units_expiring_soon) },
      { name: 'Earliest expiry', render: (row) => dateLabel(row.expiry_date_soonest) },
    ]} /></>;
}

export function FacilitiesTable({ rows, kind = 'banks' }) {
  if (!rows.length) return <Empty title="No locations listed" />;
  return <DataTable label={kind === 'banks' ? 'Blood banks' : 'Donation centers'} rows={rows} rowKey={(row) => row.id}
    columns={[
      { name: 'Location', render: (row) => <strong>{row.name}</strong> },
      { name: 'City', render: (row) => row.city },
      { name: 'Contact', render: (row) => row.contact || '—' },
      ...(kind === 'banks' ? [{ name: 'Storage capacity', numeric: true, render: (row) => row.capacity == null ? '—' : count(row.capacity) + ' units' }] : []),
    ]} />;
}
