import { ArrowRight } from 'lucide-react';

export default function WorkspaceBrief({ title, metrics, action, href }) {
  return <section className="workspace-brief" aria-label={title}>
    <div className="brief-title"><h2>{title}</h2></div>
    <dl>{metrics.map(([label, value, Icon]) => <div key={label}><dt>
      <Icon size={17} aria-hidden="true"/>{label}</dt><dd>{value}</dd></div>)}</dl>
    <a href={href} className="button button-primary">{action}<ArrowRight size={16} aria-hidden="true"/></a>
  </section>;
}
