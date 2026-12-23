import { useEffect, useState } from 'react';
import { isUsableRun } from '../domain/athlete';
import { fmtHM } from '../domain/time';
import { startOfLocalDay } from '../domain/time';
import { useStore } from '../state/store';
import { useStrategy } from '../state/selectors';
import type { Activity } from '../domain/types';
import { Card } from './ui';

const fmtDur = (v: number | null) => {
  const n = Math.max(0, Math.round(Number(v) || 0));
  return Math.floor(n / 3600) + 'h ' + String(Math.floor((n % 3600) / 60)).padStart(2, '0') + 'm';
};

function ActivityRow({ a, withSport }: { a: Activity; withSport?: boolean }) {
  return (
    <div className="activity">
      <div>
        <b>{a.name || 'Training session'}</b>
        <small>
          {a.activityDate || 'Date unavailable'} · {Number(a.distance || 0).toFixed(1)} km · {fmtDur(a.duration)}
          {a.gain > 0 ? ` · +${Math.round(a.gain)} m` : ''}
          {withSport && a.avgHr ? ` · ${Math.round(a.avgHr)} bpm avg HR` : ''}
        </small>
      </div>
      <span className="pill">{withSport ? a.sportName || a.sessionCategory || a.type : a.sessionCategory || 'Run'}</span>
    </div>
  );
}

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function Overview() {
  const { activities, race, course, training, overviewTab, setOverviewTab, setPage } = useStore();
  const strategy = useStrategy();
  const now = useNow();

  const runs = activities.filter(isUsableRun);
  const sorted = [...runs].sort((a, b) => String(b.activityDate || '').localeCompare(String(a.activityDate || '')));
  const from = new Date(now.getTime() - 28 * 86400000);
  const weekFrom = new Date(now.getTime() - 7 * 86400000);
  // Dates are local calendar days; today's runs count regardless of the time of day.
  const within = (a: Activity, since: Date) => {
    const d = a.activityDate ? startOfLocalDay(a.activityDate) : null;
    return !!d && d.getTime() >= new Date(since.getFullYear(), since.getMonth(), since.getDate()).getTime() && d.getTime() <= now.getTime();
  };
  const recent = runs.filter((a) => within(a, from));
  const weekly = runs.filter((a) => within(a, weekFrom));
  const km = recent.reduce((s, a) => s + a.distance, 0);
  const weekKm = weekly.reduce((s, a) => s + a.distance, 0);
  const weekGain = weekly.reduce((s, a) => s + a.gain, 0);
  const elevated = recent.filter((a) => a.gain >= 150 || /trail|hill|mountain/i.test(`${a.sessionCategory} ${a.name}`)).length;
  const allHistory = [...activities].sort((a, b) => String(b.activityDate || '').localeCompare(String(a.activityDate || '')));

  const raceName = race.raceName.trim() || 'No upcoming race set';
  const dist = Number(race.raceDistance) || course?.distance || 0;
  const startDt = race.date ? new Date(`${race.date}T${race.start || '06:00'}:00`) : null;
  const startValid = !!startDt && !Number.isNaN(startDt.getTime());
  const msLeft = startValid ? startDt!.getTime() - now.getTime() : null;
  const meta: string[] = [];
  if (startValid) {
    meta.push(startDt!.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
    meta.push(msLeft! >= 0 ? `${Math.floor(msLeft! / 86400000)} days to go` : 'Race date has passed');
  }
  if (dist > 0) meta.push(dist.toFixed(1) + ' km');
  const cd = msLeft !== null && msLeft >= 0
    ? { d: String(Math.floor(msLeft / 86400000)).padStart(2, '0'), h: String(Math.floor((msLeft % 86400000) / 3600000)).padStart(2, '0'), m: String(Math.floor((msLeft % 3600000) / 60000)).padStart(2, '0') }
    : { d: '--', h: '--', m: '--' };

  let finish = 'Awaiting race simulation';
  let finishDate = 'Finish date will appear after simulation';
  let qualification = 'Set your next race, upload its GPX and import running activities. RACEPLAN will calculate an early estimate and clearly show its evidence level.';
  const updates: [string, string][] = [];
  if (strategy.kind === 'ready') {
    const r = strategy.result;
    finish = fmtHM(r.elapsedMinutes);
    const label = r.projectedFinishLabel;
    if (r.calibration.calibrated) {
      finishDate = label ? 'Expected finish: ' + label : 'Finish date unavailable';
      qualification = (label ? `Expected finish: ${label}. ` : '') + `Preliminary estimate for ${raceName}. Based on your current running evidence, GPX course, terrain profile and planned stops. Actual race conditions and trail-specific performance add uncertainty.`;
    } else {
      finishDate = label ? 'Expected finish: ' + label : 'Early estimate · finish date pending';
      qualification = (label ? `Expected finish: ${label}. ` : '') + `EARLY ESTIMATE · LIMITED EVIDENCE for ${raceName}. This is a broad planning estimate, not a precise prediction. Add recent running FIT or TCX files, especially sustained trail runs, to improve the estimate.`;
    }
  }
  if (race.date) updates.push(['Next race set', `${raceName} · ${race.date}`]);
  if (runs.length) updates.push(['Training history', `${runs.length} running sessions available`]);
  if (recent.length) updates.push(['Recent training', `${recent.length} runs · ${km.toFixed(1)} km in 28 days`]);
  if (strategy.kind === 'ready') updates.push(['Race estimate', strategy.result.calibration.calibrated ? `${fmtHM(strategy.result.elapsedMinutes)} preliminary elapsed time` : 'Early estimate only, pace calibration needed']);

  return (
    <section className="page active">
      <div className="overview-heading">
        <div>
          <div className="eyebrow">YOUR TRAINING · YOUR NEXT RACE</div>
          <h1 className="overview-title">Overview</h1>
          <p className="muted">Your daily performance briefing.</p>
        </div>
        <span className="pill lime">{runs.length ? `${runs.length} running sessions` : 'Waiting for training data'}</span>
      </div>
      <div className="overview-subnav" role="tablist" aria-label="Overview sections">
        <button className={`overview-tab ${overviewTab === 'dashboard' ? 'active' : ''}`} type="button" onClick={() => setOverviewTab('dashboard')}>Dashboard</button>
        <button className={`overview-tab ${overviewTab === 'activities' ? 'active' : ''}`} type="button" onClick={() => setOverviewTab('activities')}>Activities</button>
      </div>

      {overviewTab === 'dashboard' ? (
        <div className="overview-tab-panel active">
          <div className="overview-race-card">
            <div className="overview-race-image">
              <div className="overview-race-top">
                <span className="race-kicker">NEXT RACE</span>
                <span className="race-date">{meta.join(' · ') || 'Add race date and upload its course GPX in Course.'}</span>
              </div>
              <h2>{raceName}</h2>
              <div className="overview-race-bottom">
                <div className="countdown-unit"><b>{cd.d}</b><span>DAYS</span></div>
                <div className="countdown-unit"><b>{cd.h}</b><span>HRS</span></div>
                <div className="countdown-unit"><b>{cd.m}</b><span>MIN</span></div>
                <button className="race-open" type="button" onClick={() => setPage('course')} aria-label="Open race setup">↗</button>
              </div>
            </div>
            <div className="overview-finish-card">
              <div className="finish-icon">⚑</div>
              <div className="finish-copy">
                <span className="soft-label">ANTICIPATED FINISH TIME FOR THIS RACE</span>
                <strong>{finish}</strong>
                <small>{finishDate}</small>
                {strategy.kind === 'ready' ? <small>{qualification}</small> : null}
              </div>
            </div>
          </div>

          <div className="overview-section-head">
            <div><span className="soft-label">YOUR CURRENT PREPARATION</span><h2>Training at a glance</h2></div>
            <button className="text-link" type="button" onClick={() => setPage('athlete')}>Athlete profile ↗</button>
          </div>
          <div className="overview-training-card card">
            <div className="overview-card-head">
              <div>
                <span className="soft-label">CURRENT TRAINING BLOCK</span>
                <h3>{training.phase || 'Not set'}</h3>
                <p>{training.phase ? (training.note ? training.note + '. ' : '') + 'Recent training activity is summarised below. Update this phase as your programme changes.' : 'Choose your current training phase in Settings. Recent activity volume and consistency will appear here.'}</p>
              </div>
              <span className="training-percent">{training.phase ? 'Saved on device' : 'Needs setup'}</span>
            </div>
            <div className="overview-progress"><span /></div>
            <div className="overview-mini-stats">
              <div><span>RUNS · 28 DAYS</span><b>{recent.length}</b></div>
              <div><span>KM · 28 DAYS</span><b>{recent.length ? km.toFixed(1) : '--'}</b></div>
              <div><span>FITNESS STATUS</span><b>{runs.length ? `${recent.length} runs` : 'Waiting'}</b></div>
            </div>
          </div>
          <div className="overview-metric-grid">
            <div className="overview-stat card"><span className="soft-label">WEEKLY DISTANCE</span><strong>{weekly.length ? weekKm.toFixed(1) + ' km' : '--'}</strong><small>From recent running activity</small></div>
            <div className="overview-stat card"><span className="soft-label">ELEVATION GAIN</span><strong>{weekly.length ? Math.round(weekGain).toLocaleString() + ' m' : '--'}</strong><small>From recent running activity</small></div>
          </div>
          <div className="overview-lower-grid">
            <div className="overview-fitness-card card">
              <div className="overview-section-head compact"><div><span className="soft-label">FITNESS UPDATE</span><h3>Progress &amp; consistency</h3></div><span className="fitness-mark">↗</span></div>
              <strong>{runs.length ? `${recent.length} runs in 28 days` : 'Awaiting data'}</strong>
              <p>{runs.length ? `${elevated} recent sessions include meaningful elevation or trail-related labels. This is an evidence indicator, not a validated trail-running score. Latest session: ${sorted[0]?.activityDate || 'date unavailable'}.` : 'Import running activities in Athlete. Cycling and paddle activities are excluded from running fitness evidence.'}</p>
            </div>
            <div className="overview-latest-card card">
              <div className="overview-section-head compact"><div><span className="soft-label">LATEST TRAINING</span><h3>Recent session</h3></div><button className="text-link" type="button" onClick={() => setOverviewTab('activities')}>All activities ↗</button></div>
              <div className="overview-sessions">{sorted[0] ? <ActivityRow a={sorted[0]} /> : <div className="muted">No running sessions imported yet. Add FIT, TCX or GPX activity history under Athlete.</div>}</div>
            </div>
          </div>
          <div className="overview-updates-card card">
            <div className="overview-section-head compact"><div><span className="soft-label">RACEPLAN</span><h3>Latest updates</h3></div></div>
            <div className="overview-updates">
              {updates.length ? updates.map(([t, d]) => <div className="overview-update" key={t}><b>{t}</b><small>{d}</small></div>) : <div className="muted">Your race, fitness and training updates will appear here as you add information.</div>}
            </div>
          </div>
        </div>
      ) : (
        <div className="overview-tab-panel active">
          <div className="overview-section-head">
            <div><span className="soft-label">YOUR TRAINING LOG</span><h2>Activities</h2><p className="muted">Recent sessions used to build your athlete profile.</p></div>
            <button className="btn secondary small" type="button" onClick={() => setPage('athlete')}>IMPORT ACTIVITIES</button>
          </div>
          <Card>
            <div className="overview-sessions">
              {sorted.length ? sorted.slice(0, 30).map((a, i) => <ActivityRow key={a.fingerprint || i} a={a} />) : <div className="muted">No activities imported yet. Import FIT, TCX or GPX files under Athlete.</div>}
            </div>
            {allHistory.length > sorted.length ? <div className="hint" style={{ marginTop: 8 }}>{allHistory.length - sorted.length} non-running activities are kept in History.</div> : null}
          </Card>
        </div>
      )}
    </section>
  );
}
