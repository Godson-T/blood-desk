import { useEffect, useRef, useState } from 'react';
import { count, dateLabel } from '../../shared/format';

export default function DemandChart({ rows }) {
  const frame = useRef(null);
  const [width, setWidth] = useState(640);
  const [day, setDay] = useState(0);
  const index = Math.min(day, rows.length - 1);
  const selected = rows[index];
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(180, entry.contentRect.width)));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const left = 49;
  const right = width - 18;
  const peak = Math.max(...rows.map(row => row.units), 1);
  const step = Math.max(1, Math.ceil(peak / 4));
  const x = i => left + (right - left) * i / Math.max(rows.length - 1, 1);
  const y = value => 172 - 142 * value / (4 * step);
  const points = rows.map((row, i) => [x(i), y(row.units)].join(',')).join(' ');
  return <section ref={frame} className="demand-profile" aria-label="Daily demand forecast">
    <div className="demand-readout"><span>{dateLabel(selected.date)}</span>
      <strong>{count(Math.round(selected.units * 100) / 100)} <small>projected units</small></strong></div>
    <svg width="100%" height="210" viewBox={`0 0 ${width} 210`} role="img" aria-label="Projected daily demand in units"
      onPointerMove={event => {
        const pos = event.clientX - event.currentTarget.getBoundingClientRect().left;
        setDay(Math.max(0, Math.min(rows.length - 1, Math.round((pos - left) / (right - left) * (rows.length - 1)))));
      }}>
      <defs><linearGradient id="demand-fill" x2="0" y2="1"><stop stopColor="var(--brand)" stopOpacity=".28"/><stop offset="1" stopColor="var(--brand)" stopOpacity=".03"/></linearGradient></defs>
      {[0,1,2,3,4].map(tick => <g key={tick}><line x1={left} x2={right} y1={y(tick*step)} y2={y(tick*step)} stroke="var(--border)" strokeDasharray="3 4"/>
        <text x={left-8} y={y(tick*step)+4} textAnchor="end">{count(tick*step)}</text></g>)}
      <polygon points={`${left},172 ${points} ${x(rows.length-1)},172`} fill="url(#demand-fill)"/>
      <polyline points={points} fill="none" stroke="var(--brand)" strokeWidth="3" strokeLinejoin="round"/>
      <line x1={x(index)} x2={x(index)} y1="18" y2="172" stroke="var(--muted)" strokeDasharray="3 4"/>
      <circle cx={x(index)} cy={y(selected.units)} r="5" fill="var(--surface)" stroke="var(--brand)" strokeWidth="3"/>
      <text x={left} y="198">{dateLabel(rows[0].date,true)}</text>
      {rows.length > 1 && <text x={right} y="198" textAnchor="end">{dateLabel(rows[rows.length-1].date,true)}</text>}
    </svg>
    <label className="forecast-slider">Inspect day <input type="range" min="0" max={rows.length-1} value={index}
      aria-valuetext={`${dateLabel(selected.date)}, ${count(selected.units)} projected units`} onChange={e => setDay(Number(e.target.value))}/></label>
  </section>;
}
