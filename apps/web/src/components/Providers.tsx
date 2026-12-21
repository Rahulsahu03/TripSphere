'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: 'TRAVELER' | 'PROPERTY_MANAGER' | 'SUPPORT_AGENT' | 'ADMIN';
}

interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role?: 'TRAVELER' | 'PROPERTY_MANAGER';
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
        },
      })
  );

  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await apiRequest<AuthUser>('/auth/profile');
      setUser(data);
    } catch {
      setUser(null);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('ts_access_token');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hasToken = typeof window !== 'undefined' && Boolean(window.localStorage.getItem('ts_access_token'));
    if (hasToken) {
      refreshUser();
    } else {
      setLoading(false);
    }
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<AuthUser> => {
    const { data } = await apiRequest<{ user: AuthUser; accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ts_access_token', data.accessToken);
    }
    setUser(data.user);
    notify(`Welcome back, ${data.user.firstName}!`, 'success');
    return data.user;
  };

  const register = async (payload: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role?: 'TRAVELER' | 'PROPERTY_MANAGER';
  }): Promise<AuthUser> => {
    const { data } = await apiRequest<{ user: AuthUser; accessToken: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ts_access_token', data.accessToken);
    }
    setUser(data.user);
    notify('Account created successfully!', 'success');
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('ts_access_token');
    }
    setUser(null);
    queryClient.clear();
    notify('You have been signed out.', 'info');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser, notify }}>
        {children}
        {/* Toast notification container */}
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-soft border text-sm font-medium transition-all ${
                t.type === 'success'
                  ? 'bg-white border-emerald-200 text-emerald-900'
                  : t.type === 'error'
                  ? 'bg-white border-red-200 text-red-900'
                  : 'bg-navy text-white border-navy-light'
              }`}
            >
              {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              {t.type === 'error' && <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />}
              {t.type === 'info' && <Info className="w-5 h-5 text-coral shrink-0" />}
              <span className="flex-1">{t.message}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="opacity-60 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside Providers');
  return ctx;
}
