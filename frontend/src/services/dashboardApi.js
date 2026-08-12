import apiClient from './apiClient.js';

export function getDashboard() {
  return apiClient.get('/dashboard').then((res) => res.data);
}
