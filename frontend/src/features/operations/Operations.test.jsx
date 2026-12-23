import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { groupDepartures } from './Overview';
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
