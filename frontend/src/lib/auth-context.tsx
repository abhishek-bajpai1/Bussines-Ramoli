'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { apiFetch } from './api';
import { getFirebaseAuth, initFirebaseAnalytics } from './firebase';
import { PortalConfig, UserProfile } from './types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  config: PortalConfig | null;
  refreshUser: () => Promise<void>;
  setUser: (user: UserProfile | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<PortalConfig | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    initFirebaseAnalytics();
    apiFetch<PortalConfig>('/api/config/constitutions')
      .then(setConfig)
      .catch(() => null);
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await Promise.allSettled([
        signOut(getFirebaseAuth()),
        apiFetch('/api/auth/logout', { method: 'POST' }),
      ]);
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, config, refreshUser, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
