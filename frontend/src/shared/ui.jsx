import { Inbox, Loader2 } from 'lucide-react';
import { BLOOD_GROUPS } from './format';

export function PageHeading({ title, description, actions }) {
  return <div className="page-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>;
}

export function Panel({ title, description, actions, children, className = '' }) {
  return <section className={['panel', className].filter(Boolean).join(' ')}>
    {title && <div className="panel-heading">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {actions}
    </div>}
    {children}
  </section>;
}

export function Empty({ title, children }) {
  return <div className="empty">
    <Inbox size={25} strokeWidth={1.6} aria-hidden="true" />
    <strong>{title}</strong>
    {children && <p>{children}</p>}
  </div>;
}

export function Notice({ tone = 'info', children, action }) {
  return <div className={`notice notice-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
    <span>{children}</span>{action}
  </div>;
}

export function Loading({ children = 'Loading…' }) {
  return <div className="loading" role="status">
    <Loader2 size={19} aria-hidden="true" />{children}
  </div>;
}

export function ResourceState({ resource, children }) {
  if (!resource.data) {
    if (resource.error) {
      return <Notice tone="danger" action={<button className="button button-small" onClick={resource.reload}>Retry</button>}>
        {resource.error}
      </Notice>;
    }
    return <Loading />;
  }
  return <>
    {resource.error && <Notice tone="danger" action={<button className="button button-small" onClick={resource.reload}>Retry</button>}>
      {resource.error}
    </Notice>}
    {children}
  </>;
}

export function Tag({ tone = 'neutral', children }) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export function BloodGroup({ children }) {
  return <span className="blood-group">{children}</span>;
}

export function BloodGroupField({ value, onChange }) {
  return <label className="field">
    <span>Blood group</span>
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {BLOOD_GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}
    </select>
  </label>;
}

export function DataTable({ label, columns, rows, rowKey }) {
  return <div className="table-scroll" role="region" aria-label={`${label} scroll area`} tabIndex={0}>
    <table aria-label={label}>
      <thead><tr>{columns.map(({ name, numeric }) => (
        <th key={name} scope="col" className={numeric ? 'numeric' : undefined}>{name}</th>
      ))}</tr></thead>
      <tbody>{rows.map((row) => <tr key={rowKey(row)}>
        {columns.map(({ name, numeric, render }) => (
          <td key={name} data-label={name} className={numeric ? 'numeric' : undefined}>{render(row)}</td>
        ))}
      </tr>)}</tbody>
    </table>
  </div>;
}
