import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';

export default function PageSearch({ workspace }) {
  const dialog = useRef(null);
  const input = useRef(null);
  const [query, setQuery] = useState('');
  const results = workspace.sections.flatMap(section => section.links)
    .filter(link => link.label.toLowerCase().includes(query.trim().toLowerCase()));
  const open = () => {
    dialog.current.showModal();
    input.current.focus();
  };
  useEffect(() => {
    const shortcut = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return <>
    <button className="search-open" onClick={open} aria-label="Search pages" aria-haspopup="dialog">
      <Search size={18} /><span>Search pages</span><kbd>Ctrl K</kbd>
    </button>
    <dialog className="page-search" ref={dialog} aria-label="Search pages" onClose={() => setQuery('')}
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <form onSubmit={e => {
        e.preventDefault();
        if (results.length) {
          window.location.hash = results[0].id;
          dialog.current.close();
        }
      }}>
        <div><Search size={18}/><input ref={input} aria-label="Page name" placeholder="Search pages" value={query}
          onChange={e => setQuery(e.target.value)} />
          <button type="button" className="icon-button" aria-label="Close search" onClick={() => dialog.current.close()}><X size={18}/></button>
        </div>
        {results.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id} onClick={() => dialog.current.close()}>
          <Icon size={18}/>{label}<ArrowUpRight size={16}/>
        </a>)}
        {!results.length && <p role="status">No matching pages. Try another name.</p>}
      </form>
    </dialog>
  </>;
}
