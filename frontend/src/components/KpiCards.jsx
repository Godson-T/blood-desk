import React, { useEffect, useRef, useState } from 'react';

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function AnimatedNumber({ value }) {
  const isNumeric = typeof value === 'number';
  const prevRef = useRef(value);
  const rafRef = useRef(null);
  const [displayed, setDisplayed] = useState(value);

  useEffect(() => {
    if (!isNumeric || reducedMotion()) {
      setDisplayed(value);
      prevRef.current = value;
      return;
    }
    const from = typeof prevRef.current === 'number' ? prevRef.current : value;
    const to = value;
    if (from === to) return;

    const DURATION = 300;
    const start = performance.now();
    const animate = (now) => {
      const t = Math.min((now - start) / DURATION, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      setDisplayed(Math.round(from + (to - from) * ease));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        prevRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [value, isNumeric]);

  return <>{isNumeric ? displayed : value}</>;
}

export default function KpiCards({ summary = {} }) {
  const totalShortages = summary.total_potential_shortages || 0;
  const totalExpiring = summary.total_expiring_soon || 0;
  const totalRedist = summary.total_redistribution_recs || 0;

  const cards = [
    {
      label: 'Blood Banks',
      value: summary.total_blood_banks ?? 4,
      context: 'All facilities reporting',
      cls: 'kpi-info',
    },
    {
      label: 'Expiring Soon',
      value: totalExpiring,
      context: totalExpiring > 0 ? 'Within the next 7 days' : 'No units expiring ≤7d',
      cls: totalExpiring > 0 ? 'kpi-warning' : 'kpi-info',
    },
    {
      label: 'Critical Shortages',
      value: totalShortages,
      context: totalShortages > 0 ? `${totalShortages} group(s) below threshold` : 'All groups above threshold',
      cls: totalShortages > 0 ? 'kpi-danger' : 'kpi-info',
    },
    {
      label: 'Redistribution',
      value: totalRedist,
      context: totalRedist > 0 ? 'Transfers recommended' : 'No action required',
      cls: totalRedist > 0 ? 'kpi-warning' : 'kpi-info',
    },
    {
      label: 'Forecast Horizon',
      value: `${summary.forecast_horizon_days || 14} days`,
      context: 'Prediction window',
      cls: 'kpi-info',
    },
  ];

  return (
    <div className="kpi-grid">
      {cards.map((c, i) => (
        <div key={i} className={`kpi-card ${c.cls}`}>
          <div className="kpi-header">
            <span className="kpi-label">{c.label}</span>
            <span className="kpi-indicator-dot" aria-hidden="true" />
          </div>
          <div className="kpi-value">
            <AnimatedNumber value={c.value} />
          </div>
          <div className="kpi-context">{c.context}</div>
        </div>
      ))}
    </div>
  );
}
