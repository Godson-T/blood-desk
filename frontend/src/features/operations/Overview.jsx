import { useState } from 'react';
import ExpiryWatch from './ExpiryWatch';
import { FacilityChart, SupplyChart } from './NetworkCharts';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { count, unitLabel, updateLabel } from '../../shared/format';
import { BloodGroup, DataTable, Empty, PageHeading, Panel } from '../../shared/ui';
import { rankShortages, ShortageTable } from './SupplyTables';

function Metrics({ summary }) {
  const entries = [
    ['inventory', summary.total_inventory_units, summary.snapshot_at ? 'reported units' : 'usable units'],
    ['inventory', summary.total_expiring_soon, 'expiring in 7 days'],
    ['alerts', summary.total_potential_shortages, 'shortage alerts'],
    ['redist', summary.total_redistribution_recs, 'transfer proposals'],
  ];
  return <nav className="metrics" aria-label="Network totals">
    {entries.map(([page, quantity, label]) => <a key={label} href={'#' + page}>
      <strong>{quantity == null ? '—' : count(quantity)}</strong> {label}
    </a>)}
  </nav>;
}

export function groupDepartures(transfers) {
  const departures = new Map();
  for (const row of transfers) {
    const key = JSON.stringify([row.courier_code, row.departure_at]);
    if (!departures.has(key)) departures.set(key, { ...row, key, units: 0, products: [] });
    const run = departures.get(key);
    run.units += row.recommended_quantity;
    run.products.push(row);
  }
  return [...departures.values()].sort((a, b) =>
    a.departure_at.localeCompare(b.departure_at) || a.courier_code.localeCompare(b.courier_code));
}

function RoutePreview({ runs }) {
  if (!runs.length) return <Empty title="No eligible transfers" />;
  return <ul className="route-list">
    {runs.slice(0, 3).map(run => <li key={run.key}>
      <div className="route-time">
        <strong>{run.courier_code}</strong>
        <time dateTime={run.departure_at}>{updateLabel(run.departure_at)}</time>
        <b>{unitLabel(run.units)}</b>
      </div>
      <div className="route-stops">
        <span><span className="sr-only">From </span>{run.from_bank_name}</span>
        <strong><span className="sr-only">To </span>{run.to_bank_name}</strong>
      </div>
      <details>
        <summary>{run.products.length === 1 ? run.products[0].blood_group + ' · ' + run.products[0].component
          : run.products.length + ' products'} · {run.run_capacity === run.units ? 'Full run' : unitLabel(run.run_capacity - run.units) + ' free'}</summary>
        <p>Arrives {updateLabel(run.arrival_at)}</p>
        {run.products.map(row => <p key={row.component + row.blood_group}>
          {row.blood_group} {row.component} · {unitLabel(row.recommended_quantity)}
        </p>)}
      </details>
    </li>)}
  </ul>;
}

function StockSnapshot({ rows }) {
  const max = Math.max(1, ...rows.map((group) => group.total_quantity));
  return <div className="stock-strip">
    {rows.map((group) => <div key={group.blood_group}>
      <BloodGroup>{group.blood_group}</BloodGroup>
      <span className="stock-bar" aria-hidden="true"><i style={{ width: (group.total_quantity / max) * 100 + '%' }} /></span>
      <strong>{count(group.total_quantity)}<small>{group.total_quantity === 1 ? ' unit' : ' units'}</small></strong>
    </div>)}
  </div>;
}

export default function Overview({ data, dashboard }) {
  const [focusId, setFocusId] = useState(null);
  const transfers = data.redistribution_recs;
  const units = transfers.reduce((sum, transfer) => sum + transfer.recommended_quantity, 0);
  const shortages = rankShortages(data.shortage_alerts);
  const shortfall = shortages.reduce((sum, row) => sum + row.shortage_amount, 0);
  const facilities = data.blood_banks.map(bank => {
    const short = shortages.filter(row => row.blood_bank_id === bank.id)
      .reduce((sum, row) => sum + row.shortage_amount, 0);
    const proposed = transfers.filter(row => row.to_bank_id === bank.id)
      .reduce((sum, row) => sum + row.recommended_quantity, 0);
    const hasForecast = data.forecasts.some(row => row.frequency !== 'month' && row.blood_bank_id === bank.id);
    return { ...bank, short, proposed, hasForecast, uncovered: Math.max(0, short - proposed) };
  }).sort((a, b) => b.uncovered - a.uncovered);
  const departures = groupDepartures(transfers);
  const backlog = data.hospitals.map(hospital => {
    const pending = data.blood_requests.filter(row => row.hospital_id === hospital.id && row.status === 'pending');
    return { ...hospital, requests: pending.length, urgent: pending.filter(row => row.priority === 'urgent').length,
      units: pending.reduce((total,row) => total + row.quantity - (row.fulfilled_quantity || 0), 0) };
  }).filter(row => row.requests).sort((a,b) => b.urgent - a.urgent || b.units - a.units);
  const focus = facilities.find(bank => bank.id === focusId && bank.hasForecast);
  const visibleShortages = focus ? shortages.filter(row => row.blood_bank_id === focus.id) : shortages;
  const visibleRuns = focus ? departures.filter(run => run.to_bank_id === focus.id) : departures;
  const proposals = visibleRuns.reduce((sum, run) => sum + run.products.length, 0);
  return <>
    <PageHeading title="Operations overview" description={data.summary.source === 'records' ? 'Historical review · Daily shortfalls and expiry risk cannot be calculated' : `Network forecast for the next ${data.summary.forecast_horizon_days} days`}
      actions={<><span className="as-of">Updated <time dateTime={data.summary.generated_at}>{updateLabel(data.summary.generated_at)}</time></span>
        <button className="button" disabled={dashboard.loading} onClick={dashboard.reload}>
          <RefreshCw size={16} aria-hidden="true" className={dashboard.loading ? 'spin' : undefined} />
          {dashboard.loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </>} />
    <div className="network-summary">
      <FacilityChart facilities={facilities} shortfall={shortfall} units={units}
        focus={focus} onSelect={setFocusId} visibleRuns={visibleRuns}/>
      <Metrics summary={data.summary}/>
    </div>
    {focus && <div className="scope-note" role="status">Showing shortages and transfers to {focus.name}
      <button className="button button-small" onClick={() => setFocusId(null)}>All facilities</button></div>}
    <div className="shortage-overview">
      <Panel title="Urgent shortages" description={`Showing ${Math.min(5, visibleShortages.length)} of ${visibleShortages.length} before transfers · Highest priority first`}
        actions={<a className="inline-link" href="#alerts">All alerts <ArrowRight size={15} aria-hidden="true" /></a>}>
        <ShortageTable compact rows={visibleShortages.slice(0, 5)} transfers={transfers} />
      </Panel>
      <Panel className="transfer-preview" title="Transfer queue" description={`${Math.min(3,visibleRuns.length)} of ${visibleRuns.length} departures · ${proposals} proposals`}>
        <RoutePreview runs={visibleRuns} />
        <a className="inline-link route-link" href="#redist">Review redistribution <ArrowRight size={16} aria-hidden="true" /></a>
      </Panel>
    </div>
    <SupplyChart data={data}/>
    <Panel title="Courier capacity" description="Proposed load and remaining space on runs included in the transfer plan.">
      {departures.length ? <DataTable label="Courier capacity" rows={departures} rowKey={row => row.key}
        columns={[{name:'Courier',render:row => row.courier_code},{name:'Departure',render:row => updateLabel(row.departure_at)},
          {name:'Proposed units',numeric:true,render:row => count(row.units)},{name:'Spare units',numeric:true,render:row => count(row.run_capacity-row.units)}]} /> : <Empty title="No proposed courier loads" />}
    </Panel>
    <Panel title="Hospital backlog" description="Open requests ranked by urgent request count, then units outstanding.">
      {backlog.length ? <DataTable label="Hospital backlog" rows={backlog} rowKey={row => row.id} columns={[
        {name:'Hospital',render:row => row.name},{name:'Pending requests',numeric:true,render:row => row.requests},
        {name:'Urgent requests',numeric:true,render:row => row.urgent},{name:'Units outstanding',numeric:true,render:row => row.units}]} /> : <Empty title="No pending hospital requests" />}
    </Panel>
    <ExpiryWatch alerts={data.expiry_alerts} facilities={data.blood_banks} />
    <Panel title="Inventory by blood group" description={data.summary.snapshot_at ? 'NMMC red cell concentrates · 30 June 2025' : 'Red cell concentrates available across the network'}
      actions={<a className="inline-link" href="#inventory">View inventory <ArrowRight size={15} aria-hidden="true" /></a>}>
      <StockSnapshot rows={data.inventory_by_group.filter(row => row.component === 'Red Cell Concentrates')} />
    </Panel>
  </>;
}
