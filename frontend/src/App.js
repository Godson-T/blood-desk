import React from 'react';
import { Droplet } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import AuthenticatedApp from './AuthenticatedApp';
import './styles/App.css';

function App() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="login-screen">
        <div className="login-box card" style={{ textAlign: 'center' }}>
          <Droplet className="login-mark" aria-hidden="true" />
          <h1>BloodBank Pro</h1>
          <p>Loading…</p>
        </div>
      </div>
    );
  }

  return token ? <AuthenticatedApp /> : <LoginPage />;
}

export default function RootApp() {
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
}
