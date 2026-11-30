import { useMemo, useState } from 'react';
import DonorBenchmark from './DonorBenchmark';
import DemandChart from './DemandChart';
import { BLOOD_GROUPS, count, dateLabel } from '../../shared/format';
import { DataTable, Empty, Panel } from '../../shared/ui';

export default function Forecast({ data }) {
  const [bankId, setBankId] = useState('');
  const [group, setGroup] = useState('');
  const forecast = useMemo(() => {
    const daily = new Map();
    const models = new Set();
    data.forecasts.forEach((row) => {
      if ((bankId && String(row.blood_bank_id) !== bankId) || (group && row.blood_group !== group)) return;
      daily.set(row.forecast_date, (daily.get(row.forecast_date) || 0) + row.predicted_demand);
      models.add(row.model_used);
    });
    return {
      rows: [...daily.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([date, units]) => ({ date, units })),
      methods: [...models].sort().join(' and '),
    };
  }, [bankId, data.forecasts, group]);

  return <><Panel title="Projected units per day" description={forecast.methods ? `Forecast methods: ${forecast.methods}` : 'Forecasts use recent usage history.'}
    actions={<div className="filter-row">
      <label className="field field-compact"><span>Facility</span><select value={bankId} onChange={(event) => setBankId(event.target.value)}>
        <option value="">All facilities</option>{data.blood_banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
      </select></label>
      <label className="field field-compact"><span>Blood group</span><select value={group} onChange={(event) => setGroup(event.target.value)}>
        <option value="">All groups</option>{BLOOD_GROUPS.map((item) => <option key={item}>{item}</option>)}
      </select></label>
    </div>}>
    {forecast.rows.length ? <>
      <DemandChart rows={forecast.rows} />
      <details className="forecast-data"><summary>View daily forecast values</summary>
        <DataTable label="Daily forecast values" rows={forecast.rows} rowKey={(row) => row.date} columns={[
          { name: 'Date', render: (row) => dateLabel(row.date) },
          { name: 'Projected units', numeric: true, render: (row) => count(Math.round(row.units * 100) / 100) },
        ]} />
      </details>
    </> : <Empty title="No forecast for this selection">Try a different facility or blood group.</Empty>}
  </Panel><DonorBenchmark /></>;
}
