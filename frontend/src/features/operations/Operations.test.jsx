import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { groupDepartures } from './Overview';
import RecordsOverview from './RecordsOverview';
import Transfers from './Transfers';
import { SimulationControls, SimulationResults } from './SimulationResults';
import { compareGroups, FacilityChart } from './NetworkCharts';
import DemandChart from './DemandChart';
import { ShortageTable } from './SupplyTables';

let host;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

test('only administrators see the shared demo reset', () => {
  act(() => root.render(<SimulationControls admin={false} ready pending={1} />));
  expect(host.textContent).not.toContain('Reset Demo');
  act(() => root.render(<SimulationControls admin ready pending={2} />));
  expect(host.querySelector('button').textContent).toContain('Reset Demo');
  expect(host.querySelector('dialog').textContent).toContain('2 transfers in progress');
});

test('transfer results distinguish a partial receipt from courier capacity', () => {
  const before = { sender: 22, receiver: 0, shortage: 10, booked: 0, capacity: 10,
    sender_expiring: 22, receiver_expiring: 0 };
  const after = { ...before, sender: 12, receiver: 8, shortage: 2, booked: 10,
    sender_expiring: 12, receiver_expiring: 8 };
  act(() => root.render(<SimulationResults row={{ id: 1, quantity: 10, reason: 'short_delivery',
    blood_group: 'O+', component: 'Platelet Concentrates', from_bank_name: 'A', to_bank_name: 'B',
    latest_arrival_at: '2024-11-02T12:00:00', batches: [{ accepted: 8 }], comparison: { before, after } }} />));
  expect(host.textContent).toContain('8 units accepted of 10 sent');
  expect(host.textContent).toContain('2 units unaccepted');
  expect(host.textContent).toContain('10 / 10 (100%)');
  expect(host.querySelector('tbody tr:nth-child(3) td:last-child').textContent).toBe('2');
});

test('records show reported external issues without creating a route or inventing zero activity', () => {
  const review = { reasons: ['No dated courier capacity'], external_issues: { months: [
    { month: '2024-01-01', observed: 5, predicted: 7.5 },
    { month: '2024-02-01', observed: 0, predicted: 1 },
  ] } };
  const summary = { source: 'records', sources: { issues: 'https://example.org/report' }, redistribution_review: review };
  const render = () => act(() => root.render(<Transfers data={{ summary }} />));
  render();
  expect(host.textContent).toContain('5 units issued in 2024');
  expect(host.textContent).toContain('8.5 forecast');
  expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
  expect(host.querySelector('tbody tr td:last-child').textContent).toBe('-2.5');
  expect(host.querySelector('tbody tr:last-child strong').textContent).toBe('0');
  expect(host.textContent).not.toMatch(/Reserve stock|Active transfers/);
  review.external_issues = null;
  render();
  expect(host.querySelector('table')).toBeNull();
  expect(host.textContent).toContain('no published monthly breakdown');
  expect(host.textContent).not.toContain('0 units issued');
});

test('the historical overview compares monthly issues and preserves zero stock', () => {
  const data = {
    summary: { generated_at: '2025-06-30', snapshot_at: '2025-06-30T12:00:00+05:30', total_inventory_units: 0 },
    blood_banks: [],
    inventory_by_group: [{ component: 'Platelet Concentrates', blood_group: 'O+', total_quantity: 0 }],
    forecasts: [
      { component: 'Platelet Concentrates', forecast_date: '2024-10-01', frequency: 'month', observed_units: 336, predicted_demand: 153 },
      { component: 'Platelet Concentrates', forecast_date: '2024-11-01', frequency: 'month', observed_units: 8, predicted_demand: 6.5 },
    ],
  };
  const render = () => act(() => root.render(<RecordsOverview data={data} dashboard={{}} user={{role: 'admin'}} />));
  render();
  expect(host.querySelector('.metrics').textContent).toContain('0 Platelet Concentrates');
  expect(host.querySelector('.plot-legend').textContent).toContain('Forecast 159.5');
  act(() => host.querySelector('.group-plot button').click());
  expect(host.querySelector('.plot-legend').textContent).toContain('Issued 336');
  expect(host.querySelector('.plot-legend').textContent).toContain('Forecast 153');
  expect(host.textContent).not.toMatch(/shortfall|No forecast|No eligible transfers/i);
  data.forecasts = [];
  render();
  expect(host.querySelector('.monthly-issues')).toBeNull();
  expect(host.querySelector('.coverage-number').textContent).toContain('0 units');
  data.inventory_by_group = [];
  render();
  expect(host.querySelector('.coverage-number')).toBeNull();
});

test('a flat forecast keeps a valid scale and preserves the selected day across views', () => {
  const rows = ['2026-12-01', '2026-12-02', '2026-12-03'].map(date => ({ date, units: 0 }));
  act(() => root.render(<DemandChart rows={rows} />));
  expect(host.querySelector('polyline').getAttribute('points')).not.toMatch(/NaN|Infinity/);
  const points = host.querySelectorAll('.trend-points button');
  act(() => points[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
  expect(document.activeElement).toBe(points[1]);
  expect(points[1].getAttribute('aria-pressed')).toBe('true');
  act(() => host.querySelector('.chart-switch button:last-child').click());
  expect(host.querySelectorAll('.atlas-days button')[1].getAttribute('aria-pressed')).toBe('true');
  act(() => host.querySelector('.chart-switch button:first-child').click());
  expect(host.querySelectorAll('.trend-points button')[1].tabIndex).toBe(0);
});

test('a refreshed shortage updates the open review and closes it when the row disappears', () => {
  const row = {
    blood_bank_id: 1, blood_bank_name: 'East', blood_group: 'A+', component: 'Whole Blood',
    first_needed_date: '2026-12-01', severity: 'critical', shortage_amount: 4,
  };
  const render = rows => act(() => root.render(<ShortageTable compact rows={rows} />));
  render([row]);
  const dialog = host.querySelector('dialog');
  // jsdom has no native modal implementation.
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  act(() => host.querySelector('.review-link').click());
  expect(dialog.open).toBe(true);
  render([{ ...row, shortage_amount: 2 }]);
  expect(dialog.textContent).toContain('2 units still uncovered');
  render([{ ...row, blood_bank_id: 2 }]);
  expect(dialog.open).toBe(false);
  render([row]);
  expect(dialog.open).toBe(false);
});

test('the queue combines products on a departure while keeping other dates and couriers separate', () => {
  const base = { courier_code: 'R12', departure_at: '2026-12-02T16:00', blood_group: 'A+', recommended_quantity: 2 };
  const runs = groupDepartures([
    base,
    { ...base, blood_group: 'B+', recommended_quantity: 5 },
    { ...base, departure_at: '2026-12-01T16:00' },
    { ...base, courier_code: 'R14' },
  ]);
  expect(runs.map(run => [run.courier_code, run.units, run.products.length])).toEqual([
    ['R12', 2, 1], ['R12', 7, 2], ['R14', 2, 1],
  ]);
  expect(groupDepartures([])).toEqual([]);
});

test('stock comparison preserves missing forecasts and totals demand across facilities', () => {
  const rows = compareGroups([{ blood_group: 'A+', total_quantity: 38 }], [
    { blood_group: 'A+', predicted_demand: 12.49 },
    { blood_group: 'O-', predicted_demand: 0 },
    { blood_group: 'A+', predicted_demand: 10.7 },
  ]);
  expect(rows.find(row => row.group === 'A+')).toEqual({ group: 'A+', stock: 38, demand: 23.19 });
  expect(rows.find(row => row.group === 'O-').demand).toBe(0);
  expect(rows.find(row => row.group === 'AB+').demand).toBeNull();
});

test('facility chart distinguishes zero remaining shortage from unavailable forecasts', () => {
  const bank = { id: 1, name: 'East', uncovered: 0, hasForecast: false };
  const choose = jest.fn();
  const draw = row => act(() => root.render(<FacilityChart shortfall={0} units={0} facilities={[row]} visibleRuns={[]} onSelect={choose} />));
  draw(bank);
  expect(host.querySelector('.coverage-brief strong').textContent).toBe('—');
  expect(host.querySelector('button').disabled).toBe(true);
  draw({ ...bank, hasForecast: true });
  expect(host.querySelector('.coverage-brief strong').textContent).toBe('0');
  expect(host.innerHTML).not.toMatch(/NaN|Infinity/);
  act(() => host.querySelector('button').click());
  expect(choose).toHaveBeenCalledWith(1);
});
