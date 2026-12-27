import { useEffect, useRef, useState } from 'react';
import { describeSnapshots, refreshIntervalMs } from '../domain/weather';
import { fmtHM } from '../domain/time';
import type { Feature, Segment, Stop } from '../domain/types';
import { useStore } from '../state/store';
import { useStrategy } from '../state/selectors';
import { CourseMap } from './CourseMap';
import { Card, Eyebrow, Metric, Notice, SelectField, TextField } from './ui';

function RaceFormatCard() {
  const { race, setRace, course } = useStore();
  const km = course?.distance ?? 0;
  const loops = Math.max(1, Math.min(200, Math.floor(Number(race.loopCount) || 1)));
  const hours = Math.max(1, Math.min(168, Number(race.loopTimeLimit) || 24));
  const count = race.format === 'point' ? 1 : race.format === 'timed' ? Math.min(loops, hours) : loops;
  const help = race.format === 'point' ? 'Point-to-point uses the uploaded GPX once.' : race.format === 'loop' ? 'Repeated-loop repeats the master GPX and confirmed checkpoint pattern for the selected number of laps.' : 'Timed-loop preview allows one scheduled loop start per hour. Actual lap eligibility must be checked against the event rules and estimated lap time.';
  return (
    <Card id="raceFormatCard">
      <Eyebrow>RACE FORMAT · EVENT ENGINE</Eyebrow>
      <h2>Choose your race format</h2>
      <p className="muted" style={{ fontSize: 12 }}>Keep the uploaded GPX as the master route. For loop events, RACEPLAN repeats the route profile without changing the original GPX.</p>
      <SelectField id="raceFormat" label="Race format" value={race.format} onChange={(e) => setRace({ format: e.target.value as typeof race.format })}>
        <option value="point">Point-to-point · one continuous course</option>
        <option value="loop">Repeated loop · fixed number of laps</option>
        <option value="timed">Timed loop · complete as many full loops as possible</option>
      </SelectField>
      {race.format !== 'point' ? (
        <div className="row" style={{ marginTop: 10 }}>
          <TextField id="loopCount" label="Number of loops" type="number" min={1} max={200} step={1} value={race.loopCount} onChange={(e) => setRace({ loopCount: e.target.value })} />
          <TextField id="loopTimeLimit" label="Event time limit (hours)" type="number" min={1} max={168} step={1} value={race.loopTimeLimit} onChange={(e) => setRace({ loopTimeLimit: e.target.value })} />
        </div>
      ) : null}
      <div className="hint">{help}</div>
      <Notice style={{ marginTop: 10 }}>
        {!km ? 'Upload a GPX to calculate the event distance.' : race.format === 'point' ? <>Point-to-point distance: <b>{km.toFixed(2)} km</b>.</> : <>Master loop: <b>{km.toFixed(2)} km</b>. Simulated loops: <b>{count}</b>. Estimated event distance: <b>{(km * count).toFixed(2)} km</b>.{race.format === 'timed' ? <> Event duration: <b>{hours} hours</b>.</> : null}</>}
      </Notice>
    </Card>
  );
}

function ScheduleCard() {
  const { race, setRace } = useStore();
  return (
    <Card id="raceEventSettings">
      <Eyebrow>RACE EVENT SETTINGS · SINGLE SOURCE OF TRUTH</Eyebrow>
      <h2>Race schedule</h2>
      <p className="muted" style={{ fontSize: 12 }}>Enter these event details once. Race Strategy, Weather Intelligence, checkpoint ETAs and cutoff calculations use the same values automatically.</p>
      <div className="row">
        <TextField label="Race date" type="date" value={race.date} onChange={(e) => setRace({ date: e.target.value })} />
        <TextField label="Race start time" type="time" value={race.start} onChange={(e) => setRace({ start: e.target.value })} />
        <TextField label="Race cutoff time" type="time" value={race.cutoff} onChange={(e) => setRace({ cutoff: e.target.value })} hint="Enter the organiser's clock time. Overnight cutoffs are supported." />
      </div>
      <Notice>Race date: {race.date || 'Not set'} · Start: {race.start || 'Not set'} · Cutoff: {race.cutoff || 'Not set'}. These values automatically populate Race Strategy.</Notice>
    </Card>
  );
}

function CourseOverviewCard() {
  const { race, setRace, course, courseStatus, loadCourse } = useStore();
  return (
    <Card>
      <Eyebrow>STAGE 02 · COURSE PLAN</Eyebrow>
      <h2>Course overview</h2>
      <div className="row">
        <TextField label="Race name" placeholder="Enter your race name" autoComplete="off" value={race.raceName} onChange={(e) => setRace({ raceName: e.target.value })} />
        <TextField label="Course distance (km)" type="number" step=".01" placeholder="Set by uploaded GPX" value={race.raceDistance} onChange={(e) => setRace({ raceDistance: e.target.value })} />
      </div>
      <div className="upload">
        <label style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 7 }}>Upload a different course GPX</label>
        <input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadCourse(f); }} />
        <div className="hint">{courseStatus}</div>
      </div>
      <div className="metrics">
        <Metric value={course ? course.distance.toFixed(2) : '--'} label="ROUTE KM" />
        <Metric value={course ? Math.round(course.gain).toLocaleString() : '--'} label="EST. ASCENT M" />
        <Metric value={course ? Math.round(course.loss).toLocaleString() : '--'} label="EST. DESCENT M" />
        <Metric value={course && course.min !== null && course.max !== null ? `${Math.round(course.min)}–${Math.round(course.max)}` : '--'} label="ELEVATION M" />
      </div>
      <Notice>Elevation figures are estimates from a smoothed GPX profile, not official values. RACEPLAN creates variable-length segments from sustained elevation and gradient changes. Surface type, crossings and facilities require confirmed course information.</Notice>
    </Card>
  );
}

function SegmentRow({ s }: { s: Segment }) {
  const name = s.label || 'Low-gradient';
  const kind = /climb/i.test(name) ? 'Climb' : /descent/i.test(name) ? 'Descent' : 'Low-gradient';
  return (
    <div className="segment">
      <div className="segkm">{s.start.toFixed(0)}–{s.end.toFixed(1)}<small style={{ display: 'block', color: 'var(--muted)' }}>KM</small></div>
      <div className="segdetail">
        <b>{name}</b>
        <small>{Math.round(s.startEle)}m → {Math.round(s.endEle)}m · +{Math.round(s.gain)}m / −{Math.round(s.loss)}m</small>
        <small>Average gradient {Number.isFinite(s.avgGrade) ? s.avgGrade.toFixed(1) : '--'}% · steepest sampled gradient {Number.isFinite(s.steepestGrade) ? s.steepestGrade.toFixed(1) : '--'}%</small>
        <small>{s.tip}</small>
      </div>
      <div className="segstats"><b>{kind}</b><small className="muted">{Math.round((s.end - s.start) * 10) / 10} km</small></div>
    </div>
  );
}

function SegmentsCard() {
  const course = useStore((s) => s.course);
  return (
    <Card>
      <Eyebrow>ELEVATION-DERIVED SEGMENTS</Eyebrow>
      <h2>Terrain profile and segments</h2>
      <p className="muted" style={{ fontSize: 12 }}>Segment lengths vary with sustained gradient changes. Gradient is sampled over distance and short changes are filtered. Labels describe elevation patterns only, not verified trail surfaces or technical difficulty.</p>
      {course?.segments.length ? course.segments.map((s, i) => <SegmentRow key={i} s={s} />) : <div className="notice">Upload the GPX to display real course-derived segments. No demo terrain labels are shown.</div>}
    </Card>
  );
}

const FEATURE_TYPES = ['Technical trail', 'Forest trail', 'Road / paved', 'River crossing', 'Cave / tunnel', 'Steep climb', 'Technical descent', 'Water station', 'Food station', 'Major checkpoint', 'Drop bag', 'Medical point', 'Other'];
const FEATURE_SOURCES = ['Official organiser guide', 'Runner confirmed with organiser', 'Previous participant experience', 'RACEPLAN estimate'];

function FeatureItem({ f }: { f: Feature }) {
  const { updateFeature, removeFeature } = useStore();
  const edit = () => {
    const km = window.prompt('Course distance from start (km):', String(f.km));
    if (km === null) return;
    const n = Number(km);
    if (!Number.isFinite(n) || n < 0) return void window.alert('Enter a valid non-negative distance.');
    const type = window.prompt('Feature type:', f.type || 'Other');
    if (type === null) return;
    const desc = window.prompt('Description / instruction:', f.description || '');
    if (desc === null) return;
    const source = window.prompt('Information source:', f.source || 'Runner confirmed with organiser');
    if (source === null) return;
    updateFeature(f.id, { km: n, type: type.trim() || 'Other', description: desc.trim(), source: source.trim() || f.source });
  };
  return (
    <div className="terrain-item">
      <div><b>KM {f.km.toFixed(1)} · {f.type}</b><small>{f.description || 'No extra description'}</small><small>Source: {f.source}</small></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span className="status">USER-ADDED</span>
        <button type="button" className="btn secondary" style={{ padding: '6px 9px', fontSize: 10 }} onClick={edit}>EDIT</button>
        <button type="button" className="btn secondary" style={{ padding: '6px 9px', fontSize: 10 }} onClick={() => removeFeature(f.id)}>REMOVE</button>
      </div>
    </div>
  );
}

function FeaturesCard() {
  const { features, addFeature } = useStore();
  const [km, setKm] = useState('');
  const [type, setType] = useState(FEATURE_TYPES[0]);
  const [description, setDescription] = useState('');
  const [source, setSource] = useState(FEATURE_SOURCES[0]);
  const [error, setError] = useState('');
  const submit = () => {
    const raw = km.trim();
    if (!raw) return setError('Enter distance from start in km.');
    const err = addFeature({ km: Number(raw), type, description: description.trim(), source });
    setError(err ?? '');
    if (!err) { setKm(''); setDescription(''); }
  };
  return (
    <Card>
      <Eyebrow>COURSE DETAILS · RUNNER & ORGANISER INPUT</Eyebrow>
      <h2>Add a confirmed course feature</h2>
      <div className="row">
        <TextField label="Distance from start (km)" type="number" min={0} step=".1" placeholder="e.g. 12.4" value={km} onChange={(e) => setKm(e.target.value)} />
        <SelectField label="Feature type" value={type} onChange={(e) => setType(e.target.value)}>{FEATURE_TYPES.map((t) => <option key={t}>{t}</option>)}</SelectField>
      </div>
      <div className="row">
        <TextField label="Description / instruction" placeholder="e.g. waist-deep crossing, slippery rocks" value={description} onChange={(e) => setDescription(e.target.value)} />
        <SelectField label="Information source" value={source} onChange={(e) => setSource(e.target.value)}>{FEATURE_SOURCES.map((t) => <option key={t}>{t}</option>)}</SelectField>
      </div>
      <button className="btn" type="button" onClick={submit}>ADD COURSE FEATURE</button>
      {error ? <Notice style={{ marginTop: 12 }}>{error}</Notice> : null}
      <div style={{ marginTop: 12 }} aria-live="polite">{features.length ? features.map((f) => <FeatureItem key={f.id} f={f} />) : <div className="muted">No manually confirmed course features yet.</div>}</div>
    </Card>
  );
}

function WeatherCard() {
  const { race, forecast, weatherStatus, routeWeatherStatus, weatherHistory, lat, lon, setCoords, course, refreshForecast } = useStore();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch automatically once the course, date and start are present, then keep refreshing while the app is open.
  useEffect(() => {
    if (!course || !race.date) return;
    if (!forecast) void refreshForecast();
  }, [course, race.date, race.start, forecast, refreshForecast]);
  useEffect(() => {
    if (!forecast) return;
    const interval = refreshIntervalMs(race.date, race.start);
    if (!interval) return;
    timer.current = setTimeout(() => { if (document.visibilityState === 'visible') void refreshForecast(); }, interval);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [forecast, race.date, race.start, refreshForecast]);

  return (
    <Card>
      <Eyebrow>WEATHER INTELLIGENCE</Eyebrow>
      <h2>Race-day conditions</h2>
      <div className="hint">Race date and start time are managed once under Race Event Settings above. Weather uses those shared values automatically.</div>
      <div className="row">
        <TextField label="Latitude" type="number" step=".0001" placeholder="Use course GPX coordinates" value={lat} onChange={(e) => setCoords(e.target.value, lon)} />
        <TextField label="Longitude" type="number" step=".0001" placeholder="Use course GPX coordinates" value={lon} onChange={(e) => setCoords(lat, e.target.value)} />
      </div>
      <div className="hint">Forecast updates automatically when the race date, start time or GPX course is entered or changed. You can still refresh manually if needed.</div>
      <Notice>{weatherStatus}</Notice>
      <Notice style={{ marginTop: 10 }}>{routeWeatherStatus}</Notice>
      <div className="btnline" style={{ marginTop: 10 }}>
        <button className="btn secondary" type="button" onClick={() => void refreshForecast()}>REFRESH ROUTE FORECAST</button>
      </div>
      <details className="weather-history-details" style={{ marginTop: 10 }}>
        <summary>Forecast history and changes</summary>
        <div className="notice" style={{ marginTop: 10, whiteSpace: 'pre-line' }}>{describeSnapshots(weatherHistory.filter((w) => w.date === race.date))}</div>
      </details>
    </Card>
  );
}

const STOP_TYPES = ['Water / aid station', 'Food / resupply', 'Major checkpoint', 'Drop bag', 'Foot care', 'Recovery break', 'Power nap', 'Mandatory medical check'];
const STOP_SOURCES = ['Official organiser guide', 'Runner confirmed with organiser', 'Previous participant experience', 'Runner planned stop'];

function StopItem({ s }: { s: Stop }) {
  const removeStop = useStore((x) => x.removeStop);
  return (
    <div className="stop-item">
      <div><b>KM {s.km.toFixed(1)} · {s.type}</b><small>{s.minutes} min planned · {s.notes || 'No notes'}{s.cutoff ? ` · cutoff ${s.cutoff}` : ''}</small><small>Source: {s.source}</small></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="status">PLANNED</span>
        <button type="button" className="btn secondary" style={{ padding: '6px 9px', fontSize: 10 }} aria-label={`Remove ${s.type} at kilometre ${s.km}`} onClick={() => removeStop(s.id)}>REMOVE</button>
      </div>
    </div>
  );
}

function TimeBudget() {
  const strategy = useStrategy();
  const race = useStore((s) => s.race);
  const stopCount = useStore((s) => s.stops.length);
  if (strategy.kind !== 'ready') return <Notice>{strategy.kind === 'error' ? strategy.message : 'Race Strategy will populate this time budget after the latest course simulation completes.'}</Notice>;
  const r = strategy.result;
  return (
    <Notice>
      <b>Estimated elapsed time: {fmtHM(r.elapsedMinutes)}</b><br />
      Moving time: {fmtHM(r.movingMinutes)}<br />
      Planned stops: {Math.round(r.stopMinutes)} minutes across {stopCount} stops<br />
      {r.cutoffWindowMinutes === null ? (
        <>Enter the event cutoff to calculate your cutoff buffer.</>
      ) : (
        <>Race cutoff: {race.cutoff} (available race window {fmtHM(r.cutoffWindowMinutes)})<br />Cutoff buffer: {fmtHM(Math.abs(r.cutoffBufferMinutes as number))} {(r.cutoffBufferMinutes as number) >= 0 ? 'remaining.' : 'OVER CUTOFF.'}</>
      )}
    </Notice>
  );
}

function StopsCard() {
  const { stops, addStop, race } = useStore();
  const strategy = useStrategy();
  const [km, setKm] = useState('');
  const [type, setType] = useState(STOP_TYPES[0]);
  const [minutes, setMinutes] = useState('10');
  const [source, setSource] = useState(STOP_SOURCES[0]);
  const [notes, setNotes] = useState('');
  const [cutoff, setCutoff] = useState('');
  const [error, setError] = useState('');
  const submit = () => {
    if (!km.trim()) return setError('Enter checkpoint distance in km.');
    if (!minutes.trim()) return setError('Enter planned stop duration in minutes.');
    const err = addStop({ km: Number(km), type, minutes: Number(minutes), source, notes: notes.trim(), ...(cutoff ? { cutoff } : {}) });
    setError(err ?? '');
    if (!err) { setKm(''); setNotes(''); setCutoff(''); }
  };
  return (
    <Card>
      <Eyebrow>ULTRA RACE MANAGEMENT</Eyebrow>
      <h2>Checkpoints, stops and sleep plan</h2>
      <p className="muted" style={{ fontSize: 12 }}>Add official aid stations or runner-confirmed locations using distances from the uploaded GPX. For loop races, enter each stop once on the master loop. RACEPLAN repeats it at the same position on every lap. Planned stops count toward elapsed race time and cutoff calculations.</p>
      <div className="row">
        <TextField label="Checkpoint distance on master GPX (km)" type="number" min={0} step=".1" placeholder="e.g. 50" value={km} onChange={(e) => setKm(e.target.value)} />
        <SelectField label="Stop type" value={type} onChange={(e) => setType(e.target.value)}>{STOP_TYPES.map((t) => <option key={t}>{t}</option>)}</SelectField>
      </div>
      <div className="row">
        <TextField label="Planned stop duration (minutes)" type="number" min={0} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <SelectField label="Information source" value={source} onChange={(e) => setSource(e.target.value)}>{STOP_SOURCES.map((t) => <option key={t}>{t}</option>)}</SelectField>
      </div>
      <TextField label="Notes / services available" placeholder="e.g. water, hot food, drop bag, sleeping area" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <TextField id="stopCutoff" label="Checkpoint cutoff (clock time), optional" type="time" value={cutoff} onChange={(e) => setCutoff(e.target.value)} hint="Shown on the race-day sheet for point-to-point races." />
      <button className="btn" type="button" onClick={submit}>ADD CHECKPOINT / STOP</button>
      {error ? <Notice style={{ marginTop: 12 }}>{error}</Notice> : null}
      <div style={{ marginTop: 12 }}>{stops.length ? stops.map((s) => <StopItem key={s.id} s={s} />) : <div className="muted">No checkpoints added yet.</div>}</div>
      <details className="notice" style={{ marginTop: 12 }}>
        <summary><b>Heart-rate intelligence and data requirements</b></summary>
        <div className="hint" style={{ marginTop: 8 }}>RACEPLAN reviews imported running HR data when available. Race-stop recovery analysis requires race activity data after wearable sync or post-race import. Historical HR observations are not measured thresholds or guaranteed race-day values. Strava and Suunto connections are not active in this test build.</div>
      </details>
      <div className="row" style={{ marginTop: 14 }}>
        <TextField label="Estimated moving time from Race Strategy" readOnly aria-readonly="true" placeholder="Waiting for race strategy" value={strategy.kind === 'ready' ? `${Math.floor(strategy.result.movingMinutes / 60)}:${String(Math.round(strategy.result.movingMinutes % 60)).padStart(2, '0')}` : ''} hint="Automatically populated from the latest race simulation. This is not a separate estimate." />
        <div className="field"><label>Event cutoff</label><div className="notice">{race.cutoff ? 'Shared event cutoff: ' + race.cutoff : 'Set once under Race Event Settings above.'}</div></div>
      </div>
      <TimeBudget />
    </Card>
  );
}

export function Course() {
  return (
    <section className="page active">
      <CourseMap />
      <RaceFormatCard />
      <ScheduleCard />
      <CourseOverviewCard />
      <SegmentsCard />
      <Card>
        <Eyebrow>COURSE INTELLIGENCE</Eyebrow>
        <h2>Course details, conditions and ultra management</h2>
        <p className="muted" style={{ fontSize: 12 }}>Add verified course features, weather information, checkpoints, resupply and planned stops. Each entry retains its information source.</p>
      </Card>
      <FeaturesCard />
      <WeatherCard />
      <StopsCard />
    </section>
  );
}
