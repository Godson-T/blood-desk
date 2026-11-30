import { useEffect, useRef } from 'react';
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react';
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
      <header className="topbar">
        <div className="topbar-title">
          <button ref={menu} className="icon-button menu-toggle" aria-label="Open navigation" onClick={() => dialog.current.showModal()}><Menu size={21} /></button>
          <Brand /><span className="workspace-name">{workspace.name}</span>
        </div>
        <div className="topbar-actions">
          <span className="session-user"><span className="avatar">{initials}</span>{user.full_name || user.username}</span>
          <button className="icon-button" onClick={onTheme} aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button className="button logout-button" onClick={onLogout}><LogOut size={16} aria-hidden="true" /><span>Sign out</span></button>
        </div>
      </header>
      <div className="workspace-tabs">{nav}</div>
      <main ref={content} id="main-content" tabIndex={-1} className="main-content">{children}</main>
    </div>
  </div>;
}
