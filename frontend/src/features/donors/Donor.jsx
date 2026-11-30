import WorkspaceBrief from '../../shared/WorkspaceBrief';
import { useState } from 'react';
import { ArrowRight, HeartHandshake, MapPin } from 'lucide-react';
import { createDonor, getBloodBanks, getMyProfile } from '../../shared/api';
import { dateLabel, errorMessage } from '../../shared/format';
import { useResource } from '../../shared/useResource';
import { BloodGroupField, DataTable, Empty, Notice, PageHeading, Panel, ResourceState, Tag } from '../../shared/ui';
import { FacilitiesTable } from '../../shared/supply';

function ProfileForm({ donor, reload }) {
  const [name, setName] = useState(donor?.name || '');
  const [phone, setPhone] = useState(donor?.phone || '');
  const [city, setCity] = useState(donor?.city || '');
  const [group, setGroup] = useState(donor?.blood_group || 'O+');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await createDonor({ name, phone, city, blood_group: group });
      await reload();
      setNotice({ tone: 'success', message: 'Your donor profile was saved.' });
    } catch (error) {
      setNotice({ tone: 'danger', message: errorMessage(error, 'Could not save your donor profile.') });
    } finally {
      setBusy(false);
    }
  };

  return <Panel title={donor ? 'Your details' : 'Register as a donor'} actions={donor && <Tag tone="success">Registered</Tag>}>
    {notice && <div className="form-notice"><Notice tone={notice.tone}>{notice.message}</Notice></div>}
    <form className="form-layout panel-body" onSubmit={submit}>
      <div className="form-grid">
        <label className="field"><span>Full name</span><input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required /></label>
        <label className="field"><span>Phone number</span><input value={phone} onChange={(event) => setPhone(event.target.value)} type="tel" autoComplete="tel" required /></label>
        <BloodGroupField value={group} onChange={setGroup} />
        <label className="field"><span>City</span><input value={city} onChange={(event) => setCity(event.target.value)} autoComplete="address-level2" required /></label>
      </div>
      <div className="form-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}<ArrowRight size={17} aria-hidden="true" /></button></div>
    </form>
  </Panel>;
}

function Profile({ resource }) {
  return <>
    <PageHeading title="Donor profile" description="Keep your contact details and blood group available to the donor registry." />
    <ResourceState resource={resource}>
      {resource.data && <div className="form-and-aside">
        <ProfileForm donor={resource.data.donor} reload={resource.reload} />
        <aside className="guide">
          <h2>Plan your donation</h2>
          <p>Contact a donation center to ask about availability and schedule your visit.</p>
          <a href="#centers" className="inline-link"><MapPin size={17} aria-hidden="true" />Find a center<ArrowRight size={15} aria-hidden="true" /></a>
          <a href="#history" className="inline-link"><HeartHandshake size={17} aria-hidden="true" />View donation history<ArrowRight size={15} aria-hidden="true" /></a>
        </aside>
      </div>}
    </ResourceState>
  </>;
}

function Centers() {
  const [query, setQuery] = useState('');
  const resource = useResource(getBloodBanks, 'Could not load donation centers.');
  return <>
    <PageHeading title="Donation centers" description="Find a nearby facility and contact it to plan a donation." />
    <ResourceState resource={resource}>
      {resource.data && <Panel title="Center directory" actions={<label className="field field-compact">Find a center<input type="search" placeholder="City or center name" value={query} onChange={e => setQuery(e.target.value)} /></label>}><FacilitiesTable rows={resource.data.filter(center => [center.city, center.name].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())))} kind="centers" /></Panel>}
    </ResourceState>
  </>;
}

function History({ resource }) {
  return <>
    <PageHeading title="Donation history" description="Review donations verified by a blood bank administrator." />
    <ResourceState resource={resource}>
      {resource.data && <Panel title="Verified donations" description={`${resource.data.donation_count} donations on record`}>
        {resource.data.donations.length ? <DataTable label="Verified donations" rows={resource.data.donations} rowKey={(row) => row.id} columns={[
          { name: 'Date', render: (row) => <strong>{dateLabel(row.donated_on)}</strong> },
          { name: 'Verified by', render: (row) => row.verified_by },
        ]} /> : <Empty title="No verified donations yet">Verified donations will appear here once recorded.</Empty>}
      </Panel>}
    </ResourceState>
  </>;
}

export default function Donor({ page }) {
  const profile = useResource(getMyProfile, 'Could not load your donor account.', page !== 'centers');
  if (page === 'dashboard') return <>
    <PageHeading title="Donor overview" description="Review your registration and plan your next visit." />
    <ResourceState resource={profile}>{profile.data && <WorkspaceBrief icon={HeartHandshake} title={profile.data.donor?.name || 'Donor registration'}
      metrics={[['Profile', profile.data.donor ? 'Registered' : 'Incomplete'], ['Blood group', profile.data.donor?.blood_group || 'Unknown'], ['Verified donations', profile.data.donation_count]]}
      action={profile.data.donor ? 'Find a donation center' : 'Register profile'} href={profile.data.donor ? '#centers' : '#donate'} />}</ResourceState>
  </>;
  if (page === 'centers') return <Centers />;
  if (page === 'history') return <History resource={profile} />;
  return <Profile resource={profile} />;
}
