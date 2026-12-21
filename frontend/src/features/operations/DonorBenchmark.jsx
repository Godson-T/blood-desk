import { useState } from 'react';
import { Panel } from '../../shared/ui';

// Agrawal et al., Table 5. RhD-negative donors / donors analyzed.
const samples = {
  North: [106, 2042], South: [110, 1808], East: [76, 1595],
  West: [156, 2220], Centre: [76, 2021],
};

function interval(events, total) {
  const p = events / total;
  const z = 1.959964;
  const scale = 1 + z * z / total;
  const mid = (p + z * z / (2 * total)) / scale;
  const span = z * Math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / scale;
  return [mid - span, mid + span];
}

export default function DonorBenchmark() {
  const [region, setRegion] = useState('North');
  const [events, total] = samples[region];
  const [low, high] = interval(events, total);
  const pct = n => (100 * n).toFixed(2) + '%';
  return <Panel title="Regional donor reference" description="RhD-negative donors in the 2014 Indian multicentre study"
    actions={<label className="field field-compact"><span>Study region</span>
      <select value={region} onChange={e => setRegion(e.target.value)}>{Object.keys(samples).map(r => <option key={r}>{r}</option>)}</select></label>}>
    <div className="sample-reference" aria-live="polite">
      <div><strong>{pct(events / total)}</strong><p>{events} of {total.toLocaleString()} sampled donors</p></div>
      <div><b>{pct(low)} – {pct(high)}</b><p>95% Wilson interval for the sampled proportion</p></div>
    </div>
    <p className="panel-footnote">Historical donor samples describe availability only indirectly. Sampling intervals exclude donor-selection bias and changes since collection. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4140055/">Study, Table 5</a></p>
  </Panel>;
}
