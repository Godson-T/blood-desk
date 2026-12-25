import { useCallback, useState } from 'react';
import { ArrowRight, ClipboardList, Package } from 'lucide-react';
import { createRequest, getBloodBanks, getRegionalInventory, facilityNow } from '../../shared/api';
import { useResource } from '../../shared/useResource';
import { BloodGroupField, Notice, PageHeading, Panel, ResourceState } from '../../shared/ui';
import { COMPONENTS, errorMessage, unitLabel } from '../../shared/format';
import { StockTable } from '../../shared/supply';
import RequestTable from './RequestTable';

function ComponentField({ value, onChange }) {
  return <label className="field"><span>Component</span>
    <select value={value} onChange={event => onChange(event.target.value)}>
      {COMPONENTS.map(name => <option key={name}>{name}</option>)}
    </select>
  </label>;
}

// Remount on product changes so a slow response never displays under another component.
function RegionalAvailability({ component, group }) {
  const fetchStock = useCallback(() => getRegionalInventory(component), [component]);
  const stock = useResource(fetchStock, 'Could not load regional stock.');
  const row = stock.data?.find(item => item.blood_group === group);
  return <ResourceState resource={stock}>
    {group ? <Notice>{row ? <><strong>{unitLabel(row.total_quantity)}</strong> of {group} {component} reported across the region.</> :
      <>No regional report for {group} {component}.</>} The selected bank will confirm availability.</Notice>
      : stock.data && <StockTable rows={stock.data} />}
  </ResourceState>;
}

function NewRequest({ banks, user, readOnly }) {
  const [component, setComponent] = useState(COMPONENTS[0]);
  const [group, setGroup] = useState('O+');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const submit = async event => {
    event.preventDefault();
    if (busy || readOnly || !user?.hospital_id) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNotice(null);
    try {
      const request = await createRequest({
        component, blood_group: group, quantity: Number(form.get('quantity')),
        destination_bank_id: Number(form.get('bank')), needed_by: form.get('deadline'),
        priority: form.get('priority'), hospital_id: user.hospital_id,
      });
      setNotice({ tone: 'success', message: `Request #${request.id} submitted.` });
    } catch (error) {
      setNotice({ tone: 'danger', message: errorMessage(error, 'Could not submit your request. Check the details and try again.') });
    } finally {
      setBusy(false);
    }
  };

  const now = facilityNow();
  const earliest = new Date(now.getTime() + (1 - now.getTimezoneOffset()) * 60000).toISOString().slice(0, 16);
  return <>
    <PageHeading title="New blood request" description="Choose a blood bank and specify when your hospital needs the units." />
    {readOnly ? <Notice>Requests cannot be submitted in read-only mode.</Notice> :
      !user?.hospital_id ? <Notice tone="danger">Ask an administrator to link your account to a hospital.</Notice> :
      <div className="form-and-aside">
        <Panel title="Request details">
          {notice && <div className="form-notice"><Notice tone={notice.tone}>{notice.message}</Notice></div>}
          {notice?.tone === 'success' ? <div className="panel-body">
            <button className="button" onClick={() => setNotice(null)}>Start another request</button>
          </div> : <ResourceState resource={banks}>
            {banks.data?.length === 0 ? <div className="panel-body"><Notice>No blood banks available.</Notice></div> :
              <form className="form-layout panel-body" onSubmit={submit} aria-busy={busy}>
                <label className="field"><span>Receiving blood bank</span>
                  <select required name="bank" defaultValue="">
                    <option value="" disabled>Choose a blood bank</option>
                    {banks.data?.map(bank => <option key={bank.id} value={bank.id}>{bank.name} · {bank.city}</option>)}
                  </select>
                </label>
                <ComponentField value={component} onChange={setComponent} />
                <div className="form-grid">
                  <BloodGroupField value={group} onChange={setGroup} />
                  <label className="field"><span>Units needed</span>
                    <input required name="quantity" type="number" min="1" max="50" />
                  </label>
                </div>
                <RegionalAvailability key={component} component={component} group={group} />
                <label className="field"><span>Needed by (facility local time)</span>
                  <input type="datetime-local" required name="deadline" min={earliest} />
                </label>
                <label className="field"><span>Priority</span>
                  <select name="priority">
                    <option value="normal">Normal</option><option value="urgent">Urgent</option>
                  </select>
                </label>
                <div className="form-actions"><button className="button button-primary" disabled={busy}>
                  {busy ? 'Submitting…' : 'Submit request'}<ArrowRight size={17} aria-hidden="true" />
                </button></div>
              </form>}
          </ResourceState>}
        </Panel>
        <aside className="guide">
          <h2>After you submit</h2>
          <p>Track reserved and fulfilled units in My requests. You can cancel any remaining units there.</p>
          <a href="#requests" className="inline-link"><ClipboardList size={17} aria-hidden="true" /> Track my requests <ArrowRight size={15} aria-hidden="true" /></a>
          <a href="#stock" className="inline-link"><Package size={17} aria-hidden="true" /> Check regional stock <ArrowRight size={15} aria-hidden="true" /></a>
        </aside>
      </div>}
  </>;
}

function RegionalStock() {
  const [component, setComponent] = useState(COMPONENTS[0]);
  return <>
    <PageHeading title="Regional stock" description="Reported availability across the network." />
    <Panel title="Available units" actions={<ComponentField value={component} onChange={setComponent} />}>
      <RegionalAvailability key={component} component={component} />
    </Panel>
  </>;
}

export default function Hospital({ page, user, readOnly }) {
  const banks = useResource(getBloodBanks, 'Could not load blood bank details.', page !== 'stock');
  if (page === 'stock') return <RegionalStock />;
  if (page === 'new-request') return <NewRequest banks={banks} user={user} readOnly={readOnly} />;
  return <>
    <PageHeading title={page === 'dashboard' ? 'Hospital overview' : 'My requests'}
      description="Track requests submitted by your hospital."
      actions={!readOnly && user?.hospital_id && <a className="button button-primary" href="#new-request">New request<ArrowRight size={16} aria-hidden="true" /></a>} />
    <RequestTable overview={page === 'dashboard'} user={user} banks={banks.data} readOnly={readOnly} />
  </>;
}
