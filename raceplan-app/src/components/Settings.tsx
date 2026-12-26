import { Account } from './Account';
import { useStore } from '../state/store';
import { Card, Eyebrow, Notice } from './ui';

export function Settings() {
  const { theme, setTheme, themeStatus, training, setTraining, trainingStatus, setPage, storageMode, accountEmail } = useStore();
  const idb = typeof indexedDB !== 'undefined';
  return (
    <section className="page active">
      <div className="overview-heading">
        <div>
          <div className="eyebrow">APP PREFERENCES</div>
          <h1 className="overview-title">Settings</h1>
          <p className="muted">Manage your training context and connected platforms.</p>
        </div>
        <button className="btn secondary small" type="button" onClick={() => setPage('overview')}>BACK TO OVERVIEW</button>
      </div>

      <Account />
      <Card className="theme-settings-card">
        <Eyebrow>APPEARANCE</Eyebrow>
        <h2>Choose your RACEPLAN theme</h2>
        <p className="muted">One performance platform. Two visual editions. Change your theme anytime.</p>
        <div className="theme-options">
          <button type="button" className={`theme-choice ${theme === 'journal' ? 'active' : ''}`} onClick={() => setTheme('journal')}>
            <span className="theme-swatch journal-swatch" />
            <span><b>Journal Edition</b><small>Light · Natural · Editorial</small></span>
            <span className="theme-check">✓</span>
          </button>
          <button type="button" className={`theme-choice ${theme === 'field' ? 'active' : ''}`} onClick={() => setTheme('field')}>
            <span className="theme-swatch field-swatch" />
            <span><b>Field Edition</b><small>Dark · Focused · Athletic</small></span>
            <span className="theme-check">✓</span>
          </button>
        </div>
        <div className="hint">{themeStatus}</div>
      </Card>

      <Card>
        <Eyebrow>TRAINING CONTEXT</Eyebrow>
        <h2>Current training block</h2>
        <p className="muted">Set the phase you are currently working through. RACEPLAN will show this on Overview alongside recent training evidence.</p>
        <div className="field">
          <label htmlFor="trainingBlockSetting">Training phase</label>
          <select id="trainingBlockSetting" value={training.phase} onChange={(e) => setTraining({ phase: e.target.value })}>
            <option value="">Select training phase</option>
            <option value="Base">Base building</option>
            <option value="Build">Build</option>
            <option value="Specific preparation">Race-specific preparation</option>
            <option value="Peak">Peak</option>
            <option value="Taper">Taper</option>
            <option value="Recovery">Recovery</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="trainingBlockRace">Target race / block note (optional)</label>
          <input id="trainingBlockRace" type="text" maxLength={80} placeholder="e.g. LAGONG30 preparation" defaultValue={training.note} onBlur={(e) => setTraining({ note: e.target.value })} />
        </div>
        <div className="hint">{trainingStatus}</div>
      </Card>

      <Card>
        <Eyebrow>CONNECTED PLATFORMS</Eyebrow>
        <h2>Wearable and training accounts</h2>
        <p className="muted">
          Connect each platform once. RACEPLAN should retain authorisation and show connection status here. Reconnection is only needed if access expires or is revoked.
        </p>
        <div className="grid">
          <div className="metric"><b>STRAVA</b><div className="hint">Not connected. Account authorisation is not configured in this build.</div><span className="pill">Integration pending</span></div>
          <div className="metric"><b>SUUNTO</b><div className="hint">Not connected. Suunto Partner Programme access and API implementation are required.</div><span className="pill">Integration pending</span></div>
        </div>
        <Notice>
          This build does not perform live Strava or Suunto authorisation. These panels are the agreed location for one-time setup once integrations are approved and implemented.
        </Notice>
      </Card>

      <Card>
        <Eyebrow>DATA &amp; PRIVACY</Eyebrow>
        <h2>Your training data</h2>
        <p className="muted">
          This prototype stores activity history and fuel preferences locally in your browser on this device. {accountEmail ? 'A copy is also kept in your cloud account.' : 'Nothing is sent to the cloud unless you sign in.'}
        </p>
        <div className="hint">
          {idb ? 'IndexedDB is available. Activity history is stored locally on this device.' : 'IndexedDB is unavailable. Export backups regularly and avoid clearing browser data.'} Last storage
          source: {storageMode}.
        </div>
      </Card>
    </section>
  );
}
