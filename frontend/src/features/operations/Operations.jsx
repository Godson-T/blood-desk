import ExpiryWatch from './ExpiryWatch';
import WorkspaceBrief from '../../shared/WorkspaceBrief';
import { lazy, Suspense, useState } from 'react';
import { ArrowLeftRight, Building2 } from 'lucide-react';
import Overview from './Overview';
import { ExpiryTable, rankShortages, ShortageTable, TransferTable } from './SupplyTables';
import { FacilitiesTable, StockTable } from '../../shared/supply';
import { Feed, useAlertFeed } from './Feed';
import { BankRequests } from '../requests/BankRequests';
import DonationRegistry from '../donors/DonationRegistry';
import { Empty, Loading, PageHeading, Panel, ResourceState, Tag } from '../../shared/ui';
import { BLOOD_GROUPS, count } from '../../shared/format';

const Forecast = lazy(() => import('./Forecast'));

const headings = {
  dashboard: ['Operations overview', 'Review projected shortages and see where surplus can help.'],
  inventory: ['Inventory', 'Review usable stock and upcoming expiries across the network.'],
  redist: ['Redistribution', 'Review suggested routes before coordinating a transfer with facilities.'],
  alerts: ['Alerts', 'Monitor forecast shortages, expiring batches, and live events.'],
  banks: ['Blood banks', 'Facility contacts and reported storage capacities.'],
  forecasts: ['Demand forecasts', 'Explore projected demand by facility and blood group.'],
};

function Redistribution({ data }) {
  const [group, setGroup] = useState('');
  const rows = data.redistribution_recs.filter((row) => !group || row.blood_group === group);
  const units = rows.reduce((sum, row) => sum + row.recommended_quantity, 0);
  return <Panel title="Proposed routes" description={`${count(rows.length)} routes · ${count(units)} units`}
    actions={<label className="field field-compact"><span>Blood group</span><select value={group} onChange={(event) => setGroup(event.target.value)}>
      <option value="">All groups</option>{BLOOD_GROUPS.map((item) => <option key={item}>{item}</option>)}
    </select></label>}>
    {!data.forecasts.length ? <Empty title="Demand forecasts unavailable">Recent usage is required to evaluate transfer options.</Empty>
      : group && !rows.length ? <Empty title={`No proposed routes for ${group}`} />
        : <TransferTable rows={rows} />}
    <div className="panel-footnote"><ArrowLeftRight size={16} aria-hidden="true" />Recommendations are advisory. Facilities coordinate approval and transport.</div>
  </Panel>;
}

function Alerts({ data, feed }) {
  const [view, setView] = useState('shortages');
  const grouped = new Map();
  for (const row of data.expiry_alerts) {
    const key = JSON.stringify([row.blood_bank_id, row.blood_group, row.component]);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  }
  const expiryAlerts = [...grouped.values()];
  return <>
    <div className="tabs" role="group" aria-label="Alert category">
      {[['shortages', 'Projected shortages', data.shortage_alerts.length], ['expiry', 'Upcoming expiry', expiryAlerts.length], ['live', 'Live feed', feed.events.length]].map(([id, label, size]) => (
        <button key={id} type="button" onClick={() => setView(id)} aria-pressed={view === id}>{label} <span>{size}</span></button>
      ))}
    </div>
    {view === 'shortages' && <Panel title="Projected shortages" description="Demand that current stock cannot cover within the forecast window"><ShortageTable transfers={data.redistribution_recs} rows={rankShortages(data.shortage_alerts)} /></Panel>}
    {view === 'expiry' && <Panel title="Upcoming expiry" description="Batches expiring within ten days">{expiryAlerts.length ? expiryAlerts.map((batches) => {
      const first = batches[0];
      return <details className="expiry-group" key={JSON.stringify([first.blood_bank_id, first.blood_group, first.component])}>
        <summary>{first.blood_bank_name} ? {first.blood_group} {first.component} ? Review batches ({batches.length})</summary>
        <ExpiryTable rows={batches.map((batch, index) => ({ ...batch, batch: index }))} />
      </details>;
    }) : <Empty title="No upcoming expiries listed" />}</Panel>}
    {view === 'live' && <Feed feed={feed} />}
  </>;
}

export default function Operations({ page, user, dashboard }) {
  const feed = useAlertFeed(dashboard.reload);
  if (page === 'donors') return <DonationRegistry />;
  if (page === 'requests') return <BankRequests banks={dashboard.data?.blood_banks} hospitals={dashboard.data?.hospitals}
    user={user} onRefresh={dashboard.reload} />;
  const [title, description] = headings[page];
  const data = dashboard.data;
  if (page === 'dashboard' && user.role === 'bloodbank') {
    const bank = data?.blood_banks.find(item => item.name.toLowerCase() === user.full_name?.toLowerCase());
    const pending = data?.blood_requests.filter(item => item.status === 'pending') || [];
    return <>
      <PageHeading title="Blood bank overview" description={bank?.name || 'Hospital fulfillment and facility transfers'} />
      <ResourceState resource={dashboard}>{data && <>
        <WorkspaceBrief icon={Building2} title="Fulfillment desk" metrics={[
          ['Network requests pending', pending.length],
          ['Urgent and pending', pending.filter(item => item.priority === 'urgent').length],
          ['Outgoing units proposed', bank ? data.redistribution_recs.filter(item => item.from_bank_id === bank.id).reduce((sum,item) => sum + item.recommended_quantity, 0) : 'Unknown'],
        ]} action="Review hospital requests" href="#requests" />
        {bank && <Panel title="Outgoing courier manifest" description="Proposed shipments from your facility, ordered by departure.">
          <TransferTable rows={data.redistribution_recs.filter(row => row.from_bank_id === bank.id).sort((a,b) => a.departure_at.localeCompare(b.departure_at))} /></Panel>}
        {bank && <ExpiryWatch facilities={[bank]} alerts={data.expiry_alerts} />}
        {bank && <Panel title="Incoming transfer proposals" description={bank.name}><TransferTable rows={data.redistribution_recs.filter(item => item.to_bank_id === bank.id)} /></Panel>}
      </>}</ResourceState>
    </>;
  }

  return <>
    {(page !== 'dashboard' || !data) && <PageHeading title={title} description={description} />}
    <ResourceState resource={dashboard}>
      {data && <>
        {page === 'dashboard' && <Overview data={data} dashboard={dashboard} />}
        {page === 'inventory' && <Panel title="Regional stock" description={`${count(data.summary.total_inventory_units)} usable units`}
          actions={<Tag><Building2 size={14} aria-hidden="true" />{count(data.blood_banks.length)} facilities</Tag>}>
          <StockTable rows={data.inventory_by_group} />
        </Panel>}
        {page === 'redist' && <Redistribution data={data} />}
        {page === 'alerts' && <Alerts data={data} feed={feed} />}
        {page === 'banks' && <Panel title="Facility directory" description={`${count(data.blood_banks.length)} registered blood banks`}><FacilitiesTable rows={data.blood_banks} /></Panel>}
        {page === 'forecasts' && <Suspense fallback={<Loading>Opening forecasts?</Loading>}><Forecast data={data} /></Suspense>}
      </>}
    </ResourceState>
  </>;
}
