import { useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import { BLOOD_GROUPS, count, unitLabel, updateLabel } from '../../shared/format';
import { Empty, Panel } from '../../shared/ui';

export function compareGroups(inventory, forecasts) {
  const totals = new Map();
  for (const row of forecasts) {
    totals.set(row.blood_group, (totals.get(row.blood_group) || 0) + row.predicted_demand);
  }
  return BLOOD_GROUPS.map(group => ({
    group,
    stock: inventory.find(row => row.blood_group === group)?.total_quantity ?? 0,
    demand: totals.has(group) ? Math.round(totals.get(group) * 100) / 100 : null,
  }));
}

export function SupplyChart({ data }) {
  const [chosen, setChosen] = useState('');
  const [product, setProduct] = useState('Red Cell Concentrates');
  const products = [...new Set(data.inventory_by_group.map(row => row.component))];
  const selected = row => row.component === product && row.frequency !== 'month';
  const rows = compareGroups(data.inventory_by_group.filter(selected), data.forecasts.filter(selected));
  const largest = Math.max(1, ...rows.flatMap(row => [row.stock, row.demand]));
  const base = 10 ** Math.floor(Math.log10(largest / 4));
  const step = base * [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(v => v * base * 4 >= largest);
  const top = step * 4;
  const active = rows.find(row => row.group === chosen);
  const demand = row => row.demand === null ? 'No forecast' : count(row.demand) + ' forecast';
  return <Panel className="supply-chart" title="Stock vs. demand"
    actions={<a href="#forecasts" className="inline-link">Forecasts <ArrowUpRight size={16} aria-hidden="true"/></a>}>
    <label className="field field-compact product-picker"><span>Component</span>
      <select value={product} onChange={e => setProduct(e.target.value)}>
        {products.map(p => <option key={p}>{p}</option>)}
      </select>
    </label>
    <div className="plot-legend">
      <span>{data.summary.snapshot_at ? 'Reported stock' : 'Usable stock'}{active && ' · ' + count(active.stock)}</span>
      <span>{active ? demand(active) : data.summary.snapshot_at ? 'No matching group forecast' : data.summary.forecast_horizon_days + '-day forecast'}</span>
    </div>
    <div className="group-plot" onMouseLeave={() => setChosen('')}>
      {[4,3,2,1,0].map(i => <span className="plot-grid" key={i} aria-hidden="true" style={{bottom:i*25+'%'}}>{count(i * step)}</span>)}
      {rows.map(row => <button type="button" key={row.group}
        aria-label={row.group + ', ' + unitLabel(row.stock) + ' usable, ' + demand(row)}
        aria-pressed={chosen === row.group}
        onMouseEnter={() => setChosen(row.group)} onFocus={() => setChosen(row.group)}
        onBlur={() => setChosen('')} onClick={() => setChosen(row.group)} onKeyDown={e => { if (e.key === 'Escape') setChosen(''); }}>
        <i style={{height: row.stock * 100/top+'%'}}/>
        {row.demand === null ? <small>—</small> : <i style={{height: row.demand * 100/top+'%'}}/>}
        <b>{row.group}</b>
      </button>)}
    </div>
  </Panel>;
}

export function FacilityChart({ facilities, shortfall, units, focus, onSelect, visibleRuns }) {
  const largest = Math.max(1, ...facilities.map(bank => bank.short));
  const share = shortfall ? units * 100 / shortfall : 0;
  const hasForecast = facilities.some(bank => bank.hasForecast);
  return <>
    <section className="coverage-brief" aria-label="Shortage coverage">
      <h2>Remaining shortfall</h2>
      <div className="coverage-number"><strong>{hasForecast ? count(shortfall - units) : '—'}</strong> <span>units</span></div>
      {shortfall > 0 ? <>
        <div className="coverage-track" aria-hidden="true"><span style={{width: share + '%'}}/></div>
        <p><b>{unitLabel(units)} proposed</b> out of {unitLabel(shortfall)} short.
          The plan covers {count(Math.round(share * 10) / 10)}% of the gap.</p>
      </> : <p>{hasForecast ? 'No projected shortages' : 'Awaiting demand forecasts'}</p>}
      <a href="#redist" className="inline-link">Review transfer plan <ArrowRight size={16} aria-hidden="true"/></a>
    </section>
    <Panel className="facility-outlook" title="Uncovered units by facility">
      <div className="plot-legend"><span>Uncovered</span><span>Proposed inbound</span></div>
      <ul>{facilities.map(bank => {
        const open = focus?.id === bank.id;
        return <li key={bank.id}>
          <button type="button" aria-expanded={open} aria-controls={'facility-detail-' + bank.id} disabled={!bank.hasForecast}
            onClick={() => onSelect(open ? null : bank.id)}>
            <span>{bank.name}</span>
            <span className="bank-bar" aria-hidden="true">
              <i style={{width: (100 * bank.uncovered / largest) + '%'}}/>
              {bank.proposed > 0 && <i style={{width: (100 * bank.proposed / largest) + '%'}}/>}
            </span>
            <b>{bank.hasForecast ? <>{count(bank.uncovered)}<span className="sr-only"> units uncovered</span></> : 'No forecast'}</b>
            <ChevronDown size={16} aria-hidden="true"/>
          </button>
          <div hidden={!open} id={'facility-detail-' + bank.id} className="facility-detail">
            {open && <dl>
              <div><dt>Projected shortage</dt><dd>{unitLabel(bank.short)}</dd></div>
              <div><dt>Proposed inbound</dt><dd>{unitLabel(bank.proposed)}</dd></div>
              <div><dt>Next arrival</dt><dd>{visibleRuns.length
                ? updateLabel(visibleRuns.reduce((first, run) => run.arrival_at < first ? run.arrival_at : first, visibleRuns[0].arrival_at))
                : 'None proposed'}</dd></div>
            </dl>}
          </div>
        </li>;
      })}</ul>
      {!facilities.length && <Empty title="No facilities available" />}
    </Panel>
  </>;
}
