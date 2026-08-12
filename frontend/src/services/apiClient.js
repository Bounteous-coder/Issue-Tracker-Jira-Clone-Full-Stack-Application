import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'projectflow.token';
export const USER_STORAGE_KEY = 'projectflow.user';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const apiClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(normalizeError(error));
  }
);

// Normalizes axios errors into the API contract's { message, code, details } shape
// so components never have to reach into error.response.data.error themselves.
function normalizeError(error) {
  if (error.response && error.response.data && error.response.data.error) {
    const apiError = error.response.data.error;
    return {
      message: apiError.message || 'Something went wrong',
      code: apiError.code,
      details: apiError.details,
      status: error.response.status,
    };
  }
  if (error.message === 'Network Error') {
    return { message: 'Cannot reach the server. Please try again later.', status: 0 };
  }
  return { message: error.message || 'Something went wrong', status: error.response?.status };
}

export default apiClient;
