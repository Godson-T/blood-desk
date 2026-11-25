import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext(null);
const STORAGE_KEY = 'bloodbank_token';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      // Decode payload only for UI purposes; the backend independently
      // verifies the signature on every request.
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.exp * 1000 < Date.now()) {
        logout();
      } else {
        setUser((prev) => ({ ...prev, role: payload.role, user_id: payload.sub }));
      }
    } catch {
      logout();
    }
    setLoading(false);
  }, [token, logout]);

  const login = (access_token, role, user_id, full_name) => {
    localStorage.setItem(STORAGE_KEY, access_token);
    setToken(access_token);
    setUser({ role, user_id, full_name });
  };

  return (
    <AuthContext.Provider value={{ token, user, loading, login, logout, role: user?.role }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
