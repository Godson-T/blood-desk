import { act } from 'react';
import { createRoot } from 'react-dom/client';
import Forecast from './Forecast';
import { getForecastMonitoring } from '../../shared/api';

jest.mock('../../shared/api', () => ({ getForecastMonitoring: jest.fn() }));

const component = 'Red Cell Concentrates';
const row = {
  component, blood_group: 'O+', blood_bank_id: 1, forecast_date: '2026-12-01',
  model_used: 'ARIMA(2,1,2)', predicted_demand: 10, confidence_low: 4, confidence_high: 16,
};
const data = {
  blood_banks: [{ id: 1, name: 'East' }, { id: 2, name: 'West' }],
  forecasts: [row, { ...row, component: 'Whole Blood', predicted_demand: 100 }],
  forecast_quality: [{ ...row, status: 'ready' }, { ...row, blood_bank_id: 2, status: 'stale' }],
};

let host;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  getForecastMonitoring.mockResolvedValue({ observations: 0, origin: '2026-11-15',
    start: '2026-11-16', end: '2026-11-29' });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

async function select(element, next) {
  await act(async () => {
    element.value = next;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

test('keeps products separate and withholds model limits from incomplete regional totals', async () => {
  await act(async () => root.render(<Forecast data={data} user={{ role: 'admin' }} />));
  const [, facility, group] = host.querySelectorAll('.filter-row select');
  await select(group, 'O+');
  expect(host.querySelector('.reporting-status').textContent).toContain('Out of date');
  expect(host.querySelector('.reporting-status summary').textContent).toContain('1 of 2');
  expect(host.querySelector('.forecast-numbers').textContent).not.toContain('prediction interval');
  await select(host.querySelector('.usage-scenario select'), '20');
  expect(host.querySelector('.usage-scenario strong').textContent).toContain('12 units');
  expect(host.querySelector('.forecast-numbers dd').textContent).toContain('10 units');
  await select(facility, '1');
  expect(host.querySelector('.forecast-numbers').textContent).toContain('4 – 16');
  expect(getForecastMonitoring).toHaveBeenLastCalledWith({ component, bank_id: '1', group: 'O+' });
  await select(facility, '2');
  expect(host.querySelector('.forecast-atlas')).toBeNull();
  expect(host.textContent).toContain('No forecast for this selection');
});

test('a linked bank only sees the local reporting scope', async () => {
  await act(async () => root.render(<Forecast data={data} user={{ role: 'bloodbank', blood_bank_id: 1 }} />));
  const facility = host.querySelectorAll('.filter-row select')[1];
  expect(facility.disabled).toBe(true);
  expect(facility.options).toHaveLength(1);
  expect(host.querySelector('.reporting-status').textContent).not.toContain('West');
  expect(getForecastMonitoring).toHaveBeenLastCalledWith({ component, bank_id: '1', group: undefined });
});
