import { ArrowRight } from 'lucide-react';

export default function WorkspaceBrief({ icon: Icon, title, metrics, action, href }) {
  return <section className="workspace-brief" aria-label={title}>
    <div className="brief-title"><Icon size={24} aria-hidden="true"/><h2>{title}</h2></div>
    <dl>{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <a href={href} className="button button-primary">{action}<ArrowRight size={16} aria-hidden="true"/></a>
  </section>;
}
