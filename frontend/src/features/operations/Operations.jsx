import ExpiryWatch from './ExpiryWatch';
import WorkspaceBrief from '../../shared/WorkspaceBrief';
import { lazy, Suspense, useState } from 'react';
import { Building2, Clock3, AlertCircle, Truck } from 'lucide-react';
import Overview from './Overview';
import RecordsOverview from './RecordsOverview';
import { ExpiryTable, rankShortages, ShortageTable, TransferTable } from './SupplyTables';
import { FacilitiesTable, StockTable } from '../../shared/supply';
import { Feed, useAlertFeed } from './Feed';
import { BankRequests } from '../requests/BankRequests';
import DonationRegistry from '../donors/DonationRegistry';
import { Empty, Loading, PageHeading, Panel, ResourceState, Tag } from '../../shared/ui';
import { count } from '../../shared/format';

const Transfers = lazy(() => import('./Transfers'));
const Forecast = lazy(() => import('./Forecast'));

const headings = {
  dashboard: ['Operations overview', 'Review projected shortages and see where surplus can help.'],
  inventory: ['Inventory', 'Review usable stock and upcoming expiries across the network.'],
  redist: ['Redistribution', 'Review suggested routes before coordinating a transfer with facilities.'],
  alerts: ['Alerts', 'Monitor forecast shortages, expiring batches, and live events.'],
  banks: ['Blood banks', 'Facility contacts and reported storage capacities.'],
  forecasts: ['Demand forecasts', 'Explore projected demand by facility and blood group.'],
};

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
        <summary>{first.blood_bank_name} · {first.blood_group} {first.component} · Review batches ({batches.length})</summary>
        <ExpiryTable rows={batches.map((batch, index) => ({ ...batch, batch: index }))} />
      </details>;
    }) : <Empty title="No upcoming expiries listed" />}</Panel>}
    {view === 'live' && <Feed feed={feed} />}
  </>;
}

export default function Operations({ page, user, dashboard }) {
  const feed = useAlertFeed(dashboard.reload);
  if (page === 'donors') return <DonationRegistry readOnly={user.read_only} />;
  if (page === 'requests') return <BankRequests banks={dashboard.data?.blood_banks} hospitals={dashboard.data?.hospitals}
    user={user} readOnly={user.read_only} onRefresh={dashboard.reload} />;
  const [title, description] = headings[page];
  const data = dashboard.data;
  const records = data?.summary?.source === 'records';
  const excluded = data?.forecast_quality.filter(row => row.status !== 'ready').length;
  const qualityNote = excluded > 0 && <div className="notice" role="status">
    {excluded} series excluded. Shortage totals may be incomplete. <a href="#forecasts">Check reports</a>
  </div>;
  if (page === 'dashboard' && records) {
    return <ResourceState resource={dashboard}>
      <RecordsOverview data={data} user={user} dashboard={dashboard} />
    </ResourceState>;
  }
  if (page === 'dashboard' && user.role === 'bloodbank') {
    const bank = data?.blood_banks.find(item => item.id === user.blood_bank_id);
    const outgoing = bank ? data.redistribution_recs.filter(row => row.from_bank_id === bank.id)
      .sort((a,b) => a.departure_at.localeCompare(b.departure_at)) : [];
    const pending = data?.blood_requests.filter(item => item.status === 'pending') || [];
    return <>
      <PageHeading title="Blood bank overview" description={bank?.name || 'Hospital fulfillment and facility transfers'} />
      <ResourceState resource={dashboard}>{data && <>
        {qualityNote}
        <WorkspaceBrief title="Fulfillment desk" metrics={[
          ['Requests pending', pending.length, Clock3],
          ['Urgent and pending', pending.filter(item => item.priority === 'urgent').length, AlertCircle],
          ['Outgoing units proposed', bank ? outgoing.reduce((sum,item) => sum + item.recommended_quantity, 0) : 'Unknown', Truck],
        ]} action="Review hospital requests" href="#requests" />
        {bank && <Panel title="Outgoing courier manifest" description="Proposed shipments in departure order">
          <TransferTable rows={outgoing.slice(0, 4)} />
          {outgoing.length > 4 && <details className="expiry-group">
            <summary>Show {outgoing.length - 4} later {outgoing.length === 5 ? 'proposal' : 'proposals'}</summary>
            <TransferTable rows={outgoing.slice(4)} />
          </details>}
        </Panel>}
        {bank && <Panel title="Local shortages" description={bank.name}>
          <ShortageTable transfers={data.redistribution_recs} rows={rankShortages(data.shortage_alerts.filter(row => row.blood_bank_id === bank.id))} />
        </Panel>}
        {bank && <ExpiryWatch facilities={[bank]} alerts={data.expiry_alerts} />}
        {bank && <Panel title="Incoming transfer proposals" description={bank.name}><TransferTable rows={data.redistribution_recs.filter(item => item.to_bank_id === bank.id)} /></Panel>}
      </>}</ResourceState>
    </>;
  }

  return <>
    {(page !== 'dashboard' || !data) && <PageHeading title={title} description={records ? ({
      inventory: 'Reported availability at NMMC General Hospital, Vashi, on 30 June 2025. Dashes mean unreported.',
      redist: 'Historical redistribution review. No current routes or bookings are available.',
      forecasts: 'SMIMER Hospital, Surat · Monthly issues across all blood groups · 2024 replay',
      alerts: 'The published reports cannot establish live shortages or expiry risk.',
    }[page] || description) : description} />}
    <ResourceState resource={dashboard}>
      {data && <>
        {page !== 'forecasts' && qualityNote}
        {page === 'dashboard' && <Overview data={data} dashboard={dashboard} />}
        {page === 'inventory' && <Panel title={user.role === 'admin' ? 'Regional stock' : 'Local stock'} description={records ? (data.inventory_by_group.length ? `${count(data.summary.total_inventory_units)} units reported at noon IST` : 'No stock bulletin for this facility') : `${count(data.summary.total_inventory_units)} usable units`}
          actions={<Tag><Building2 size={14} aria-hidden="true" />{records ? (data.inventory_by_group.length ? '1 reporting facility' : 'No report') : <>{count(data.summary.total_blood_banks)} {user.role === 'admin' ? 'facilities' : 'facility'}</>}</Tag>}>
          <StockTable rows={data.inventory_by_group} />
        </Panel>}
        {page === 'redist' && <Suspense fallback={<Loading>Loading transfers…</Loading>}><Transfers data={data} user={user} onRefresh={dashboard.reload}/></Suspense>}
        {page === 'alerts' && <Alerts data={data} feed={feed} />}
        {page === 'banks' && <Panel title="Facility directory" description={`${count(data.blood_banks.length)} registered blood banks`}><FacilitiesTable rows={data.blood_banks} /></Panel>}
        {page === 'forecasts' && <Suspense fallback={<Loading>Opening forecasts…</Loading>}><Forecast data={data} user={user} /></Suspense>}
      </>}
    </ResourceState>
  </>;
}
