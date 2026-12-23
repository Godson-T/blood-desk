import { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import NetworkScene from './NetworkScene';
import Brand from '../../app/Brand';
import { signIn } from '../../shared/api';
import { errorMessage } from '../../shared/format';
import { Notice } from '../../shared/ui';
import { useAuth } from './AuthContext';

const allowDemo = ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname) ||
  process.env.REACT_APP_ENABLE_DEMO_LOGIN === 'true';
const demos = allowDemo ? [
  ['Administrator', 'admin', 'admin123'], ['Blood bank', 'bank1', 'bank123'],
  ['Hospital', 'hospital1', 'hospital123'], ['Donor', 'donor1', 'donor123'],
] : [];

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      login(await signIn(username.trim(), password));
    } catch (failure) {
      setError(errorMessage(failure, 'Could not reach The Blood Desk. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return <main className="login">
    <aside className="login-intro">
      <Brand />
      <div className="login-intro-content">
        <h2>Regional blood<br />supply network</h2>
        <p>Track supply, request blood and coordinate transfers across facilities.</p>
        <NetworkScene />
      </div>
    </aside>
    <div className="login-main">
      <div className="login-form">
        <h1>Sign in</h1>
        <p>Enter your workspace credentials to continue.</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <form className="form-layout" onSubmit={submit}>
          <label className="field"><span>Username</span>
            <input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
          </label>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="password-field">
              <input id="password" autoComplete="current-password" type={visible ? 'text' : 'password'} value={password}
                onChange={(event) => setPassword(event.target.value)} required />
              <button className="icon-button" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <button className="button button-primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<ArrowRight size={18} aria-hidden="true" /></button>
        </form>
        {demos.length > 0 && <section className="demo-access" aria-labelledby="demo-heading">
          <h2 id="demo-heading">Demo credentials</h2>
          <p>For the operations dashboard, choose <strong>Administrator</strong> below, then select <strong>Sign in</strong>.</p>
          <div className="demo-grid">
            {demos.map(([label, name, secret]) => <button key={name} className="demo-role" disabled={busy} type="button" aria-label={label} aria-describedby={name} aria-pressed={username === name && password === secret}
                onClick={() => { setUsername(name); setPassword(secret); setError(''); }}>
              <strong>{label}<ArrowRight size={14} aria-hidden="true" /></strong>
              <span id={name}><span className="sr-only">Username </span>{name}</span>
              <span><span className="sr-only">Password </span>{secret}</span>
            </button>)}
          </div>
        </section>}
      </div>
    </div>
  </main>;
}
