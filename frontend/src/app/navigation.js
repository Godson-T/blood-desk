import { BookOpen, Activity, ArrowLeftRight, BarChart3, Building2, ClipboardList, HeartHandshake, History, LayoutGrid, MapPin, Package, Plus } from 'lucide-react';

const reference = { id: 'evidence', label: 'Hospital data', icon: BookOpen };
const forecast = { id: 'forecasts', label: 'Forecasts', icon: BarChart3 };
const overview = { id: 'dashboard', label: 'Overview', icon: LayoutGrid };
const inventory = { id: 'inventory', label: 'Inventory', icon: Package };
const transfers = { id: 'redist', label: 'Redistribution', icon: ArrowLeftRight };
const alerts = { id: 'alerts', label: 'Alerts', icon: Activity, showCount: true };

export const workspaces = {
  admin: {
    name: 'Network administration',
    sections: [
      { name: 'Blood supply', links: [overview, inventory, transfers, alerts] },
      { name: 'Network', links: [
        { id: 'banks', label: 'Blood banks', icon: Building2 },
        forecast, reference, { id: 'audit', label: 'Audit log', icon: History },
        { id: 'donors', label: 'Donation registry', icon: HeartHandshake },
      ] },
    ],
  },
  bloodbank: {
    name: 'Blood bank workspace',
    sections: [
      { name: 'Hospital services', links: [overview, { id: 'requests', label: 'Hospital requests', icon: ClipboardList }] },
      { name: 'Blood supply', links: [inventory, transfers, alerts, forecast, reference] },
    ],
  },
  hospital: {
    name: 'Hospital workspace',
    sections: [{ name: 'Blood requests', links: [overview,
      { id: 'new-request', label: 'New request', icon: Plus },
      { id: 'requests', label: 'My requests', icon: ClipboardList },
      { id: 'stock', label: 'Regional stock', icon: Package }, reference,
    ] }],
  },
  donor: {
    name: 'Donor workspace',
    sections: [
      { name: 'Donation', links: [overview,
        { id: 'donate', label: 'Donor profile', icon: HeartHandshake },
        { id: 'centers', label: 'Donation centers', icon: MapPin },
      ] },
      { name: 'Personal', links: [
        { id: 'history', label: 'Donation history', icon: History },
      ] },
    ],
  },
};
