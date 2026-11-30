import WorkspaceBrief from '../../shared/WorkspaceBrief';
import { useState } from 'react';
import { ArrowRight, ClipboardList, Package } from 'lucide-react';
import { createRequest, getRegionalInventory, getRequests } from '../../shared/api';
import { useResource } from '../../shared/useResource';
import { BloodGroupField, Notice, PageHeading, Panel, ResourceState } from '../../shared/ui';
import { errorMessage } from '../../shared/format';
import { StockTable } from '../../shared/supply';
import RequestTable from './RequestTable';

function NewRequest() {
  const stock = useResource(getRegionalInventory, 'Could not load regional availability.');
  const [group, setGroup] = useState('O+');
  const [quantity, setQuantity] = useState('2');
  const [priority, setPriority] = useState('normal');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const request = await createRequest({ blood_group: group, quantity: Number(quantity), priority });
      setNotice({ tone: 'success', message: `Request #${request.id} submitted.` });
    } catch (error) {
      setNotice({ tone: 'danger', message: errorMessage(error, 'Could not submit your request. Try again.') });
    } finally {
      setBusy(false);
    }
  };

  return <>
    <PageHeading title="New blood request" description="Request whole-blood units for your hospital." />
    <div className="form-and-aside">
      <Panel title="Request details">
        {notice && <div className="form-notice"><Notice tone={notice.tone}>{notice.message}</Notice></div>}
        <form className="form-layout panel-body" onSubmit={submit}>
          <div className="form-grid">
            <BloodGroupField value={group} onChange={setGroup} />
            <label className="field"><span>Units needed</span>
              <input required type="number" min="1" max="50" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            </label>
          </div>
          <ResourceState resource={stock}>{stock.data && <p className="notice">Reported regional stock for {group}: <strong>{stock.data.find(row => row.blood_group === group)?.total_quantity ?? 0} units</strong>. Fulfillment depends on stock at the receiving blood bank.</p>}</ResourceState>
          <label className="field"><span>Priority</span>
            <select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="normal">Normal</option><option value="urgent">Urgent</option>
            </select>
          </label>
          <div className="form-actions"><button className="button button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}<ArrowRight size={17} aria-hidden="true" /></button></div>
        </form>
      </Panel>
      <aside className="guide">
        <h2>After you submit</h2>
        <p>A blood bank reviews the request and fulfills it from usable stock when available.</p>
        <a href="#requests" className="inline-link"><ClipboardList size={17} aria-hidden="true" /> Track my requests <ArrowRight size={15} aria-hidden="true" /></a>
        <a href="#stock" className="inline-link"><Package size={17} aria-hidden="true" /> Check regional stock <ArrowRight size={15} aria-hidden="true" /></a>
      </aside>
    </div>
  </>;
}

function History({ overview = false }) {
  const [status, setStatus] = useState('all');
  const resource = useResource(getRequests, 'Could not load hospital requests.');
  return <>
    <PageHeading title={overview ? "Hospital overview" : "My requests"} description="Track requests submitted by your hospital."
      actions={<a className="button button-primary" href="#new-request">New request<ArrowRight size={16} aria-hidden="true" /></a>} />
    <ResourceState resource={resource}>
      {overview && resource.data && <WorkspaceBrief icon={ClipboardList} title="Request status"
        metrics={[
          ['Awaiting fulfillment', resource.data.filter(r => r.status === 'pending').length],
          ['Urgent and pending', resource.data.filter(r => r.status === 'pending' && r.priority === 'urgent').length],
          ['Fulfilled', resource.data.filter(r => r.status === 'fulfilled').length],
        ]} href="#stock" action="Check regional stock" />}
      {resource.data && <Panel title="Request history" description={`${resource.data.length} requests submitted`}
        actions={<label className="field field-compact">Request status<select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="all">All statuses</option><option value="pending">Pending</option><option value="fulfilled">Fulfilled</option>
        </select></label>}>
        <RequestTable requests={resource.data.filter(row => status === 'all' || row.status === status).reverse()} />
      </Panel>}
    </ResourceState>
  </>;
}

function RegionalStock() {
  const resource = useResource(getRegionalInventory, 'Could not load regional stock.');
  return <>
    <PageHeading title="Regional stock" description="Usable whole-blood units reported across the network." />
    <ResourceState resource={resource}>
      {resource.data && <Panel title="Whole-blood availability"><StockTable rows={resource.data} /></Panel>}
    </ResourceState>
  </>;
}

export default function Hospital({ page }) {
  if (page === 'dashboard') return <History overview />;
  if (page === 'requests') return <History />;
  if (page === 'stock') return <RegionalStock />;
  return <NewRequest />;
}
