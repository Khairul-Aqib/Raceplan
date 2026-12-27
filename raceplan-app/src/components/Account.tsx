import { useState, type FormEvent } from 'react';
import { useStore } from '../state/store';
import { TextField } from './ui';
import { authAction, deleteAccount } from '../storage/account';

export function Account() {
  const { accountEmail, cloudStatus } = useStore();
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (!accountEmail) return null;

  const cancel = () => { setConfirming(false); setPassword(''); setProblem(''); };
  const remove = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem((await deleteAccount(password)) ?? '');
    setBusy(false);
  };

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="eyebrow">ACCOUNT</div>
      <h2>Signed in</h2>
      <p className="muted" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{accountEmail} · cloud backup: {cloudStatus}.</p>
      <button className="btn secondary" type="button" style={{ width: '100%' }} onClick={() => void authAction('signOut').then((error) => setNote(error ?? ''))}>SIGN OUT</button>
      {note && <div className="hint" role="status" style={{ marginTop: 10 }}>{note}</div>}
      {confirming ? (
        <form className="delete-confirm" onSubmit={(e) => void remove(e)}>
          <h3>Delete your account?</h3>
          <p className="muted">This removes your account, the cloud backup and the data on this phone: races, activities and profile. It cannot be undone.</p>
          <TextField id="deletePassword" label="Enter your password to confirm" type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          {problem && <div className="notice" role="alert" style={{ marginBottom: 12 }}>{problem}</div>}
          <button className="btn danger" type="submit" disabled={busy || !password}>{busy ? 'DELETING…' : 'DELETE EVERYTHING'}</button>
          <button className="btn secondary" type="button" disabled={busy} onClick={cancel}>CANCEL</button>
        </form>
      ) : (
        <button className="delete-link" type="button" onClick={() => setConfirming(true)}>Delete account</button>
      )}
    </div>
  );
}
