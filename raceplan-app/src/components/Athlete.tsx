import { useRef, useState } from 'react';
import { fmtDurationSeconds } from '../domain/time';
import type { Activity } from '../domain/types';
import { useStore } from '../state/store';
import { useAssessment } from '../state/selectors';
import { Card, Eyebrow, Notice, SelectField, TextField } from './ui';

function FitAudit({ a }: { a: Activity }) {
  const q = a.timestampAudit;
  if (!q || a.type !== 'fit') return null;
  const t = (v: number | null) => (v != null && Number.isFinite(v) ? new Date(v).toLocaleString() : 'Unavailable');
  const bins = Object.entries(q.hrDistribution || {}).filter(([, v]) => v > 0);
  const delta = q.sessionDurationDeltaSeconds;
  return (
    <details style={{ marginTop: 10, padding: 10, border: '1px solid var(--line)', borderRadius: 12 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700, color: 'var(--lime)' }}>VIEW FIT VALIDATION DETAILS</summary>
      <div className="hint" style={{ marginTop: 10 }}>
        <b>Timestamp coverage</b><br />First: {t(q.firstTimestamp)}<br />Last: {t(q.lastTimestamp)}<br />
        Timestamp span: {q.timestampSpanSeconds === null ? 'Unavailable' : fmtDurationSeconds(q.timestampSpanSeconds)}<br />
        Session duration difference: {delta === null ? 'Not available' : delta.toFixed(3) + ' seconds'}
      </div>
      <div className="hint" style={{ marginTop: 10 }}>
        <b>Heart-rate checks</b><br />Minimum: {q.minHr === null ? '--' : Math.round(q.minHr) + ' bpm'}<br />
        Average: {a.avgHr === null ? '--' : a.avgHr.toFixed(1) + ' bpm'}<br />
        Maximum: {q.maxHr === null ? '--' : Math.round(q.maxHr) + ' bpm'}<br />
        Valid HR samples: {q.validHr}<br />Records without HR: {q.missingHr}<br />Maximum HR gap: {q.maxHrGapSeconds.toFixed(1)} seconds
      </div>
      <div className="hint" style={{ marginTop: 10 }}>
        <b>HR distribution, 10 bpm bands</b>
        {bins.length ? bins.map(([k, v]) => <div className="row" key={k} style={{ justifyContent: 'space-between', fontSize: 11 }}><span>{k} bpm</span><b>{v} samples</b></div>) : <div className="muted">No valid HR samples.</div>}
      </div>
      <div className="hint" style={{ marginTop: 10 }}>
        <b>Integrity</b><br />Records: {q.recordCount}<br />Timestamped: {q.timestamped}<br />Missing timestamps: {q.missingTimestamps}<br />
        Duplicate timestamps: {q.duplicateTimestamps}<br />Out of order: {q.outOfOrder}<br />GPS points: {q.gpsPoints}
      </div>
    </details>
  );
}

function ActivityList() {
  const activities = useStore((s) => s.activities);
  if (!activities.length) return <div className="muted" style={{ fontSize: 11 }}>No historical activities uploaded yet.</div>;
  return (
    <>
      {activities.map((a, i) => {
        const warnings = a.warnings || [];
        const audit = a.timestampAudit;
        const detail =
          `${a.sessionCategory || 'Activity'}${a.sportName ? ' · ' + a.sportName : ''} · ${String(a.type || 'activity').toUpperCase()} file · ${a.points || 0} GPS points · ` +
          `${a.elevationCoverage > 0 ? Math.round(a.elevationCoverage * 100) + '% elevation coverage' : 'No elevation'} · ${a.quality || 'Quality not assessed'}` +
          (audit ? ` · Time checks: ${audit.timestamped}/${audit.recordCount} timestamps, ${audit.duplicateTimestamps} duplicates, ${audit.outOfOrder} out of order, ${audit.missingTimestamps} missing, max HR gap ${audit.maxHrGapSeconds.toFixed(1)}s` : '') +
          (warnings.length ? ' · ' + warnings.join('; ') : '') +
          (a.fingerprint ? ' · File ID ' + a.fingerprint.slice(-8) : '');
        return (
          <div className="activity" key={a.fingerprint || i}>
            <div>
              <b>{a.name || 'Imported activity'}</b>
              <small>
                {a.activityDate || 'Date unavailable'} · {(Number(a.distance) || 0).toFixed(1)} km · +{Math.round(a.gain || 0)} m ·{' '}
                {a.avgHr ? Math.round(a.avgHr) + ' bpm avg HR' : 'No HR data'} · {a.maxHr ? Math.round(a.maxHr) + ' bpm max HR' : 'Max HR unavailable'} ·{' '}
                {a.hrSamples || 0} HR samples · {a.duration ? fmtDurationSeconds(a.duration) : 'Duration unavailable'}
                <br /><small>{detail}</small>
              </small>
              <FitAudit a={a} />
            </div>
            <span className={`pill ${a.courseLike ? 'lime' : ''}`}>{a.courseLike ? 'Possible course match' : String(a.type).toUpperCase()}</span>
          </div>
        );
      })}
    </>
  );
}

function Assessment() {
  const a = useAssessment();
  const profile = useStore((s) => s.profile);
  if (!a) {
    return (
      <div className="card" style={{ marginTop: 14 }}>
        <Eyebrow>ATHLETE DATA READINESS</Eyebrow>
        <h3 style={{ marginTop: 7 }}>Awaiting assessment</h3>
        <div className="hint">Upload identified running activities and complete your profile to review running evidence quality.</div>
      </div>
    );
  }
  void profile;
  return (
    <>
      <div className="notice">
        <b>{a.level} running assessment.</b> {a.activityCount} identified running activities reviewed, {a.recentCount} within 8 weeks, {a.hrActivityCount} with usable HR data. Longest uploaded activity: {a.longestKm.toFixed(1)} km.{' '}
        {a.meanSessionHr ? `Mean of activity average-HR values: ${a.meanSessionHr} bpm.` : 'No reliable HR summary available.'} Latest dated activity: {a.latestDate}. This is a data summary, not a validated fitness score or race prediction.
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <Eyebrow>ATHLETE PROFILE SUMMARY</Eyebrow>
        <h3 style={{ margin: '7px 0' }}>{a.level} assessment</h3>
        <div className="metrics">
          <div className="metric"><strong>{a.activityCount}</strong><span>RUNNING ACTIVITIES</span></div>
          <div className="metric"><strong>{a.recentCount}</strong><span>RECENT · 8 WEEKS</span></div>
          <div className="metric"><strong>{a.hrActivityCount}</strong><span>WITH HR DATA</span></div>
          <div className="metric"><strong>{a.sessionTypes}</strong><span>SESSION TYPES</span></div>
        </div>
        <p className="hint">{a.longestKm.toFixed(1)} km longest uploaded activity{a.meanSessionHr ? ` · ${a.meanSessionHr} bpm mean of session average HR` : ''}. This describes training evidence, not a fitness score.</p>
        <div style={{ marginTop: 12 }}>
          <b style={{ fontSize: 12 }}>What RACEPLAN understands</b>
          <ul style={{ paddingLeft: 18, fontSize: 12, color: 'var(--muted)' }}>
            <li>{a.recentCount >= 3 ? 'Several recent activities provide an initial training snapshot.' : 'Recent activity history is still limited.'}</li>
            <li>{a.hrActivityCount >= 3 ? 'Heart-rate samples are available across multiple sessions.' : 'More HR-recorded sessions would strengthen HR-response analysis.'}</li>
            <li>{a.climbingActivities >= 2 ? 'Some running activities include elevation gain, but this is preliminary climbing evidence.' : 'Climbing ability needs more suitable hill or trail evidence.'}</li>
            <li>Descending ability and long-race fatigue are not established yet.</li>
          </ul>
        </div>
        {a.gaps.length ? (
          <div style={{ marginTop: 12 }}>
            <b style={{ fontSize: 12 }}>What would improve the assessment</b>
            <ul style={{ paddingLeft: 18, fontSize: 12, color: 'var(--muted)' }}>{a.gaps.slice(0, 3).map((g) => <li key={g}>{g}</li>)}</ul>
          </div>
        ) : null}
        <details style={{ marginTop: 16, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 13, color: 'var(--lime)', padding: '6px 0' }}>How RACEPLAN assessed you · technical details</summary>
          <div style={{ paddingTop: 12 }}>
            <div className="hint">Evidence inventory. No composite fitness or readiness score is calculated.</div>
            <div className="hint" style={{ marginTop: 8 }}>Identified running activities: {a.activityCount} · Recent running: {a.recentCount} · Running with HR: {a.hrActivityCount} · Running session types: {a.sessionTypes}</div>
            <div className="hint">Other imported activities: {a.totalImported - a.activityCount}. Their HR data is retained separately and is not used as running pace or climbing evidence.</div>
            <div className="hint">{a.gaps.length ? a.gaps.join(' ') : 'Core activity-history checks passed.'}</div>
          </div>
        </details>
        <details style={{ marginTop: 12, border: '1px solid var(--line)', borderRadius: 14, padding: '0 12px' }}>
          <summary style={{ cursor: 'pointer', padding: '14px 2px', fontSize: 13, fontWeight: 700, color: 'var(--lime)' }}>View supporting evidence</summary>
          <div style={{ paddingBottom: 14 }}>
            <div style={{ fontSize: 11, color: 'var(--muted)', margin: '0 0 10px' }}>A concise view of the information behind this assessment.</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {a.evidence.map((r) => (
                <div key={r.label} style={{ background: 'var(--panel2,var(--card))', border: '1px solid var(--line)', borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 5 }}>{r.label}</div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{r.value}</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 5 }}>{r.confidence} confidence</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
              {a.hrDistribution ? (
                <>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>Observed heart-rate distribution</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', margin: '4px 0 9px' }}>{a.hrDistribution.total.toLocaleString()} timestamped samples · {a.hrDistribution.range} bpm observed · descriptive only, not HR zones</div>
                  <div style={{ display: 'grid', gap: 7 }}>
                    {a.hrDistribution.bins.map((b) => (
                      <div key={b.label} style={{ display: 'grid', gridTemplateColumns: '54px 1fr 34px', gap: 7, alignItems: 'center', fontSize: 10 }}>
                        <span>{b.label}</span>
                        <div style={{ height: 7, borderRadius: 9, background: 'var(--panel2,var(--card))', overflow: 'hidden' }}><i style={{ display: 'block', width: b.pct + '%', height: '100%', background: 'var(--lime)', borderRadius: 9 }} /></div>
                        <span style={{ textAlign: 'right' }}>{b.pct}%</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Heart-rate distribution: insufficient timestamped samples. RACEPLAN needs at least 30 valid samples to show a descriptive profile.</div>
              )}
            </div>
            <div style={{ marginTop: 14, fontSize: 12, fontWeight: 700 }}>Activities reviewed</div>
            <div style={{ display: 'grid', gap: 7, marginTop: 8 }}>
              {a.reviewed.map((r, i) => (
                <div key={r.fingerprint || i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', background: 'var(--panel2,var(--card))', border: '1px solid var(--line)', borderRadius: 10, padding: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 650, overflowWrap: 'anywhere' }}>{r.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 3 }}>{r.activityDate || 'Date unavailable'} · {r.hrSamples || 0} HR samples · {r.avgHr ? Math.round(r.avgHr) + ' bpm average HR' : 'average HR unavailable'}</div>
                  </div>
                  <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{r.distance.toFixed(1)} km</div>
                    <div style={{ fontSize: 10, color: 'var(--muted)' }}>{r.avgHr ? Math.round(r.avgHr) + ' bpm' : 'HR unavailable'}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </details>
      </div>
    </>
  );
}

export function Athlete() {
  const { profile, setProfile, fuel, setFuel, fuelStatus, importStatus, importFiles, clearHistory, prepareBackup, restoreBackup, backupText, backupStatus } = useStore();
  const picker = useRef<HTMLInputElement>(null);
  const restorePicker = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState(0);
  const [manualOpen, setManualOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const doImport = async () => {
    const files = Array.from(picker.current?.files ?? []);
    if (!files.length) return importFiles([]);
    setBusy(true);
    try {
      await importFiles(files);
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = '';
      setSelected(0);
    }
  };

  const download = () => {
    const text = backupText || prepareBackup();
    if (!text) return;
    setManualOpen(true);
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'RACEPLAN_activity_history_backup_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const saveToPhone = async () => {
    const text = backupText || prepareBackup();
    if (!text) return;
    const name = 'RACEPLAN_Activity_Backup_' + new Date().toISOString().slice(0, 10) + '.json';
    const file = new File([text], name, { type: 'application/json' });
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'RACEPLAN activity backup' });
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
    }
    download();
  };

  const selectText = () => {
    if (!backupText && !prepareBackup()) return;
    requestAnimationFrame(() => {
      const f = textRef.current;
      if (f) {
        f.focus();
        f.select();
      }
    });
  };

  return (
    <section className="page active">
      <Card>
        <Eyebrow>STAGE 01 · LEARN</Eyebrow>
        <h2>Athlete profile</h2>
        <div className="row">
          <TextField label="Runner name / display name" value={profile.runnerName} onChange={(e) => setProfile({ runnerName: e.target.value })} />
          <TextField label="Age (optional)" type="number" min={16} max={100} placeholder="e.g. 42" value={profile.age} onChange={(e) => setProfile({ age: e.target.value })} />
        </div>
        <div className="row">
          <TextField label="Weight (kg), optional" type="number" min={35} max={200} step=".1" placeholder="e.g. 68" value={profile.weight} onChange={(e) => setProfile({ weight: e.target.value })} />
          <TextField label="Weekly running volume (km)" type="number" min={0} max={400} placeholder="e.g. 45" value={profile.weekly} onChange={(e) => setProfile({ weekly: e.target.value })} />
        </div>
        <div className="row">
          <TextField label="Longest recent run (km)" type="number" min={0} max={300} placeholder="e.g. 28" value={profile.longrun} onChange={(e) => setProfile({ longrun: e.target.value })} />
          <SelectField label="Running experience" value={profile.experience} onChange={(e) => setProfile({ experience: e.target.value })} hint="Helps RACEPLAN understand your background. Your recent training data determines your performance assessment. This selection does not directly increase predicted speed or reduce fatigue.">
            <option>Beginner</option><option>Intermediate</option><option>Experienced</option><option>Competitive</option>
          </SelectField>
        </div>
        <div className="row">
          <TextField label="Resting HR (bpm), optional" type="number" min={30} max={120} placeholder="Measured value" value={profile.resthr} onChange={(e) => setProfile({ resthr: e.target.value })} />
          <TextField label="Max HR (bpm), optional" type="number" min={100} max={230} placeholder="Measured value" value={profile.maxhr} onChange={(e) => setProfile({ maxhr: e.target.value })} />
        </div>
        <div className="row">
          <TextField label="Lactate threshold HR (bpm), optional" type="number" min={100} max={220} placeholder="Tested value" value={profile.lthr} onChange={(e) => setProfile({ lthr: e.target.value })} />
          <SelectField label="Fuelling experience" value={profile.gut} onChange={(e) => setProfile({ gut: e.target.value })}>
            <option value="new">New to fuelling</option><option value="some">Some experience</option><option value="trained">Practised / trained gut</option>
          </SelectField>
        </div>
        <Card style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>My usual race fuel</h3>
          <p className="hint">Save a familiar product once. RACEPLAN uses complete servings when building race-day reminders.</p>
          <div className="row">
            <TextField label="Preferred fuel product" placeholder="e.g. Hutan Ration Ultra Energy Gel" autoComplete="off" value={fuel.name} onChange={(e) => setFuel({ name: e.target.value })} />
            <TextField label="Carbohydrate per full serving (g)" type="number" min={1} max={120} step={1} placeholder="From product label" hint="Enter the carbohydrate in one complete pack or serving." value={String(fuel.carbs)} onChange={(e) => setFuel({ carbs: e.target.value })} />
          </div>
          <div className="hint">{fuelStatus}</div>
        </Card>
      </Card>

      <Card>
        <Eyebrow>ACTIVITY HISTORY</Eyebrow>
        <h2>Connect your training history</h2>
        <p className="muted" style={{ fontSize: 12 }}>Import recent activities to build your athlete assessment. Three to five varied activities from the last 4 to 8 weeks provide a useful starting point.</p>
        <details className="upload" style={{ marginBottom: 13 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Training platform connections</summary>
          <div className="grid" style={{ marginTop: 12 }}>
            <div className="metric"><b>STRAVA</b><div className="hint">Connection planned. Account authorisation and platform approval are not configured in this prototype.</div><span className="pill">Coming soon</span></div>
            <div className="metric"><b>SUUNTO</b><div className="hint">Connection requires Suunto Partner Programme approval and API implementation.</div><span className="pill">Partner access required</span></div>
          </div>
        </details>
        <div className="upload">
          <b style={{ display: 'block', marginBottom: 6 }}>Manual activity upload</b>
          <input ref={picker} type="file" accept=".gpx,.tcx,.fit,application/octet-stream,application/xml,text/xml" multiple onChange={(e) => setSelected(e.target.files?.length ?? 0)} />
          <div className="hint">Select up to 10 GPX, TCX or FIT files. FIT activities without GPS are imported for timestamp and heart-rate analysis, but do not contribute to running-distance metrics. Files are read in this browser and are not uploaded. The activity data read from them, including heart rate, is backed up to your account.</div>
        </div>
        <div className="btnline" style={{ marginTop: 10 }}>
          <button className="btn secondary" type="button" disabled={busy} onClick={doImport}>{busy ? 'IMPORTING...' : 'IMPORT SELECTED ACTIVITIES'}</button>
        </div>
        <div className="hint" style={{ marginTop: 10 }} role="status">{selected && !busy ? `${selected} file(s) selected. Tap IMPORT SELECTED ACTIVITIES.` : importStatus}</div>
        <div style={{ marginTop: 10 }}><ActivityList /></div>
        <details className="upload" style={{ marginTop: 13 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Advanced tools and data management</summary>
          <div className="btnline" style={{ marginTop: 12 }}>
            <button className="btn secondary" type="button" onClick={() => { if (window.confirm('Clear all saved activity history on this device? Download a backup first if you want to keep it.')) void clearHistory(); }}>CLEAR HISTORY</button>
            <button className="btn secondary" type="button" onClick={download}>DOWNLOAD HISTORY BACKUP</button>
            <button className="btn secondary" type="button" onClick={() => restorePicker.current?.click()}>RESTORE HISTORY BACKUP</button>
            <button className="btn secondary" type="button" aria-expanded={manualOpen} onClick={() => setManualOpen((v) => !v)}>{manualOpen ? 'HIDE MANUAL BACKUP OPTIONS' : 'MANUAL BACKUP OPTIONS'}</button>
          </div>
          <input ref={restorePicker} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void restoreBackup(f); e.target.value = ''; }} />
          {manualOpen ? (
            <div className="upload" style={{ marginTop: 12 }}>
              <b>MANUAL BACKUP</b>
              <div className="hint">Backup data appears here after you tap Prepare Backup. Copy the text and save it in Notes. This works without a browser download.</div>
              <textarea ref={textRef} rows={8} readOnly value={backupText} style={{ width: '100%', marginTop: 8, fontSize: 11 }} />
              <div className="btnline" style={{ marginTop: 8 }}>
                <button className="btn secondary" type="button" onClick={() => prepareBackup()}>PREPARE BACKUP</button>
                <button className="btn secondary" type="button" onClick={selectText}>SELECT BACKUP TEXT</button>
                <button className="btn secondary" type="button" onClick={() => void saveToPhone()}>SAVE BACKUP TO PHONE</button>
              </div>
              <div className="hint">{backupStatus}</div>
            </div>
          ) : null}
        </details>
      </Card>

      <Assessment />

      <Card style={{ marginTop: 12 }}>
        <Eyebrow>ATHLETE INTELLIGENCE</Eyebrow>
        <h3 style={{ marginTop: 7 }}>Your training evidence</h3>
        <div className="hint">RACEPLAN uses your recent activities to assess endurance, pace, climbing and heart-rate response. Missing measurements are shown as unavailable, not guessed.</div>
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How heart-rate analysis works</summary>
          <div className="hint" style={{ marginTop: 9 }}>RACEPLAN separates observed historical heart rate, estimated race-effort ranges and actual race heart rate. Personal HR zones require reliable individual measurements, such as tested lactate threshold or maximum heart rate.</div>
        </details>
      </Card>
      <Notice style={{ marginTop: 12 }}>Training history supports performance planning. It is not medical clearance or a guaranteed race prediction.</Notice>
    </section>
  );
}
