import axios from 'axios';

const TOKEN_STORAGE_KEY = 'medvision_token';
const USER_STORAGE_KEY = 'medvision_user';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 30000,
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
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    if (status === 401 && !url.includes('/api/auth/login')) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'Une erreur est survenue') {
  const data = err?.response?.data;
  if (data?.validationErrors && Object.keys(data.validationErrors).length > 0) {
    return Object.entries(data.validationErrors)
      .map(([field, msg]) => `${field}: ${msg}`)
      .join(' · ');
  }
  return data?.message || data?.detail || err?.message || fallback;
}

export { TOKEN_STORAGE_KEY, USER_STORAGE_KEY };
