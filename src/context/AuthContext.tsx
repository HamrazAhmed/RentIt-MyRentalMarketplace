import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  getAuthToken,
  refreshAccessToken,
  setAuthToken,
} from '../api/client';
import type { AccountType, ActiveRole, UserDTO, UserRole } from '../../shared/types';

interface AuthContextValue {
  user: UserDTO | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserDTO>;
  register: (payload: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    accountType: AccountType;
    city: string;
  }) => Promise<UserDTO>;
  logout: () => Promise<void>;
  switchRole: (activeRole: ActiveRole) => Promise<UserDTO>;
  enableHosting: () => Promise<UserDTO>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserDTO | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const SESSION_HINT_KEY = 'myrental_has_session';

function setSessionHint(active: boolean): void {
  try {
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage access restrictions in sandboxed iframes
  }
}

function hasSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      // Restore session silently via HttpOnly refresh cookie only if a prior session hint exists
      if (!getAuthToken() && hasSessionHint()) {
        const refreshed = await refreshAccessToken();
        if (refreshed?.user) {
          setUser(refreshed.user as UserDTO);
          return;
        }
        setSessionHint(false);
      }
      if (!getAuthToken()) {
        setUser(null);
        return;
      }
      const data = await apiRequest<{ user: UserDTO | null }>('/api/v1/auth/me');
      setUser(data.user);
      setSessionHint(Boolean(data.user));
    } catch {
      setUser(null);
      setSessionHint(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ user: UserDTO; accessToken: string; token: string }>(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    );
    setAuthToken(data.accessToken || data.token);
    setSessionHint(true);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: {
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      password: string;
      role: UserRole;
      accountType: AccountType;
      city: string;
    }) => {
      const data = await apiRequest<{ user: UserDTO; accessToken: string; token: string }>(
        '/api/v1/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setAuthToken(data.accessToken || data.token);
      setSessionHint(true);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
      setSessionHint(false);
      setUser(null);
    }
  }, []);

  const switchRole = useCallback(async (activeRole: ActiveRole) => {
    const data = await apiRequest<{ user: UserDTO }>('/api/v1/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ activeRole }),
    });
    setUser(data.user);
    return data.user;
  }, []);

  const enableHosting = useCallback(async () => {
    const data = await apiRequest<{ user: UserDTO; accessToken?: string; token?: string }>(
      '/api/v1/auth/enable-hosting',
      { method: 'POST' }
    );
    if (data.accessToken || data.token) {
      setAuthToken(data.accessToken || data.token || null);
    }
    setUser(data.user);
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        switchRole,
        enableHosting,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
