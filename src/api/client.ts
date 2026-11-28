import axios, { AxiosError } from 'axios';
import type { ApiErrorPayload } from '../types/auth';

const baseURL =
  import.meta.env.VITE_API_URL || 'https://game-suport-backend-prueba.onrender.com';

export const apiClient = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const TOKEN_KEY = 'game_support_token';

export const tokenStorage = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_KEY),
};

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export type SessionEventReason = 'UNAUTHORIZED' | 'SUSPENDED' | 'MAINTENANCE';

let onSessionEvent: ((reason: SessionEventReason, message?: string) => void) | null = null;

export function registerSessionEventHandler(
  handler: ((reason: SessionEventReason, message?: string) => void) | null
) {
  onSessionEvent = handler;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorPayload>) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    const requestUrl = error.config?.url || '';
    const isPlayerVerifyRequest = requestUrl.includes('/players/verify-credentials');

    if (status === 401 && !isPlayerVerifyRequest) {
      tokenStorage.clear();
      onSessionEvent?.('UNAUTHORIZED', detail || 'Sesión expirada o credenciales inválidas.');
    } else if (status === 403 && detail?.toLowerCase().includes('suspended')) {
      tokenStorage.clear();
      onSessionEvent?.('SUSPENDED', detail);
    } else if (status === 503) {
      onSessionEvent?.('MAINTENANCE', detail || 'Sistema en mantenimiento.');
    }

    return Promise.reject(error);
  }
);