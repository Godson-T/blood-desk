import axios from 'axios';

export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
export const TOKEN_KEY = 'bloodbank_token';

// Requests for published figures must never carry a saved demo session.
const publicClient = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });
export const getWorkspace = () => publicClient.get('/api/workspace').then(({ data }) => {
  if (!['published', 'demo', 'records'].includes(data?.mode)) throw new Error('Unknown workspace');
  return data;
});
export const getReports = () => publicClient.get('/api/public/reports').then(({ data }) => data);

const api = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const get = (path, params) => api.get(path, { params }).then(({ data }) => data);

export const signIn = (username, password) =>
  api.post('/api/auth/login', { username, password }).then(({ data }) => data);
export const me = () => get('/api/auth/me');
export const getDashboard = () => get('/api/dashboard');
export const getBloodBanks = () => get('/api/blood-banks');
export const getRegionalInventory = (component = 'Red Cell Concentrates') => get('/api/inventory/regional', { component });
export const getForecastMonitoring = (params) => get('/api/forecasts/monitoring', params);
export const updateRequest = (id, action, params) =>
  api.put('/api/requests/' + id + '/' + action, null, { params }).then(({ data }) => data);
export default api;
export const getMyProfile = () => get('/api/donors/me');
export const getAdminDonors = () => get('/api/admin/donors');
export const getRequests = (params) => get('/api/requests', params);

export const createDonor = (params) => api.post('/api/donors', null, { params }).then(({ data }) => data);
export const recordDonorDonation = (id) =>
  api.post(`/api/admin/donors/${id}/donations`).then(({ data }) => data);
export const createRequest = (params) => api.post('/api/requests', null, { params }).then(({ data }) => data);
export const fulfillRequest = (id, bankId) =>
  api.put(`/api/requests/${id}/fulfill`, null, { params: { bank_id: bankId } }).then(({ data }) => data);
