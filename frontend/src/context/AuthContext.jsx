import React, { createContext, useCallback, useMemo, useState } from 'react';
import * as authApi from '../services/authApi.js';
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../services/apiClient.js';

export const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredUser());
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  const persist = useCallback((nextUser, nextToken) => {
    setUser(nextUser);
    setToken(nextToken);
    if (nextToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }, []);

  const login = useCallback(
    async (credentials) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const data = await authApi.login(credentials);
        persist(data.user, data.token);
        return data.user;
      } catch (err) {
        setAuthError(err.message);
        throw err;
      } finally {
        setAuthLoading(false);
      }
    },
    [persist]
  );

  const register = useCallback(
    async (payload) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const data = await authApi.register(payload);
        persist(data.user, data.token);
        return data.user;
      } catch (err) {
        setAuthError(err.message);
        throw err;
      } finally {
        setAuthLoading(false);
      }
    },
    [persist]
  );

  const logout = useCallback(() => {
    authApi.logout().catch(() => {
      /* stateless JWT — client-side discard is what matters */
    });
    persist(null, null);
  }, [persist]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token),
      authLoading,
      authError,
      login,
      register,
      logout,
    }),
    [user, token, authLoading, authError, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
