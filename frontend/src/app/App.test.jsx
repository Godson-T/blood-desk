import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { getWorkspace, getReports } from '../shared/api';

jest.mock('../shared/api', () => ({ getWorkspace: jest.fn(), getReports: jest.fn() }));

test('the local workspace offers all four accounts before loading a dashboard', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  getWorkspace.mockResolvedValue({ mode: 'demo' });
  getReports.mockClear();
  try {
    await act(async () => root.render(<App/>));
    expect(host.querySelector('h1').textContent).toBe('Sign in');
    const roles = [...host.querySelectorAll('.demo-role')];
    expect(roles.map(button => button.getAttribute('aria-label'))).toEqual([
      'Administrator', 'Blood bank', 'Hospital', 'Donor',
    ]);
    act(() => roles[2].click());
    expect(host.querySelector('input[autocomplete="username"]').value).toBe('hospital1');
    expect(getReports).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('published mode opens without login, compares years and keeps totals separate', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  getWorkspace.mockResolvedValue({ mode: 'published' });
  getReports.mockResolvedValue({
    surat: [2025, 2024].map(year => ({year, total: year === 2025 ? 16327 : 18013,
      components: { Plasma: year === 2025 ? 4830 : 6627 }, source: 'https://example.org' })),
    bhubaneswar: [2024, 2023].map(year => ({start: year + '-04-01', end: (year+1) + '-03-31',
      source:'https://example.org', donors_screened: 18797, whole_blood_collected: 14783,
      single_donor_platelets_collected: 544, red_cells_crossmatched: 24788,
      components_prepared: 40463, requisitions_received: 31462, component_units_issued: 30872})),
  });
  try {
    await act(async () => root.render(<App/>));
    expect(host.querySelector('input[type="password"]')).toBeNull();
    expect(host.querySelector('.issue-summary strong').textContent).toBe('16,327');
    expect(host.textContent).toContain('30,872');
    expect(host.textContent).not.toMatch(/Synthetic|Simulation|Demo credentials|NaN/);
    act(() => host.querySelector('.issue-years button:last-child').click());
    expect(host.querySelector('.issue-summary strong').textContent).toBe('18,013');
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
