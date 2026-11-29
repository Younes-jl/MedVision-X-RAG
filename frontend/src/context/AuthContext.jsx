import { createContext, useContext, useEffect, useState } from 'react';
import { apiClient, TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  });
  const [initializing, setInitializing] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  useEffect(() => {
    let active = true;
    async function verifySession() {
      if (!token) {
        if (active) setInitializing(false);
        return;
      }
      try {
        const { data } = await apiClient.get('/api/auth/me');
        if (active) {
          setUser(data);
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data));
        }
      } catch {
        if (active) {
          setToken(null);
          setUser(null);
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          localStorage.removeItem(USER_STORAGE_KEY);
        }
      } finally {
        if (active) setInitializing(false);
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, [token]);

  async function login(username, password) {
    const { data } = await apiClient.post('/api/auth/login', { username, password });
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }

  const role = user?.role;
  const isPatient = role === 'PATIENT';
  const isAdmin = role === 'ADMIN';
  const isStaff = Boolean(user && !isPatient);
  const canCreatePatientAccount = ['ADMIN', 'DOCTOR', 'RADIOLOGIST'].includes(role);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        initializing,
        isAuthenticated: Boolean(token && user),
        isAdmin,
        isPatient,
        isStaff,
        canCreatePatientAccount,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé dans AuthProvider');
  }
  return ctx;
}
