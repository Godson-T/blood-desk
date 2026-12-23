import { useId, useState } from 'react';
import { CalendarDays, LineChart } from 'lucide-react';
import { count, dateLabel } from '../../shared/format';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const month = new Intl.DateTimeFormat(undefined, { month: 'short' });
const label = (row, short = false) => row.observed == null ? dateLabel(row.date, short)
  : month.format(new Date(row.date + 'T12:00:00')) + (short ? '' : ' ' + row.date.slice(0, 4));
const valueLabel = row => label(row) + ', ' + count(row.units) + ' projected units' +
  (row.low == null ? '' : ', 80% prediction interval ' + count(row.low) + ' to ' + count(row.high));

function Trend({ rows, selected, onSelect, floor, peak }) {
  const gradient = useId();
  // Pad a constant series as well, so a flat forecast still has a visible scale.
  const target = Math.max(.01, ((peak - floor) || peak * .2 || 1) / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find(value => value * magnitude >= target) * magnitude;
  const lower = Math.max(0, Math.floor((floor - step / 2) / step) * step);
  const ticks = Array.from({ length: 7 }, (_, i) => lower + (6 - i) * step);
  const x = index => rows.length === 1 ? 50 : index * 100 / (rows.length - 1);
  const y = units => 100 * (ticks[0] - units) / (ticks[0] - lower);
  const path = field => rows.map((row, index) => x(index) + ',' + y(row[field]));
  const points = path('units').join(' ');
  const band = rows.every(row => row.low != null && row.high != null)
    ? [...path('high'), ...path('low').reverse()].join(' ') : null;
  const move = (event, index) => {
    const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: rows.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.currentTarget.parentElement.children[Math.min(rows.length - 1, Math.max(0, to))].focus();
  };
  return <div className="demand-trend">
    <div className="trend-scale" aria-hidden="true">
      {ticks.map((value, i) => <span key={i} style={{ top: (i / 6 * 100) + '%' }}>{count(value)}</span>)}
    </div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--chart)" stopOpacity=".23"/>
          <stop offset="1" stopColor="var(--chart)" stopOpacity=".015"/>
        </linearGradient>
      </defs>
      {band ? <polygon points={band} fill="var(--chart)" fillOpacity=".23" />
        : <polygon points={'0,100 ' + points + ' 100,100'} fill={'url(#' + gradient + ')'} />}
      <polyline points={points} vectorEffect="non-scaling-stroke" />
    </svg>
    <div className="trend-points" role="group" aria-label="Projections. Use left and right arrow keys to inspect dates.">
      {rows.map((row, index) => <button key={row.date} type="button"
        style={{ left: x(index) + '%', '--value': y(row.units) + '%', width: (100 / Math.max(1, rows.length - 1)) + '%' }}
        aria-label={valueLabel(row)} aria-pressed={row === selected}
        tabIndex={row === selected ? 0 : -1}
        onKeyDown={event => move(event, index)}
        onFocus={() => onSelect(row.date)} onClick={() => onSelect(row.date)}>
        <i aria-hidden="true" />
        <span aria-hidden="true">{label(row, true)}</span>
      </button>)}
    </div>
  </div>;
}

export default function DemandChart({ rows, monthly }) {
  const [chosen, setChosen] = useState('');
  const [calendar, setCalendar] = useState(false);
  const selected = rows.find(row => row.date === chosen) || rows[0];
  const peak = Math.max(...rows.map(row => row.units));
  const floor = Math.min(...rows.map(row => row.units));
  const average = rows.reduce((sum, row) => sum + row.units, 0) / rows.length;
  const peakDate = rows.find(row => row.units === peak).date;
  const rounded = value => count(Math.round(value * 100) / 100);
  return <section className="forecast-atlas" aria-label={monthly ? 'Monthly demand projections' : 'Daily demand projections'}>
    <div className="atlas-heading">
      <dl className="forecast-numbers">
        <div aria-live="polite"><dt>{label(selected)}</dt><dd>{rounded(selected.units)} <small>units</small></dd></div>
        {selected.low != null && <div aria-live="polite"><dt>80% prediction interval</dt>
          <dd>{rounded(selected.low)} – {rounded(selected.high)}</dd></div>}
        <div><dt>{monthly ? 'Monthly average' : 'Daily average'}</dt><dd>{rounded(average)} <small>units</small></dd></div>
        <div><dt>{peak === floor ? 'Maximum' : 'Peak · ' + label(rows.find(row => row.date === peakDate), true)}</dt><dd>{rounded(peak)} <small>units</small></dd></div>
      </dl>
      <div className="trend-actions">
        <span className="atlas-key">{calendar ? <>Low {count(floor)} <i aria-hidden="true"/> High {count(peak)}</>
          : null}</span>
        <div className="chart-switch" role="group" aria-label="Forecast display">
          <button type="button" aria-pressed={!calendar} onClick={() => setCalendar(false)}><LineChart size={16} aria-hidden="true"/>Trend</button>
          <button type="button" aria-pressed={calendar} onClick={() => setCalendar(true)}><CalendarDays size={16} aria-hidden="true"/>Calendar</button>
        </div>
      </div>
    </div>
    {calendar ? <div className="atlas-days">{rows.map(row => <button key={row.date} type="button"
      aria-pressed={row === selected} aria-label={valueLabel(row)}
      style={{'--intensity': Math.round(5 + 27 * (row.units - floor) / (peak - floor || 1)) + '%'}}
      onClick={() => setChosen(row.date)}>
      <span>{monthly ? row.date.slice(0, 4) : weekday.format(new Date(row.date + 'T12:00:00'))}</span>
      <b>{label(row, true)}</b><small>{count(row.units)} units</small>
    </button>)}</div> : <Trend rows={rows} selected={selected} onSelect={setChosen}
      floor={Math.min(...rows.map(row => row.low ?? row.units))}
      peak={Math.max(...rows.map(row => row.high ?? row.units))} />}
  </section>;
}
