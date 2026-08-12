import apiClient from './apiClient.js';

export function register({ email, password, name }) {
  return apiClient.post('/auth/register', { email, password, name }).then((res) => res.data);
}

export function login({ email, password }) {
  return apiClient.post('/auth/login', { email, password }).then((res) => res.data);
}

export function logout() {
  return apiClient.post('/auth/logout').then((res) => res.data);
}

export function me() {
  return apiClient.get('/auth/me').then((res) => res.data);
}
