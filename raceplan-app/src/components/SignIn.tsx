import { useState } from 'react';
import { authAction } from '../storage/account';
import { Field, TextField } from './ui';

/** Shown instead of the app until someone is signed in. */
export function SignIn({ checking }: { checking: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

  const run = async (action: 'signIn' | 'signUp' | 'reset', done = '') => {
    if (action === 'reset' && !email.trim()) return setNote('Enter your email first.');
    setBusy(true);
    setNote('');
    const error = await authAction(action, email, password);
    setBusy(false);
    setNote(error ?? done);
  };

  return (
    <div className="shell" style={{ maxWidth: 440 }}>
      <div className="brand" style={{ textAlign: 'center', margin: '36px 0 22px' }}>
        RACE<span>PLAN</span>
      </div>
      {checking ? (
        <div className="hint" role="status" style={{ textAlign: 'center' }}>Loading…</div>
      ) : (
        <form className="card" onSubmit={(e) => { e.preventDefault(); void run('signIn'); }}>
          <div className="eyebrow">WELCOME</div>
          <h2>Sign in to RACEPLAN</h2>
          <TextField id="account-email" label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label="Password" htmlFor="account-password">
            <div className="password-box">
              <input id="account-password" type={visible ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false} placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                  {visible && <path d="M3 3l18 18" />}
                </svg>
              </button>
            </div>
          </Field>
          <button className="btn" type="submit" style={{ width: '100%', marginTop: 14 }} disabled={busy}>SIGN IN</button>
          <button className="btn secondary" type="button" style={{ width: '100%', marginTop: 8 }} disabled={busy} onClick={() => void run('signUp')}>CREATE ACCOUNT</button>
          <div style={{ textAlign: 'center', marginTop: 12 }}>
            <button type="button" style={{ background: 'none', border: 0, color: 'inherit', textDecoration: 'underline', fontSize: 13 }} disabled={busy} onClick={() => void run('reset', 'If that email has an account, a reset link is on its way.')}>Forgot password?</button>
          </div>
          {note && <div className="hint" role="status" style={{ marginTop: 10 }}>{note}</div>}
        </form>
      )}
    </div>
  );
}
