import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../lib/apiClient';
export { getDefaultRouteForRoles, canAccessRoute } from '../lib/routes';

const AuthContext = createContext(null);

export const SEEDED_ACCOUNTS = [
  { role: 'BED_MANAGER', label: 'Bed Manager', name: 'Bob Manager', email: 'bedmanager@metro.org' },
  { role: 'FRONT_DESK', label: 'Front Desk', name: 'Frank Desk', email: 'frontdesk@metro.org' },
  { role: 'NURSE', label: 'Ward Nurse', name: 'Nancy Nurse', email: 'nurse@metro.org' },
  { role: 'DOCTOR', label: 'Physician', name: 'Dr. Gregory House', email: 'doctor@metro.org' },
  { role: 'HOSPITAL_ADMIN', label: 'Hospital Admin', name: 'Alice Administrator', email: 'admin@metro.org' },
  { role: 'CITY_VIEWER', label: 'City Viewer', name: 'Claire CityViewer', email: 'cityviewer@metro.gov' },
];

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('auth_token'));
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('auth_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [isBootstrapping, setIsBootstrapping] = useState(() => Boolean(localStorage.getItem('auth_token')));

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;
    async function verifySession() {
      if (!token) {
        setIsBootstrapping(false);
        return;
      }
      try {
        const res = await api.auth.me();
        if (!cancelled && res?.user) {
          setUser(res.user);
          localStorage.setItem('auth_user', JSON.stringify(res.user));
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setIsBootstrapping(false);
        }
      }
    }
    verifySession();
    return () => {
      cancelled = true;
    };
  }, [token, clearSession]);

  const login = async (email, password) => {
    const res = await api.auth.login(email, password);
    localStorage.setItem('auth_token', res.token);
    localStorage.setItem('auth_user', JSON.stringify(res.user));
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      if (token) {
        await api.auth.logout();
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      clearSession();
    }
  };

  const roles = user?.roles || [];
  const hasRole = useCallback(
    (...allowed) => roles.some((r) => allowed.includes(r)),
    [roles]
  );

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        roles,
        hasRole,
        login,
        logout,
        isBootstrapping,
        isAuthenticated: Boolean(token && user),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
