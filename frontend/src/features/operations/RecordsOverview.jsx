import { useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { count, dateLabel, updateLabel } from '../../shared/format';
import { BloodGroup, DataTable, PageHeading, Panel } from '../../shared/ui';

const monthLabel = new Intl.DateTimeFormat('en', { month: 'short' });
const month = row => monthLabel.format(new Date(row.forecast_date.slice(0, 7) + '-01T00:00:00'));
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);

function MonthlyIssues({ forecasts }) {
  const [choice, setChoice] = useState('');
  const [selected, setSelected] = useState('');
  const products = [...new Set(forecasts.map(row => row.component))];
  const product = products.includes(choice) ? choice : products[0];
  const rows = forecasts.filter(row => row.component === product)
    .sort((a, b) => a.forecast_date.localeCompare(b.forecast_date));
  const active = rows.find(row => row.forecast_date === selected);
  const visible = active ? [active] : rows;
  const largest = Math.max(1, ...rows.flatMap(row => [row.predicted_demand, row.observed_units]));
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(largest / 4)));
  const step = Math.ceil(largest / (4 * magnitude)) * magnitude;
  return <Panel className="monthly-issues" title="SMIMER monthly issues"
    actions={<label className="field"><select aria-label="Forecast component" value={product} onChange={event => setChoice(event.target.value)}>
      {products.map(item => <option key={item}>{item}</option>)}
    </select></label>}>
    <div className="plot-legend" aria-live="polite">
      <strong>{active && month(active) + ' '}{rows[0].forecast_date.slice(0, 4)}</strong>
      <span>Issued {count(sum(visible, 'observed_units'))}</span>
      <span>Forecast {count(sum(visible, 'predicted_demand'))}</span>
    </div>
    <div className="group-plot">
      {[0, 1, 2, 3, 4].map(i => <span key={i} className="plot-grid" aria-hidden="true"
        style={{ bottom: i * 25 + '%' }}>{count(i * step)}</span>)}
      {rows.map(row => <button type="button" key={row.forecast_date}
        aria-label={month(row) + ', ' + count(row.observed_units) + ' issued, ' + count(row.predicted_demand) + ' forecast'}
        aria-pressed={active === row} onClick={() => setSelected(active === row ? '' : row.forecast_date)}
        onKeyDown={event => { if (event.key === 'Escape') setSelected(''); }}>
        <i style={{ height: row.observed_units * 25 / step + '%' }} />
        <i style={{ height: row.predicted_demand * 25 / step + '%' }} />
        <b>{month(row)[0]}<span>{month(row).slice(1)}</span></b>
      </button>)}
    </div>
    <div className="monthly-footer">Select a month to compare units.
      <a className="inline-link" href="#forecasts">Forecasts <ArrowRight size={15} /></a>
    </div>
  </Panel>;
}

function InventoryMatrix({ stock, products, date }) {
  const groups = [...new Set(stock.map(row => row.blood_group))];
  const labels = { 'Red Cell Concentrates': 'Red cells', 'Fresh Frozen Plasma': 'Plasma', 'Platelet Concentrates': 'Platelets' };
  return <Panel title="Inventory by blood group" description={'NMMC General Hospital · ' + date}>
    <DataTable label="Reported inventory" rows={groups} rowKey={group => group} columns={[
      { name: 'Group', render: group => <BloodGroup>{group}</BloodGroup> },
      ...products.map(product => ({
        name: labels[product] || product, numeric: true, render: group => {
          const row = stock.find(item => item.component === product && item.blood_group === group);
          return row ? count(row.total_quantity) : '—';
        },
      })),
    ]} />
  </Panel>;
}

export default function RecordsOverview({ data, dashboard, user }) {
  const { summary, inventory_by_group: stock } = data;
  const forecasts = data.forecasts.filter(row => row.frequency === 'month');
  const products = [...new Set(stock.map(row => row.component))];
  const outside = summary.redistribution_review?.external_issues?.months;
  const date = dateLabel(summary.snapshot_at?.slice(0, 10));
  const bank = data.blood_banks.find(item => item.id === user.blood_bank_id);
  return <>
    <PageHeading title={user.role === 'admin' ? 'Operations overview' : 'Blood bank overview'}
      description={bank?.name || 'Historical stock and monthly forecasts come from different hospitals.'}
      actions={<><span className="as-of">Refreshed {updateLabel(summary.generated_at)}</span>
        <button className="button" disabled={dashboard.loading} onClick={dashboard.reload}>
          <RefreshCw size={16} aria-hidden="true" className={dashboard.loading ? 'spin' : undefined} />
          {dashboard.loading ? 'Refreshing…' : 'Refresh'}
        </button></>} />
    <div className={'network-summary records-summary' + (forecasts.length ? '' : ' single-site')}>
      <section className="coverage-brief">
        {stock.length ? <>
          <h2>NMMC General Hospital</h2>
          <div className="coverage-number"><strong>{count(summary.total_inventory_units)}</strong> units</div>
          <p>Reported stock in Vashi<br />{date} at noon IST</p>
          <a href="#inventory" className="inline-link">View inventory <ArrowRight size={16} /></a>
        </> : <>
          <h2>{forecasts.length ? 'SMIMER Hospital' : 'Published hospital records'}</h2>
          <p>{forecasts.length ? 'Each forecast uses the average for the same month in 2022 and 2023.' :
            'This facility has annual reports only. Monthly issues and stock levels are unavailable.'}</p>
          <a href="#evidence" className="inline-link">View hospital data <ArrowRight size={16} /></a>
        </>}
      </section>
      {forecasts.length > 0 && <MonthlyIssues forecasts={forecasts} />}
      {stock.length > 0 && <nav className="metrics" aria-label="NMMC stock by component">
        {products.map(product => <a key={product} href="#inventory">
          <strong>{count(sum(stock.filter(row => row.component === product), 'total_quantity'))}</strong> {product}
        </a>)}
      </nav>}
    </div>
    <div className="shortage-overview records-detail">
      {stock.length > 0 && <InventoryMatrix stock={stock} products={products} date={date} />}
      {!!outside?.length && <Panel title="Issues to other hospitals" description="SMIMER Hospital · 2024">
        <div className="outside-issues">
          <strong>{count(sum(outside, 'observed'))} units issued</strong>
          <p>The forecast was {count(sum(outside, 'predicted'))} units.</p>
          <p>The report does not identify destinations. Transfer planning also needs daily stock, batch expiry dates and courier availability.</p>
          <a href="#redist" className="inline-link">Review redistribution <ArrowRight size={16} /></a>
        </div>
      </Panel>}
    </div>
  </>;
}
