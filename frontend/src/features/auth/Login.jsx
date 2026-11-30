import { useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import Brand from '../../app/Brand';
import { signIn } from '../../shared/api';
import { errorMessage } from '../../shared/format';
import { Notice } from '../../shared/ui';
import { useAuth } from './AuthContext';

const allowDemo = process.env.NODE_ENV === 'development' || process.env.REACT_APP_ENABLE_DEMO_LOGIN === 'true';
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
      setError(errorMessage(failure, 'Could not reach BloodBank Pro. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return <main className="login">
    <aside className="login-intro">
      <Brand />
      <div className="login-intro-content">
        <div className="route-art" aria-hidden="true"><i /><i /><i /><i /></div>
        <h2>Regional<br />blood supply</h2>
        <p>Coordinate inventory, review projected shortages, and plan transfers across the regional network.</p>
      </div>
    </aside>
    <div className="login-main">
      <div className="login-form">
        <h1>Sign in</h1>
        <p>Access your BloodBank Pro workspace.</p>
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
          <p>Select a role to fill in the sign-in form.</p>
          <table>
            <thead><tr><th>Role</th><th>Username</th><th>Password</th></tr></thead>
            <tbody>{demos.map(([label, name, secret]) => <tr key={name}>
              <th scope="row"><button className="button button-small" disabled={busy} type="button"
                onClick={() => { setUsername(name); setPassword(secret); setError(''); }}>{label}</button></th>
              <td><code>{name}</code></td><td><code>{secret}</code></td>
            </tr>)}</tbody>
          </table>
        </section>}
      </div>
    </div>
  </main>;
}
