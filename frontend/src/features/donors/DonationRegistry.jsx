import { useState } from 'react';
import { getAdminDonors, recordDonorDonation } from '../../shared/api';
import { count, dateLabel, errorMessage } from '../../shared/format';
import { useResource } from '../../shared/useResource';
import { BloodGroup, DataTable, Empty, Notice, PageHeading, Panel, ResourceState } from '../../shared/ui';

export default function DonationRegistry({ readOnly }) {
  const resource = useResource(getAdminDonors, 'Could not load registered donors.');
  const [recording, setRecording] = useState(null);
  const [notice, setNotice] = useState(null);

  const record = async (row) => {
    setRecording(row.id);
    setNotice(null);
    try {
      await recordDonorDonation(row.id);
      setNotice({ tone: 'success', message: `${row.name} has a verified donation on record.` });
      await resource.reload();
    } catch (error) {
      setNotice({ tone: 'danger', message: errorMessage(error, 'Could not record the donation.') });
    } finally {
      setRecording(null);
    }
  };

  const columns = [
    { name: 'Donor', render: (row) => <div className="name-cell"><strong>{row.name}</strong><small>{row.city}</small></div> },
    { name: 'Blood group', render: (row) => <BloodGroup>{row.blood_group}</BloodGroup> },
    { name: 'Last donation', render: (row) => dateLabel(row.last_donation) },
    { name: 'Donations', numeric: true, render: (row) => count(row.donation_count) },
    { name: 'Action', render: (row) => <button className="button button-small" onClick={() => record(row)} disabled={readOnly || recording !== null}
      aria-label={`Record donation for ${row.name}`}>{recording === row.id ? 'Recording…' : 'Record donation'}</button> },
  ];

  return <>
    <PageHeading title="Donation registry" description="Review registered donors and record verified donations." />
    {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
    <ResourceState resource={resource}>
      {resource.data && <Panel title="Donor ledger">
        {resource.data.length
          ? <DataTable label="Donation registry" rows={resource.data} rowKey={(row) => row.id} columns={columns} />
          : <Empty title="No donors registered" />}
      </Panel>}
    </ResourceState>
  </>;
}
