import ExpiryWatch from './ExpiryWatch';
import { ArrowDownRight, ArrowLeftRight, ArrowRight, Hourglass, Package, RefreshCw } from 'lucide-react';
import { count, updateLabel } from '../../shared/format';
import { BloodGroup, DataTable, Empty, PageHeading, Panel } from '../../shared/ui';
import { rankShortages, ShortageTable } from './SupplyTables';

function Metrics({ summary, transferUnits }) {
  const entries = [
    { label: 'Projected shortages', value: summary.total_potential_shortages, detail: 'Facility and product pairs', icon: ArrowDownRight, tone: 'danger' },
    { label: 'Proposed transfers', value: summary.total_redistribution_recs, detail: `${count(transferUnits)} units proposed`, icon: ArrowLeftRight, tone: 'brand' },
    { label: 'Expiring in 7 days', value: summary.total_expiring_soon, detail: 'Units in current stock', icon: Hourglass, tone: 'warning' },
    { label: 'Usable inventory', value: summary.total_inventory_units, detail: `Across ${summary.total_blood_banks} blood banks`, icon: Package, tone: 'success' },
  ];
  return <dl className="metrics">
    {entries.map(({ label, value, detail, icon: Icon, tone }) => <div className="metric" key={label}>
      <dt><span className={`metric-icon metric-icon-${tone}`}><Icon size={17} aria-hidden="true" /></span>{label}</dt>
      <dd>{count(value)}</dd><dd className="metric-detail">{detail}</dd>
    </div>)}
  </dl>;
}

function RoutePreview({ rows }) {
  if (!rows.length) return <Empty title="No eligible transfers" />;
  return <ul className="route-list">
    {rows.slice(0, 3).map((row) => <li key={JSON.stringify([row.courier_code, row.departure_at, row.blood_group, row.component])}>
      <div className="route-stops">
        <span><span className="sr-only">From </span>{row.from_bank_name}</span>
        <strong><span className="sr-only">To </span>{row.to_bank_name}</strong>
      </div>
      <div className="route-quantity"><BloodGroup>{row.blood_group}</BloodGroup><span>{count(row.recommended_quantity)} units</span></div>
    </li>)}
  </ul>;
}

function StockSnapshot({ rows }) {
  const max = Math.max(1, ...rows.map((group) => group.total_quantity));
  return <div className="stock-strip">
    {rows.map((group) => <div key={group.blood_group}>
      <BloodGroup>{group.blood_group}</BloodGroup>
      <span className="stock-bar" aria-hidden="true"><i style={{ width: (group.total_quantity / max) * 100 + '%' }} /></span>
      <strong>{count(group.total_quantity)}<small> units</small></strong>
    </div>)}
  </div>;
}

export default function Overview({ data, dashboard }) {
  const transfers = data.redistribution_recs;
  const units = transfers.reduce((sum, transfer) => sum + transfer.recommended_quantity, 0);
  const shortages = rankShortages(data.shortage_alerts);
  const shortfall = shortages.reduce((sum, row) => sum + row.shortage_amount, 0);
  const facilities = data.blood_banks.map(bank => {
    const short = shortages.filter(row => row.blood_bank_id === bank.id)
      .reduce((sum, row) => sum + row.shortage_amount, 0);
    const proposed = transfers.filter(row => row.to_bank_id === bank.id)
      .reduce((sum, row) => sum + row.recommended_quantity, 0);
    return { ...bank, uncovered: Math.max(0, short - proposed) };
  }).sort((a, b) => b.uncovered - a.uncovered);
  const departures = new Map();
  transfers.forEach(row => {
    const key = JSON.stringify([row.courier_code, row.departure_at]);
    const run = departures.get(key) || { ...row, units: 0, key };
    run.units += row.recommended_quantity;
    departures.set(key, run);
  });
  const backlog = data.hospitals.map(hospital => {
    const pending = data.blood_requests.filter(row => row.hospital_id === hospital.id && row.status === 'pending');
    return { ...hospital, requests: pending.length, urgent: pending.filter(row => row.priority === 'urgent').length,
      units: pending.reduce((total,row) => total + row.quantity, 0) };
  }).filter(row => row.requests).sort((a,b) => b.urgent - a.urgent || b.units - a.units);
  const largest = facilities[0]?.uncovered || 1;
  return <>
    <PageHeading title="Operations overview" description="Review projected shortages and see where surplus can help."
      actions={<><span className="as-of">Updated <time dateTime={data.summary.generated_at}>{updateLabel(data.summary.generated_at)}</time></span>
        <button className="button" disabled={dashboard.loading} onClick={dashboard.reload}>
          <RefreshCw size={16} aria-hidden="true" className={dashboard.loading ? 'spin' : undefined} />
          {dashboard.loading ? 'Refreshing…' : 'Refresh'}
        </button></>} />
    <section className="coverage-brief" aria-label="Projected shortage coverage">
      <div className="coverage-intro"><h2>Shortage coverage</h2>
        {shortages.length ? <>
          <p><strong>{count(Math.max(0, shortfall - units))}</strong> units still uncovered</p>
          <span>After proposed transfers across the next {data.summary.forecast_horizon_days} days</span>
        </> : <p>{data.forecasts.length ? 'No projected shortages' : 'Awaiting demand forecasts'}</p>}
      <div className="coverage-allocation">
        <div><b>{count(units)} units proposed</b><span>{count(shortfall)} units short</span></div>
        <progress value={units} max={Math.max(1,shortfall)} aria-label="Shortage units covered by proposed transfers"/>
        <a className="inline-link" href="#redist">Review transfer plan <ArrowRight size={16}/></a>
      </div>
      </div>
      {data.forecasts.length > 0 && facilities.length > 0 && <div className="facility-outlook">
        <h3>Uncovered units by facility</h3>
        <ul>{facilities.map(bank => <li key={bank.id}>
          <span>{bank.name}</span><b>{count(bank.uncovered)}</b>
          <i aria-hidden="true"><em style={{width: (100 * bank.uncovered / largest) + '%'}} /></i>
        </li>)}</ul>
      </div>}
    </section>
    <Metrics summary={data.summary} transferUnits={units} />
    <div className="shortage-overview">
      <Panel title="Urgent shortages" description={`Projected over the next ${data.summary.forecast_horizon_days} days`}
        actions={<a className="inline-link" href="#alerts">View alerts <ArrowRight size={15} aria-hidden="true" /></a>}>
        <ShortageTable compact rows={shortages.slice(0, 5)} transfers={transfers} />
      </Panel>
      <Panel className="transfer-preview" title="Transfer queue" description="Proposals for facility review">
        <RoutePreview rows={transfers} />
        <a className="inline-link route-link" href="#redist">Review redistribution <ArrowRight size={16} aria-hidden="true" /></a>
      </Panel>
    </div>
    <Panel title="Courier capacity" description="Proposed load and remaining space on runs included in the transfer plan.">
      {departures.size ? <DataTable label="Courier capacity" rows={[...departures.values()].sort((a,b) => a.departure_at.localeCompare(b.departure_at))} rowKey={row => row.key}
        columns={[{name:'Courier',render:row => row.courier_code},{name:'Departure',render:row => updateLabel(row.departure_at)},
          {name:'Proposed units',numeric:true,render:row => count(row.units)},{name:'Spare units',numeric:true,render:row => count(row.run_capacity-row.units)}]} /> : <Empty title="No proposed courier loads" />}
    </Panel>
    <Panel title="Hospital backlog" description="Open requests ranked by urgent request count, then units outstanding.">
      {backlog.length ? <DataTable label="Hospital backlog" rows={backlog} rowKey={row => row.id} columns={[
        {name:'Hospital',render:row => row.name},{name:'Pending requests',numeric:true,render:row => row.requests},
        {name:'Urgent requests',numeric:true,render:row => row.urgent},{name:'Units outstanding',numeric:true,render:row => row.units}]} /> : <Empty title="No pending hospital requests" />}
    </Panel>
    <ExpiryWatch alerts={data.expiry_alerts} facilities={data.blood_banks} />
    <Panel title="Inventory by blood group" description="Usable units across the network"
      actions={<a className="inline-link" href="#inventory">View inventory <ArrowRight size={15} aria-hidden="true" /></a>}>
      <StockSnapshot rows={data.inventory_by_group} />
    </Panel>
  </>;
}
