import axios from 'axios';

export const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
export const TOKEN_KEY = 'bloodbank_token';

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
export const getRegionalInventory = () => get('/api/inventory/regional');
export const getMyProfile = () => get('/api/donors/me');
export const getAdminDonors = () => get('/api/admin/donors');
export const getRequests = (params) => get('/api/requests', params);

export const createDonor = (params) => api.post('/api/donors', null, { params }).then(({ data }) => data);
export const recordDonorDonation = (id) =>
  api.post(`/api/admin/donors/${id}/donations`).then(({ data }) => data);
export const createRequest = (params) => api.post('/api/requests', null, { params }).then(({ data }) => data);
export const fulfillRequest = (id, bankId) =>
  api.put(`/api/requests/${id}/fulfill`, null, { params: { bank_id: bankId } }).then(({ data }) => data);
