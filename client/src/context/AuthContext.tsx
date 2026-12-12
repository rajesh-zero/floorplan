import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { UserAccount } from '../types/floor';

interface AuthContextValue {
  user: UserAccount | null;
  loading: boolean;
  allowRegistration: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserAccount>;
  register: (name: string, email: string, password: string) => Promise<UserAccount>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowRegistration, setAllowRegistration] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const cfg = await api.getAuthConfig().catch(() => ({ allowRegistration: true }));
      setAllowRegistration(cfg.allowRegistration);
      const res = await api.getMe();
      setUser(res.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    setUser(res.user);
    return res.user;
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await api.register(name, email, password);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, allowRegistration, refreshUser, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
