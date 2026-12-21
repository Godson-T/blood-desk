export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const COMPONENTS = ['Red Cell Concentrates', 'Fresh Frozen Plasma', 'Platelet Concentrates',
  'Cryoprecipitate', 'Whole Blood', 'Single Donor Platelets'];

const countFormat = new Intl.NumberFormat();
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const updateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const count = (value) => countFormat.format(value);
export const unitLabel = value => count(value) + (value === 1 ? ' unit' : ' units');
export const updateLabel = (value) => updateFormat.format(new Date(value));
export const dateLabel = (value, short = false) => {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? value + 'T00:00:00' : value);
  return (short ? shortDateFormat : dateFormat).format(date);
};

export const errorMessage = (error, fallback) => {
  const detail = error.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
};
