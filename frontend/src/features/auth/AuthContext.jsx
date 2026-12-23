import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { me, TOKEN_KEY } from '../../shared/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    let timer;
    try {
      const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const remaining = JSON.parse(atob(body)).exp * 1000 - Date.now();
      if (!Number.isFinite(remaining) || remaining <= 0) {
        logout();
        return;
      }
      timer = setTimeout(logout, remaining);
      me().then((profile) => {
        if (active) setUser(profile);
      }).catch((error) => {
        if (active && error.response?.status === 401) logout();
      }).finally(() => {
        if (active) setLoading(false);
      });
    } catch {
      logout();
    }

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, logout]);

  const login = ({ access_token, role, user_id, full_name, blood_bank_id, hospital_id, read_only }) => {
    localStorage.setItem(TOKEN_KEY, access_token);
    setUser({ role, id: user_id, full_name, blood_bank_id, hospital_id, read_only });
    setToken(access_token);
  };

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
