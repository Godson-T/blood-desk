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
          <p>Use only invented details for this demonstration.</p>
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
    <PageHeading title="Donation centers" description="Browse simulated facilities. Contact details are fictional." />
    <ResourceState resource={resource}>
      {resource.data && <Panel title="Center directory" actions={<label className="field field-compact">Find a center<input type="search" placeholder="City or center name" value={query} onChange={e => setQuery(e.target.value)} /></label>}><FacilitiesTable rows={resource.data.filter(center => [center.city, center.name].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())))} kind="centers" /></Panel>}
    </ResourceState>
  </>;
}

function DonationTable({ rows }) {
  return <DataTable label="Verified donations" rows={rows} rowKey={(row) => row.id} columns={[
          { name: 'Date', render: (row) => <strong>{dateLabel(row.donated_on)}</strong> },
          { name: 'Verified by', render: (row) => row.verified_by },
        ]} />;
}

function History({ resource }) {
  return <>
    <PageHeading title="Donation history" description="Review donations verified by a blood bank administrator." />
    <ResourceState resource={resource}>
      {resource.data && <Panel title="Verified donations" description={`${resource.data.donation_count} donations on record`}>
        {resource.data.donations.length ? <DonationTable rows={resource.data.donations} /> : <Empty title="No verified donations yet">Verified donations will appear here once recorded.</Empty>}
      </Panel>}
    </ResourceState>
  </>;
}

function DonorVisits({ profile }) {
  const centers = useResource(getBloodBanks, 'Could not load donation centers.');
  const city = profile.donor?.city?.trim();
  const local = centers.data?.filter(row => city && row.city?.trim().toLowerCase() === city.toLowerCase());
  const locations = local?.length ? local : centers.data;
  return <>
    <ResourceState resource={centers}>
      {locations && <Panel title={local?.length ? `Centers in ${city}` : 'Donation centers'}
        description="Simulated directory for demonstration only."
        actions={<a className="inline-link" href="#centers">Find a donation center <ArrowRight size={16} /></a>}>
        <FacilitiesTable kind="centers" rows={locations.slice(0, 3)} />
      </Panel>}
    </ResourceState>
    <Panel title="Recent donations" actions={<a href="#history" className="inline-link">Full history <ArrowRight size={16} /></a>}>
      {profile.donations.length ? <DonationTable rows={profile.donations.slice(0, 3)} /> :
        <p className="panel-body">Your first donation will appear here once an administrator verifies it.</p>}
    </Panel>
  </>;
}

export default function Donor({ page, readOnly }) {
  const profile = useResource(getMyProfile, 'Could not load your donor account.', page !== 'centers');
  if (page === 'dashboard') return <>
    <PageHeading title="Donor overview" description="Review your registration and plan your next visit." />
    <ResourceState resource={profile}>{profile.data && <>
      <section className="donor-identity" aria-label="Donor account">
        <div className="donor-group"><span className="sr-only">Blood group </span>{profile.data.donor?.blood_group || '—'}</div>
        <div>
          <h2>{profile.data.donor?.name || 'Donor registration'}</h2>
          <p>{profile.data.donor ? [profile.data.donor.city, 'Registered donor'].filter(Boolean).join(' · ') : 'Complete your profile to register.'}</p>
          <a className="inline-link" href="#donate">{profile.data.donor ? 'Edit profile' : 'Register profile'} <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
        <div className="donation-count"><HeartHandshake size={30} aria-hidden="true"/><strong>{profile.data.donation_count}</strong> {profile.data.donation_count === 1 ? 'Verified donation' : 'Verified donations'}</div>
      </section>
      <div className="donor-visits"><DonorVisits profile={profile.data} /></div>
    </>}</ResourceState>
  </>;
  if (page === 'centers') return <Centers />;
  if (page === 'history') return <History resource={profile} />;
  if (readOnly) return <PageHeading title="Donor profile" description="Editing profiles is disabled in this read-only workspace." />;
  return <Profile resource={profile} />;
}
