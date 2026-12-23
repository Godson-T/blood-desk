import { Info } from 'lucide-react';
import { useCallback, useState } from 'react';
import DonorBenchmark from './DonorBenchmark';
import DemandChart from './DemandChart';
import { getForecastMonitoring } from '../../shared/api';
import { BLOOD_GROUPS, COMPONENTS, count, dateLabel } from '../../shared/format';
import { DataTable, Empty, Panel, ResourceState, Tag } from '../../shared/ui';
import { useResource } from '../../shared/useResource';

const rounded = units => count(Math.round(units * 100) / 100);
const statusLabel = {
  ready: 'Ready', insufficient: 'Fewer than 14 days', stale: 'Out of date',
  incomplete: 'Incomplete report', invalid: 'Invalid or mixed sources', missing: 'No reports',
};

function project(data, banks, group, component) {
  const monthly = data.summary?.source === 'records';
  const series = new Map();
  for (const bank of banks) {
    for (const type of group ? [group] : monthly ? ['All groups'] : BLOOD_GROUPS) {
      series.set(bank.id + type, { bank: bank.name, blood_bank_id: bank.id, blood_group: type, status: 'missing' });
    }
  }
  for (const row of data.forecast_quality || []) {
    const entry = series.get(row.blood_bank_id + row.blood_group);
    if (entry && row.component === component) Object.assign(entry, row);
  }
  const daily = new Map();
  const models = new Set();
  for (const row of data.forecasts) {
    const entry = series.get(row.blood_bank_id + row.blood_group);
    if (!entry || row.component !== component) continue;
    const date = row.forecast_date;
    const units = (daily.get(date)?.units || 0) + row.predicted_demand;
    // A sum of model limits would not provide an 80% interval for a regional total.
    daily.set(date, series.size === 1
      ? { date, units, observed: row.observed_units, low: row.confidence_low, high: row.confidence_high }
      : { date, units, observed: row.observed_units });
    models.add(row.model_used);
  }
  return {
    rows: [...daily.values()].sort((left, right) => left.date.localeCompare(right.date)),
    methods: [...models].sort().join(' and '),
    quality: [...series.values()],
  };
}

function ReportingStatus({ quality, monthly }) {
  const excluded = quality.filter(row => row.status !== 'ready').length;
  return <details className={'forecast-data reporting-status' + (excluded ? ' partial' : '')}>
    <summary>{quality.length - excluded} of {quality.length} facility and group combinations ready
      {excluded > 0 && ' · ' + excluded + ' excluded from totals'}</summary>
    <DataTable label="Reporting status" rows={quality} rowKey={row => row.blood_bank_id + row.blood_group} columns={[
      { name: 'Facility', render: row => row.bank },
      { name: 'Group', render: row => row.blood_group },
      { name: 'Status', render: row => <Tag tone={row.status === 'ready' ? 'success' : 'warning'}>{statusLabel[row.status]}</Tag> },
      { name: 'Last report', render: row => dateLabel(row.last_report) },
      { name: monthly ? 'Training months' : 'Days reported', numeric: true, render: row => row.months_reported ?? row.days_reported ?? 0 },
      { name: monthly ? 'Missing months' : 'Missing days', numeric: true, render: row => row.months_reported === 24 ? 0 : row.missing_days ?? '—' },
    ]} />
    <p className="panel-footnote">{monthly ? 'Monthly issues are published for SMIMER only, across all blood groups.' : <>The forecast requires at least 14 complete, consecutive daily reports through yesterday.
      Missing days count gaps since the first report in the 90-day window. Confirmed zeros count as reports.</>}</p>
  </details>;
}

function Monitoring({ component, group, bankId }) {
  const fetchMetrics = useCallback(() => getForecastMonitoring({
    component, group: group || undefined, bank_id: bankId || undefined,
  }), [component, group, bankId]);
  const metrics = useResource(fetchMetrics, 'Could not load the accuracy check.');
  const result = metrics.data;
  const monthly = result?.frequency === 'month';
  return <Panel title="Forecast accuracy" description={result?.observations > 0 && 'Replay from ' + dateLabel(result.origin) +
    ' · Compared with reported use from ' + dateLabel(result.start, true) + ' to ' + dateLabel(result.end)}>
    <ResourceState resource={metrics}>
      {result && (result.observations ? <>
        <dl className="forecast-numbers replay-numbers">
          <div><dt>Mean absolute error</dt><dd>{count(result.mae)} <small>units</small></dd></div>
          <div><dt>{monthly ? 'Prior-year MAE' : '14-day baseline MAE'}</dt><dd>{count(result.baseline_mae)} <small>units</small></dd></div>
          <div><dt>Mean bias</dt><dd>{result.bias > 0 && '+'}{count(result.bias)} <small>units</small></dd></div>
          <div><dt>Inside 80% interval</dt><dd>{result.intervals ? count(result.coverage_pct) + '%' : '—'}</dd></div>
        </dl>
        {result.mae > result.baseline_mae && <p className="panel-footnote"><strong>{monthly ? 'The prior-year baseline' : 'The 14-day average'} was more accurate in this window.</strong></p>}
        <p className="panel-footnote">{monthly ? '12 monthly comparisons with 2024 issues. Bias is forecast minus observed units. The baseline uses the same month of 2023.' : <>{count(result.observations)} daily comparisons across {result.series_scored} of {result.series_seen} reported
          facility and group combinations. Lower absolute error is better. Positive bias means overestimation.
          Coverage uses the {count(result.intervals)} predictions with intervals. This replay uses reports available at the time.</>}</p>
      </> : <Empty title="No complete comparison window">{monthly ? 'No published monthly series for this selection.' : 'A replay requires enough earlier reports and all 14 days of subsequent usage.'}</Empty>)}
    </ResourceState>
  </Panel>;
}

function Scenario({ rows, regional, monthly }) {
  const [change, setChange] = useState(10);
  const total = rows.reduce((sum, row) => sum + row.units, 0);
  const delta = total * change / 100;
  return <div className="usage-scenario">
    <label className="field field-compact"><span>{regional ? 'Regional' : 'Facility'} usage scenario</span>
      <select value={change} onChange={event => setChange(Number(event.target.value))}>
        {[-20, -10, 0, 10, 20, 30, 50].map(n => <option key={n} value={n}>{n > 0 && '+'}{n}% usage</option>)}
      </select>
    </label>
    <div aria-live="polite">
      <strong>{rounded(total + delta)} units over {rows.length} {monthly ? 'months' : 'days'}</strong>
      <p>Forecast {rounded(total)} units · Change {delta > 0 && '+'}{rounded(delta)} units</p>
      <p>This scenario scales the selected forecast only. Stock and proposed transfers stay unchanged.</p>
    </div>
  </div>;
}

export default function Forecast({ data, user }) {
  const monthly = data.summary?.source === 'records';
  const scoped = user?.role === 'bloodbank';
  const [selection, setSelection] = useState('');
  const bankId = scoped ? String(user.blood_bank_id) : selection;
  const [group, setGroup] = useState('');
  const [component, setComponent] = useState(() => COMPONENTS.find(product =>
    data.forecasts.some(row => row.component === product)) || COMPONENTS[0]);
  const banks = data.blood_banks.filter(bank => !bankId || String(bank.id) === bankId);
  const forecast = project(data, banks, group, component);
  const hasRange = forecast.rows[0]?.low != null;
  return <><Panel title={monthly ? 'Projected units per month' : 'Projected units per day'} description={forecast.methods || 'Based on recorded usage'}
    actions={<div className="filter-row">
      <label className="field field-compact"><span>Component</span><select value={component} onChange={event => setComponent(event.target.value)}>
        {COMPONENTS.map(item => <option key={item}>{item}</option>)}
      </select></label>
      <label className="field field-compact"><span>Facility</span><select value={bankId} disabled={scoped} onChange={event => setSelection(event.target.value)}>
        {!scoped && <option value="">All facilities</option>}
        {(scoped ? banks : data.blood_banks).map(bank => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
      </select></label>
      <label className="field field-compact"><span>Blood group</span><select value={group} onChange={event => setGroup(event.target.value)}>
        <option value="">All groups</option>{BLOOD_GROUPS.map(item => <option key={item}>{item}</option>)}
      </select></label>
    </div>}>
    <ReportingStatus quality={forecast.quality} monthly={monthly} />
    {forecast.rows.length ? <>
      <DemandChart rows={forecast.rows} monthly={monthly} />
      <aside className="model-note">
        <Info size={18} aria-hidden="true"/>
        <div><strong>How to read this forecast</strong>
          {monthly ? <p>Each point represents a full month across all groups. We averaged the same month in 2022 and 2023, then compared the estimate with <a href={data.summary.sources.issues}>SMIMER’s 2024 issues</a>. These are historical estimates, not current demand.</p> : <><p>Each point estimates recorded usage from up to 90 days of reports. Unfilled requests may be missing.
            With at least 30 days of reports and fewer than 14 days of use, the forecast uses the full observed daily rate.
            A 14-day average covers short or constant histories and cases where ARIMA cannot fit a series.</p>
          <p>{hasRange ? 'The trend’s shaded band shows the model’s 80% prediction interval. Actual use may fall outside it.'
            : forecast.quality.length === 1 ? 'Averages have no estimated prediction interval.'
              : 'Select one facility and blood group to see an 80% prediction interval when available. Combined totals have no validated interval.'}</p></>}
        </div>
      </aside>
      <Scenario rows={forecast.rows} regional={!monthly && !bankId} monthly={monthly} />
      <details className="forecast-data"><summary>{monthly ? 'View monthly forecasts and reported issues' : 'View daily forecast values'}</summary>
        <DataTable label={monthly ? 'Monthly forecast values' : 'Daily forecast values'} rows={forecast.rows} rowKey={row => row.date} columns={[
          { name: monthly ? 'Month' : 'Date', render: row => monthly ? row.date.slice(0, 7) : dateLabel(row.date) },
          ...(monthly ? [{ name: 'Reported issues', numeric: true, render: row => count(row.observed) }] : []),
          { name: 'Projected units', numeric: true, render: row => rounded(row.units) },
          ...(hasRange ? [{ name: '80% interval', numeric: true, render: row => rounded(row.low) + ' – ' + rounded(row.high) }] : []),
        ]} />
      </details>
    </> : <Empty title="No forecast for this selection">{monthly ? 'Choose SMIMER or all facilities, all groups and a reported component.' : 'Check reporting status or select another facility, component or blood group.'}</Empty>}
  </Panel>
  <Monitoring key={[component, bankId, group, data.summary?.generated_at].join('/')} component={component} bankId={bankId} group={group} />
  <DonorBenchmark /></>;
}
