import { BloodGroup, DataTable, Empty } from './ui';
import { count, dateLabel } from './format';

export function StockTable({ rows }) {
  if (!rows.length) return <Empty title="No stock reported" />;
  return <DataTable label="Inventory by blood group" rows={rows} rowKey={(row) => row.blood_group}
    columns={[
      { name: 'Blood group', render: (row) => <BloodGroup>{row.blood_group}</BloodGroup> },
      { name: 'Usable units', numeric: true, render: (row) => <strong>{count(row.total_quantity)}</strong> },
      { name: 'Expiring in 7 days', numeric: true, render: (row) => count(row.units_expiring_soon) },
      { name: 'Earliest expiry', render: (row) => dateLabel(row.expiry_date_soonest) },
    ]} />;
}

export function FacilitiesTable({ rows, kind = 'banks' }) {
  if (!rows.length) return <Empty title="No locations listed" />;
  return <DataTable label={kind === 'banks' ? 'Blood banks' : 'Donation centers'} rows={rows} rowKey={(row) => row.id}
    columns={[
      { name: 'Location', render: (row) => <strong>{row.name}</strong> },
      { name: 'City', render: (row) => row.city },
      { name: 'Contact', render: (row) => kind === 'centers' && row.contact && /^[+\d\s()-]+$/.test(row.contact)
        ? <a href={'tel:' + row.contact.replace(/[^+\d]/g, '')} aria-label={'Call ' + row.name + ' at ' + row.contact}>{row.contact}</a> : row.contact || '—' },
      ...(kind === 'banks' ? [{ name: 'Storage capacity', numeric: true, render: (row) => count(row.capacity) + ' units' }] : []),
    ]} />;
}
