import axios from 'axios';

export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
const TOKEN_KEY = 'bloodbank_token';

const api = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

// Attach the JWT (if present) to every outgoing request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth
export const login = (username, password) =>
  api.post('/api/auth/login', { username, password }).then((r) => r.data);
export const me = () => api.get('/api/auth/me').then((r) => r.data);
export const listUsers = () => api.get('/api/auth/users').then((r) => r.data);

// Dashboard
export const getDashboard = () => api.get('/api/dashboard').then((r) => r.data);
export const getBloodBanks = () => api.get('/api/blood-banks').then((r) => r.data);
export const getInventory = (bankId) => api.get(`/api/inventory?bank_id=${bankId}`).then((r) => r.data);
export const getForecasts = (bankId) => api.get(`/api/forecasts?bank_id=${bankId}`).then((r) => r.data);
export const getExpiryAlerts = () => api.get('/api/alerts/expiring').then((r) => r.data);
export const getShortages = () => api.get('/api/alerts/shortages').then((r) => r.data);
export const getRedist = () => api.get('/api/alerts/redistribution').then((r) => r.data);
export const getUsageHistory = (bankId, days = 30) =>
  api.get(`/api/usage-history?bank_id=${bankId}&days=${days}`).then((r) => r.data);
export const getHealth = () => api.get('/api/health').then((r) => r.data);
export const testAlert = () => api.post('/api/alerts/test').then((r) => r.data);

// Donors
export const getDonors = (params = {}) => api.get('/api/donors', { params }).then((r) => r.data);
export const createDonor = (d) => api.post('/api/donors', null, { params: d }).then((r) => r.data);
export const getMyRewards = () => api.get('/api/donors/me/rewards').then((r) => r.data);
export const getAdminDonorRewards = () => api.get('/api/admin/donors/rewards').then((r) => r.data);
export const recordDonorDonation = (donorId) =>
  api.post(`/api/admin/donors/${donorId}/donations`).then((r) => r.data);

// Hospital requests
export const getRequests = (params = {}) => api.get('/api/requests', { params }).then((r) => r.data);
export const createRequest = (r) => api.post('/api/requests', null, { params: r }).then((res) => res.data);
export const fulfillRequest = (id, bankId) =>
  api.put(`/api/requests/${id}/fulfill`, null, { params: { bank_id: bankId } }).then((r) => r.data);

export default api;
