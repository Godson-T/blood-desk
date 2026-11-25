import React, { useEffect } from 'react';
import {
  AlertTriangle,
  Award,
  ArrowLeftRight,
  BarChart3,
  Building2,
  ClipboardList,
  Clock3,
  Coins,
  Droplet,
  LayoutDashboard,
  MapPin,
  Package,
  Plus,
} from 'lucide-react';

const ADMIN_NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'inventory', label: 'Inventory', icon: Package },
      { id: 'banks', label: 'Blood Banks', icon: Building2 },
      { id: 'redist', label: 'Redistribution', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Planning',
    items: [
      { id: 'forecasts', label: 'Forecasts', icon: BarChart3 },
    ],
  },
  {
    label: 'Monitoring',
    items: [
      { id: 'alerts', label: 'Alerts', icon: AlertTriangle, hasAlertBadge: true },
    ],
  },
  {
    label: 'Community',
    items: [
      { id: 'donors', label: 'Donor Points', icon: Award },
    ],
  },
];

const BLOODBANK_NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Operations',
    items: [
      { id: 'inventory', label: 'Inventory', icon: Package },
      { id: 'requests', label: 'Requests', icon: ClipboardList },
      { id: 'redist', label: 'Redistribution', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Monitoring',
    items: [
      { id: 'alerts', label: 'Alerts', icon: AlertTriangle, hasAlertBadge: true },
    ],
  },
];

const HOSPITAL_NAV_GROUPS = [
  {
    label: 'Operations',
    items: [
      { id: 'new-request', label: 'New Request', icon: Plus },
      { id: 'requests', label: 'My Requests', icon: ClipboardList },
      { id: 'stock', label: 'Nearby Stock', icon: Package },
    ],
  },
];

const DONOR_NAV_GROUPS = [
  {
    label: 'Actions',
    items: [
      { id: 'donate', label: 'Register / Donate', icon: Droplet },
      { id: 'centers', label: 'Find Centers', icon: MapPin },
    ],
  },
  {
    label: 'Personal',
    items: [
      { id: 'history', label: 'My History', icon: Clock3 },
      { id: 'rewards', label: 'My Rewards', icon: Coins },
    ],
  },
];

export default function Sidebar({ role, active, onChange, open, onClose, alertCount = 0 }) {
  let groups = ADMIN_NAV_GROUPS;
  if (role === 'bloodbank') groups = BLOODBANK_NAV_GROUPS;
  else if (role === 'hospital') groups = HOSPITAL_NAV_GROUPS;
  else if (role === 'donor') groups = DONOR_NAV_GROUPS;

  // Close the mobile drawer on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSelect = (id) => {
    onChange(id);
    if (onClose) onClose();
  };

  return (
    <>
      <div
        className={`sidebar-backdrop ${open ? 'is-visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <nav className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Primary Navigation">
        <div className="sidebar-brand">
          <Droplet className="sidebar-brand-mark" aria-hidden="true" />
          <div className="sidebar-brand-text">
            <span className="sidebar-brand-title">BloodBank Pro</span>
            <br />
            <span className="sidebar-brand-tagline">Operations Console</span>
          </div>
        </div>

        <div className="sidebar-nav">
          {groups.map((group, gIdx) => (
            <div key={gIdx} className="sidebar-group">
              <div className="sidebar-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                const showBadge = item.hasAlertBadge && alertCount > 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelect(item.id)}
                    title={item.label}
                  >
                    <div className="nav-item-content">
                      <span className="nav-item-icon" aria-hidden="true">
                        <Icon size={16} strokeWidth={1.8} />
                      </span>
                      <span>{item.label}</span>
                    </div>

                    {showBadge && (
                      <span className="nav-badge alert-count" aria-label={`${alertCount} active alerts`}>
                        {alertCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-footer-user">
            <span className="sidebar-footer-name">Facility Operations</span>
            <br/>
            <span className="sidebar-footer-role">{role} Access</span>
          </div>
        </div>
      </nav>
    </>
  );
}
