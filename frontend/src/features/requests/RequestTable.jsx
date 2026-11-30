import { BloodGroup, DataTable, Empty, Tag } from '../../shared/ui';
import { count } from '../../shared/format';

export default function RequestTable({ requests, action, hospitals, banks }) {
  if (!requests.length) return <Empty title="No requests to show" />;
  return <DataTable label="Blood requests" rows={requests} rowKey={(row) => row.id} columns={[
    { name: 'Request', render: (row) => <strong>#{row.id}</strong> },
    ...(hospitals ? [{ name: 'Hospital', render: (row) => hospitals.find((hospital) => hospital.id === row.hospital_id)?.name || '—' }] : []),
    { name: 'Blood group', render: (row) => <BloodGroup>{row.blood_group}</BloodGroup> },
    { name: 'Units', numeric: true, render: (row) => count(row.quantity) },
    { name: 'Priority', render: (row) => <Tag tone={row.priority === 'urgent' ? 'danger' : 'neutral'}>{row.priority === 'urgent' ? 'Urgent' : 'Normal'}</Tag> },
    { name: 'Status', render: (row) => <Tag tone={row.status === 'fulfilled' ? 'success' : 'warning'}>{row.status === 'fulfilled' ? 'Fulfilled' : 'Pending'}</Tag> },
    ...(banks ? [{ name: 'Fulfilled by', render: (row) => banks.find((bank) => bank.id === row.blood_bank_id)?.name || '—' }] : []),
    ...(action ? [{ name: 'Action', render: action }] : []),
  ]} />;
}
