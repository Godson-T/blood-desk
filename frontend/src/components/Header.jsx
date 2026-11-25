import React, { useEffect, useState } from 'react';
import { Moon, Sun, AlertTriangle } from 'lucide-react';

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('bloodbank_theme', theme);
}

export default function Header({ role, fullName, onSwitchRole, alertCount, onOpenMenu, onNavigateAlerts }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('bloodbank_theme') || 'dark');
  const [time, setTime] = useState(new Date());

  useEffect(() => { applyTheme(theme); }, [theme]);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));

  const timeString = time.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <header className="app-header">
      <div className="app-header-left">
        <button
          type="button"
          className="hamburger-btn"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <span />
          <span />
          <span />
        </button>

        <div className="app-header-title">
          <h1>BloodBank </h1>
        </div>
      </div>

      <div className="app-header-actions">
        {/* Digital Clock Telemetry Strip */}
        <div className="header-clock-strip" title="Real-time telemetry clock">
          <span className="mini-led-dot green" />
          <span className="time">{timeString}</span>
          <span className="date">LIVE</span>
        </div>

        {/* Operational System Status Pill */}
        <div className="system-status-pill" title="Backend SSE connected and operational">
          <span className="mini-led-dot green" />
          <span>OPERATIONAL</span>
        </div>

        {/* Active Alerts Pill */}
        {alertCount > 0 && (
          <button
            type="button"
            className="header-alert-pill"
            onClick={onNavigateAlerts}
            title={`${alertCount} active alerts requiring review`}
          >
            <AlertTriangle size={13} aria-hidden="true" />
            <span>{alertCount} Alert{alertCount === 1 ? '' : 's'}</span>
          </button>
        )}

        {/* Theme Toggle */}
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        >
          {theme === 'light' ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}
        </button>

        {/* Role Badge */}
        <span className="header-role-badge">{role || 'USER'}</span>

        {/* Logout Action */}
        <button type="button" className="btn btn-outline btn-sm" onClick={onSwitchRole}>
          Log out
        </button>
      </div>
    </header>
  );
}
