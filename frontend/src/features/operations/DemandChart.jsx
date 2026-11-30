import { useState } from 'react';
import { count, dateLabel } from '../../shared/format';

export default function DemandChart({ rows }) {
  const [chosen, setChosen] = useState('');
  const selected = rows.find(row => row.date === chosen) || rows[0];
  const peak = Math.max(...rows.map(row => row.units), 1);
  return <section className="forecast-atlas" aria-label="Daily demand heatmap">
    <div className="atlas-heading"><div><span>{dateLabel(selected.date)}</span>
      <strong>{count(selected.units)} <small>projected units</small></strong></div>
      <span className="atlas-key">Lower <i aria-hidden="true"/> Higher</span></div>
    <div className="atlas-days">{rows.map(row => <button key={row.date} type="button"
      aria-pressed={row.date === selected.date} aria-label={dateLabel(row.date) + ', ' + count(row.units) + ' projected units'}
      style={{'--intensity': Math.round(10 + 38 * row.units / peak) + '%'}}
      onClick={() => setChosen(row.date)}>
      <span>{new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(new Date(row.date+'T12:00:00'))}</span>
      <b>{dateLabel(row.date,true)}</b><small>{count(row.units)} units</small>
    </button>)}</div>
  </section>;
}
