import { useState } from 'react';
import { useStore } from '../state/store';
import { accountsAvailable, authAction } from '../storage/account';
import { TextField } from './ui';

export function Account() {
  const { accountEmail, cloudStatus } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!accountsAvailable) return null;

  const run = async (action: Parameters<typeof authAction>[0], done = '') => {
    if (action === 'reset' && !email.trim()) return setNote('Enter your email first.');
    setBusy(true);
    setNote('');
    const error = await authAction(action, email, password);
    setBusy(false);
    setNote(error ?? done);
    if (!error) setPassword('');
  };

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="eyebrow">ACCOUNT</div>
      {accountEmail ? (
        <>
          <h2>Signed in</h2>
          <p className="muted" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{accountEmail} · cloud backup: {cloudStatus}.</p>
          <button className="btn secondary" type="button" style={{ width: '100%' }} disabled={busy} onClick={() => void run('signOut', 'Signed out. Your data stays on this device.')}>SIGN OUT</button>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void run('signIn'); }}>
          <h2>Back up your data</h2>
          <p className="muted" style={{ fontSize: 13 }}>Optional. Sign in to keep a copy in the cloud and get it back on another phone.</p>
          <TextField id="account-email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <TextField id="account-password" label="Password" type="password" autoComplete="current-password" placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn" type="submit" style={{ width: '100%', marginTop: 14 }} disabled={busy}>SIGN IN</button>
          <button className="btn secondary" type="button" style={{ width: '100%', marginTop: 8 }} disabled={busy} onClick={() => void run('signUp')}>CREATE ACCOUNT</button>
          <div style={{ textAlign: 'center', marginTop: 12 }}>
            <button type="button" style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', fontSize: 13 }} disabled={busy} onClick={() => void run('reset', 'If that email has an account, a reset link is on its way.')}>Forgot password?</button>
          </div>
        </form>
      )}
      {note && <div className="hint" role="status" style={{ marginTop: 10 }}>{note}</div>}
    </div>
  );
}
