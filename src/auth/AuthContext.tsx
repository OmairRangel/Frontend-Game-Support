import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AxiosError } from 'axios';
import { apiClient, registerSessionEventHandler, tokenStorage } from '../api/client';
import type { ApiErrorPayload, AuthUser, LoginResponse } from '../types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  notice: { type: 'error' | 'warning'; message: string } | null;
  clearNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notice, setNotice] = useState<{ type: 'error' | 'warning'; message: string } | null>(null);

  const clearNotice = useCallback(() => setNotice(null), []);

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const token = tokenStorage.get();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const { data } = await apiClient.get<AuthUser>('/auth/me');
      setUser(data);
      return data;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    registerSessionEventHandler((reason, message) => {
      if (reason === 'SUSPENDED') {
        setUser(null);
        setNotice({ type: 'error', message: message || 'Account is suspended. Login denied.' });
      } else if (reason === 'MAINTENANCE') {
        setNotice({ type: 'warning', message: message || 'El sistema está en mantenimiento.' });
      } else if (reason === 'UNAUTHORIZED') {
        setUser(null);
      }
    });
    return () => registerSessionEventHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setNotice(null);
    try {
      const { data } = await apiClient.post<LoginResponse>('/auth/login', {
        email,
        password,
      });
      tokenStorage.set(data.access_token);
      setUser(data.user);
    } catch (err) {
      const axiosErr = err as AxiosError<ApiErrorPayload>;
      const status = axiosErr.response?.status;
      const rawDetail = axiosErr.response?.data?.detail;

      const detailText = Array.isArray(rawDetail)
        ? rawDetail.map((item) => item?.msg || 'Dato inválido').join(' | ')
        : typeof rawDetail === 'string'
        ? rawDetail
        : null;

      if (!axiosErr.response) {
        setNotice({
          type: 'error',
          message:
            'No se pudo conectar con el servidor en Render (verifica CORS o si el servicio está iniciando).',
        });
      } else if (status === 403) {
        setNotice({ type: 'error', message: detailText || 'Account is suspended. Login denied.' });
      } else if (status === 503) {
        setNotice({ type: 'warning', message: detailText || 'Sistema en mantenimiento.' });
      } else {
        setNotice({
          type: 'error',
          message: detailText || 'Correo o contraseña incorrectos.',
        });
      }
      throw err;
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, notice, clearNotice, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}