import React, { useState } from 'react';
import { Droplet } from 'lucide-react';
import { login as loginRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';

const DEMO_USERS = [
  { username: 'admin', password: 'admin123', role: 'admin', hint: 'System Admin \u2014 full access' },
  { username: 'hospital1', password: 'hospital123', role: 'hospital', hint: 'Hospital \u2014 request blood' },
  { username: 'bank1', password: 'bank123', role: 'bloodbank', hint: 'Blood Bank \u2014 manage inventory' },
  { username: 'donor1', password: 'donor123', role: 'donor', hint: 'Donor \u2014 register & history' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await loginRequest(username, password);
      login(data.access_token, data.role, data.user_id, data.full_name);
    } catch (err) {
      setError('Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = (u) => {
    setUsername(u.username);
    setPassword(u.password);
    setError('');
  };

  return (
    <div className="login-screen">
      <div className="login-bg-atmosphere" aria-hidden="true" />
      <div className="login-box card">
        <div className="login-header">
          <Droplet className="login-mark" aria-hidden="true" />
          <h1>BloodBank Pro</h1>
          <p>Intelligent inventory & redistribution system</p>
        </div>

        {error && <div className="alert-banner alert-critical" role="alert">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Signing in\u2026' : 'Sign In'}
          </button>
        </form>

        <div className="login-demo">
          <p className="login-demo-label">Quick Login (Demo)</p>
          <div className="login-demo-grid">
            {DEMO_USERS.map((u) => (
              <button
                key={u.username}
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => quickLogin(u)}
                title={u.hint}
              >
                {u.username} <span className="login-demo-role">({u.role})</span>
              </button>
            ))}
          </div>
          <p className="login-demo-hint">Passwords: admin123 / hospital123 / bank123 / donor123</p>
        </div>
      </div>
    </div>
  );
}
