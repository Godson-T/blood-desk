import { useEffect, useRef } from 'react';
import PageSearch from './PageSearch';
import { Bell, ChevronRight, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import Brand from './Brand';

function Navigation({ workspace, page, alerts, onNavigate }) {
  return <nav aria-label="Workspace navigation" className="navigation">
    {workspace.sections.map((section) => <div className="nav-section" key={section.name}>
      <p>{section.name}</p>
      {section.links.map(({ id, label, icon: Icon, showCount }) => (
        <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined} onClick={onNavigate}>
          <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
          <span>{label}</span>
          {showCount && alerts > 0 && <span className="nav-count" aria-label={`${alerts} alerts`}>{alerts}</span>}
        </a>
      ))}
    </div>)}
  </nav>;
}

export default function Shell({ workspace, page, alerts, user, theme, onTheme, onLogout, children }) {
  const dialog = useRef(null);
  const menu = useRef(null);
  const content = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = content.current?.animate?.([
      { opacity: .8, transform: 'translateY(4px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 160, easing: 'ease-out' });
    return () => animation?.cancel();
  }, [page]);
  const closeMenu = () => {
    dialog.current.close();
    menu.current.focus();
  };

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)');
    const closeOnDesktop = () => { if (desktop.matches && dialog.current.open) dialog.current.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const initials = user.full_name?.split(/\s+/).slice(0, 2).map((word) => word[0]).join('');
  const current = workspace.sections.flatMap(section => section.links).find(link => link.id === page);
  const nav = <Navigation workspace={workspace} page={page} alerts={alerts} />;
  return <div className="shell">
    <a className="skip-link" href="#main-content" onClick={(event) => {
      event.preventDefault();
      document.getElementById('main-content').focus();
    }}>Skip to content</a>
    <dialog ref={dialog} className="drawer" aria-label="Navigation menu" onClose={() => menu.current?.focus()}
      onClick={(event) => { if (event.target === dialog.current) closeMenu(); }}>
      <div className="drawer-content">
        <div className="drawer-heading"><Brand /><button className="icon-button" aria-label="Close navigation" onClick={closeMenu}><X size={21} /></button></div>
        <Navigation workspace={workspace} page={page} alerts={alerts} onNavigate={closeMenu} />
      </div>
    </dialog>
    <div className="shell-main">
      <aside className="workspace-tabs">
        <Brand />
        {nav}
        <div className="sidebar-end">
          {process.env.REACT_APP_ENABLE_DEMO_LOGIN === 'true' && <div className="demo-label">Demo workspace</div>}
          <button className="logout-button" onClick={onLogout}><LogOut size={18} aria-hidden="true" />Sign out</button>
        </div>
      </aside>
      <header className="topbar">
        <div className="topbar-title">
          <button ref={menu} className="icon-button menu-toggle" aria-label="Open navigation" onClick={() => dialog.current.showModal()}><Menu size={21} /></button>
          <Brand />
          <span className="breadcrumb">{workspace.sections.find(section => section.links.includes(current)).name}<ChevronRight size={15} aria-hidden="true"/><strong>{current.label}</strong></span>
        </div>
        <div className="topbar-actions">
          <PageSearch workspace={workspace} />
          <button className="icon-button" onClick={onTheme} aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          {workspace.sections.some(s => s.links.some(link => link.id === 'alerts')) &&
            <a href="#alerts" className="icon-button alert-link" aria-label={alerts + ' alerts'}><Bell size={19}/>{alerts > 0 && <i/>}</a>}
          <div className="profile">
            <span aria-hidden="true" className="avatar">{initials}</span>
            <div><strong>{user.full_name || user.username}</strong><small>{workspace.name}</small></div>
          </div>
          <button className="icon-button small-logout" aria-label="Sign out" onClick={onLogout}><LogOut size={18} /></button>
        </div>
      </header>

      <main ref={content} id="main-content" tabIndex={-1} className="main-content">{children}</main>
    </div>
  </div>;
}
