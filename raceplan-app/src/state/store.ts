import { create } from 'zustand';
import { activityFingerprint, activityIdentity, parseActivity } from '../domain/activity';
import { parseXmlPoints } from '../domain/gpx';
import { analyseTrack, buildCourse } from '../domain/track';
import { buildRouteForecast, forecastUrl, refreshIntervalMs, routeSamples, snapshotSummary, type WeatherSnapshot } from '../domain/weather';
import type { Activity, Course, Feature, FuelProfile, RaceFormat, RouteForecast, Stop } from '../domain/types';
import type { Ambition } from '../domain/simulation';
import { buildBackup, parseBackup } from '../storage/history';
import { storage } from '../storage';
import { startAccount, type CloudStatus } from '../storage/account';
import type { RaceRecord, Workspace } from '../storage/workspace';
import { computeStrategy } from './selectors';
import { KEYS, readJson, readString, writeJson, writeString } from '../storage/prefs';

export type PageId = 'overview' | 'athlete' | 'course' | 'strategy' | 'report' | 'settings';
export type ThemeId = 'journal' | 'field';

export interface Profile {
  runnerName: string; age: string; weight: string; weekly: string; longrun: string;
  experience: string; resthr: string; maxhr: string; lthr: string; gut: string;
}

export interface RaceSettings {
  raceName: string; raceDistance: string; date: string; start: string; cutoff: string;
  format: RaceFormat; loopCount: string; loopTimeLimit: string;
}

export interface StrategyInputs { ambition: Ambition; targetTime: string; carb: string; hrBasis: string }
export interface TrainingBlock { phase: string; note: string }
export interface ReportInputs { time: string; avgHr: string; maxHr: string; pace: string; highlight: string }

interface State {
  page: PageId;
  overviewTab: 'dashboard' | 'activities';
  theme: ThemeId;
  themeStatus: string;

  activities: Activity[];
  importStatus: string;
  storageMode: string;
  cloudStatus: CloudStatus;
  accountEmail: string | null;
  /** Null until Firebase has said who, if anyone, is signed in. */
  signedIn: boolean | null;
  profile: Profile;
  fuel: FuelProfile;
  fuelStatus: string;
  ownershipConfirmed: boolean;
  assessmentRequested: number;

  raceId: string;
  otherRaces: RaceRecord[];
  race: RaceSettings;
  course: Course | null;
  courseFile: { name: string; gpx: string } | null;
  courseStatus: string;
  stops: Stop[];
  features: Feature[];
  courseMessage: string;

  strategy: StrategyInputs;
  forecast: RouteForecast | null;
  weatherStatus: string;
  routeWeatherStatus: string;
  weatherHistory: WeatherSnapshot[];
  lat: string; lon: string;

  training: TrainingBlock;
  trainingStatus: string;
  report: ReportInputs;
  backupText: string;
  backupStatus: string;

  setPage: (p: PageId) => void;
  setOverviewTab: (t: 'dashboard' | 'activities') => void;
  setTheme: (t: ThemeId) => void;
  setProfile: (patch: Partial<Profile>) => void;
  setFuel: (patch: Partial<FuelProfile>) => void;
  setOwnership: (v: boolean) => void;
  setRace: (patch: Partial<RaceSettings>) => void;
  setStrategy: (patch: Partial<StrategyInputs>) => void;
  setTraining: (patch: Partial<TrainingBlock>) => void;
  setReport: (patch: Partial<ReportInputs>) => void;
  setCoords: (lat: string, lon: string) => void;

  init: () => Promise<void>;
  newRace: () => void;
  openRace: (id: string) => void;
  deleteRace: (id: string) => void;
  importFiles: (files: File[]) => Promise<void>;
  clearHistory: () => Promise<void>;
  prepareBackup: () => string | null;
  restoreBackup: (file: File) => Promise<void>;
  loadCourse: (file: File) => Promise<void>;
  addStop: (s: Omit<Stop, 'id'>) => string | null;
  removeStop: (id: string) => void;
  addFeature: (f: Omit<Feature, 'id'>) => string | null;
  updateFeature: (id: string, patch: Partial<Feature>) => void;
  removeFeature: (id: string) => void;
  refreshForecast: () => Promise<void>;
}

const sortByDate = (a: Activity[]) => [...a].sort((x, y) => (y.activityDate || '').localeCompare(x.activityDate || ''));
let seq = 0;
const newId = (p: string) => `${p}-${++seq}-${Date.now().toString(36)}`;

/** Saved settings, read at startup. */
function readPrefs() {
  const format = readJson<Partial<Record<'raceFormat' | 'loopCount' | 'loopTimeLimit', string>>>(KEYS.raceFormat, {});
  const fuel = readJson<{ name?: string; carbs?: string | number }>(KEYS.fuel, {});
  const training = readJson<{ phase?: string; note?: string }>(KEYS.training, {});
  return {
    theme: (readString(KEYS.theme, 'journal') === 'field' ? 'field' : 'journal') as ThemeId,
    fuel: { name: fuel.name || '', carbs: fuel.carbs ?? '' },
    training: { phase: training.phase || '', note: training.note || '' },
    format: {
      format: (format.raceFormat as RaceFormat) || 'point',
      loopCount: format.loopCount ?? '50',
      loopTimeLimit: format.loopTimeLimit ?? '24',
    },
    weatherHistory: readJson<WeatherSnapshot[]>(KEYS.weather, []),
  };
}
const saved0 = readPrefs();

// Writes wait for the initial load, so an early import cannot replace history that has not been read yet.
let ready: Promise<unknown> = Promise.resolve();

const SIGNED_IN_KEY = 'raceplan_signed_in';
const newRaceId = () => `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const blankRace = (): RaceRecord => ({
  id: newRaceId(),
  race: { raceName: '', raceDistance: '', date: '', start: '06:00', cutoff: '', format: 'point', loopCount: '50', loopTimeLimit: '24' },
  strategy: { ambition: 'complete', targetTime: '', carb: '40', hrBasis: 'auto' },
  report: { time: '', avgHr: '', maxHr: '', pace: '', highlight: '' },
  lat: '', lon: '', course: null, courseFile: null, stops: [], features: [], forecast: null,
});
const recordOf = (s: State): RaceRecord => ({
  id: s.raceId, race: s.race, strategy: s.strategy, report: s.report, lat: s.lat, lon: s.lon,
  course: s.course, courseFile: s.courseFile, stops: s.stops, features: s.features, forecast: s.forecast,
});

/** Make a race the open one, with status messages that describe it. */
function show({ id, ...record }: RaceRecord): Partial<State> {
  const initial = useStore.getInitialState();
  return {
    ...record,
    raceId: id,
    courseStatus: record.courseFile ? `Showing ${record.courseFile.name} · saved on this device.` : initial.courseStatus,
    courseMessage: '',
    weatherStatus: record.forecast ? `Saved forecast for ${record.forecast.date} at ${record.forecast.start}.` : initial.weatherStatus,
    routeWeatherStatus: record.forecast ? `Saved forecast, checked ${new Date(record.forecast.checkedAt).toLocaleString()}.` : initial.routeWeatherStatus,
  };
}

export const useStore = create<State>((set, get) => ({
  page: 'overview',
  overviewTab: 'dashboard',
  theme: saved0.theme,
  themeStatus: 'Theme preference is saved on this device.',

  activities: [],
  importStatus: 'No files processed yet.',
  storageMode: 'unknown',
  cloudStatus: 'signed out',
  accountEmail: null,
  signedIn: readString(SIGNED_IN_KEY, '') ? true : null,
  profile: { runnerName: 'Trail Runner', age: '', weight: '', weekly: '', longrun: '', experience: 'Intermediate', resthr: '', maxhr: '', lthr: '', gut: 'some' },
  fuel: saved0.fuel,
  fuelStatus: 'Fuel preference is saved on this device.',
  ownershipConfirmed: false,
  assessmentRequested: 0,

  raceId: 'current',
  otherRaces: [],
  race: {
    raceName: '', raceDistance: '', date: '', start: '06:00', cutoff: '',
    ...saved0.format,
  },
  course: null,
  courseFile: null,
  courseStatus: 'Upload the GPX for your selected race to begin course analysis.',
  stops: [],
  features: [],
  courseMessage: '',

  strategy: { ambition: 'complete', targetTime: '', carb: '40', hrBasis: 'auto' },
  forecast: null,
  weatherStatus: 'Weather has not been checked. Forecast availability depends on how far away the race date is. Longer-range planning needs a forecast refresh closer to race day.',
  routeWeatherStatus: 'Route forecast not checked. Upload a GPX and refresh the forecast.',
  weatherHistory: saved0.weatherHistory,
  lat: '', lon: '',

  training: saved0.training,
  trainingStatus: 'This setting is stored locally on this device.',
  report: { time: '', avgHr: '', maxHr: '', pace: '', highlight: '' },
  backupText: '',
  backupStatus: 'Tap Select Backup Text, then copy and paste into Notes.',

  setPage: (page) => {
    set({ page });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  setOverviewTab: (overviewTab) => set({ overviewTab }),
  setTheme: (theme) => {
    const ok = writeString(KEYS.theme, theme);
    set({ theme, themeStatus: (theme === 'field' ? 'Field Edition' : 'Journal Edition') + (ok ? ' selected. Preference saved on this device.' : ' selected for this session. Device storage is unavailable.') });
  },
  setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
  setFuel: (patch) =>
    set((s) => {
      const fuel = { ...s.fuel, ...patch };
      const ok = writeJson(KEYS.fuel, { name: String(fuel.name).trim(), carbs: fuel.carbs });
      return { fuel, fuelStatus: ok ? 'Fuel preference saved on this device.' : 'Fuel preference is available for this session. Device storage is unavailable.' };
    }),
  setOwnership: (ownershipConfirmed) => set({ ownershipConfirmed }),
  setRace: (patch) =>
    set((s) => {
      const race = { ...s.race, ...patch };
      if ('format' in patch || 'loopCount' in patch || 'loopTimeLimit' in patch) {
        writeJson(KEYS.raceFormat, { raceFormat: race.format, loopCount: race.loopCount, loopTimeLimit: race.loopTimeLimit });
      }
      // The route forecast is tied to the race date and start; invalidate it when they change.
      const timingChanged = ('date' in patch && patch.date !== s.race.date) || ('start' in patch && patch.start !== s.race.start);
      return timingChanged && s.forecast
        ? { race, forecast: null, routeWeatherStatus: 'Forecast needs refreshing: race ' + ('date' in patch ? 'date' : 'start time') + ' changed. Refresh the route forecast before generating a strategy.' }
        : { race };
    }),
  setStrategy: (patch) => set((s) => ({ strategy: { ...s.strategy, ...patch } })),
  setTraining: (patch) =>
    set((s) => {
      const training = { ...s.training, ...patch, note: (patch.note ?? s.training.note).trim() };
      const ok = writeJson(KEYS.training, training);
      return { training, trainingStatus: ok ? 'Training block saved on this device.' : 'Could not save this setting in browser storage.' };
    }),
  setReport: (patch) => set((s) => ({ report: { ...s.report, ...patch } })),
  setCoords: (lat, lon) => set({ lat, lon }),

  newRace: () => set((s) => ({ ...show(blankRace()), otherRaces: [...s.otherRaces, recordOf(s)] })),
  openRace: (id) => {
    set((s) => {
      const next = s.otherRaces.find((r) => r.id === id);
      return next ? { ...show(next), otherRaces: [...s.otherRaces.filter((r) => r.id !== id), recordOf(s)] } : {};
    });
    refreshIfStale();
  },
  deleteRace: (id) =>
    set((s) => {
      if (id !== s.raceId) return { otherRaces: s.otherRaces.filter((r) => r.id !== id) };
      // Deleting the open race opens another, or a blank one when it was the last.
      const [next = blankRace(), ...rest] = s.otherRaces;
      return { ...show(next), otherRaces: rest };
    }),

  init: () => {
    const run = async () => {
      const res = await storage.load();
      const saved = await storage.loadWorkspace();
      if (saved) restoreWorkspace(saved);
      autosave = true;
      if (res.source && res.activities.length) {
        const activities = sortByDate(res.activities);
        set({ activities, storageMode: res.backend, importStatus: `${activities.length} saved activities restored. Source: ${res.source}.`, assessmentRequested: get().assessmentRequested + 1 });
        // Repair the weaker or stale store from the best recovered snapshot.
        const repair = await storage.save(activities);
        if (repair.ok) set({ importStatus: `${activities.length} saved activities restored. Storage locations checked. ${repair.message}.` });
      } else {
        set({
          storageMode: res.backend,
          importStatus: res.errors.length
            ? 'No saved activity history could be restored. ' + res.errors.join(' · ') + '. Keep a manual activity backup.'
            : 'No saved activity history found in this browser. If you imported activities in another session, restore your RACEPLAN backup.',
        });
      }
    };
    // StrictMode calls init twice; run the two one after the other.
    ready = ready.then(run, run).then(() => {
      refreshIfStale();
      void startAccount({
        onState: (accountEmail, cloudStatus) => {
          // Remembered so the app opens at once, also offline, without flashing the sign-in screen.
          if (accountEmail) writeString(SIGNED_IN_KEY, '1');
          else if (cloudStatus === 'signed out') writeString(SIGNED_IN_KEY, '');
          const signedIn = accountEmail ? true : cloudStatus === 'signed out' ? false : get().signedIn === true;
          set({ accountEmail, cloudStatus, signedIn });
        },
        flush: () => flushWorkspace(),
        reload: () => {
          haltSaving(); // what is on screen is now out of date
          window.location.reload();
        },
        halt: haltSaving,
      });
    });
    return ready as Promise<void>;
  },

  importFiles: async (files) => {
    if (!files.length) {
      set({ importStatus: 'No file selected. Choose your FIT, TCX or GPX file first.' });
      return;
    }
    set({ importStatus: `Importing ${files.length} file(s). Existing saved history will be preserved...` });
    await ready;
    const current = [...get().activities];
    const known = new Set(current.map((a) => a.fingerprint).filter(Boolean) as string[]);
    const identities = new Set(current.map(activityIdentity));
    const errors: string[] = [];
    const duplicates: string[] = [];
    let added = 0;
    for (const f of files.slice(0, 10)) {
      try {
        const fingerprint = await activityFingerprint(f);
        if (known.has(fingerprint)) { duplicates.push(f.name + ' (identical file already imported)'); continue; }
        const a = await parseActivity(f);
        a.fingerprint = fingerprint;
        const id = activityIdentity(a);
        if (identities.has(id)) { duplicates.push(f.name + ' (same activity date, start time, sport and duration)'); continue; }
        current.push(a);
        known.add(fingerprint);
        identities.add(id);
        added++;
      } catch (err) {
        errors.push(f.name + ': ' + (err instanceof Error ? err.message : String(err)));
      }
    }
    const activities = sortByDate(current);
    const saved = await storage.save(activities);
    const parts = [`${added} new activity file(s) added. Total activities in history: ${activities.length}.`];
    if (duplicates.length) parts.push(`${duplicates.length} duplicate activity/file(s) skipped: ${duplicates.join('; ')}.`);
    if (errors.length) parts.push('Import errors: ' + errors.join('; ') + '.');
    parts.push(saved.ok ? 'History storage verified: ' + saved.message + '. Keep a backup as an extra safeguard.' : 'Persistent storage could not be verified. Keep a backup copy before closing this page. ' + saved.message);
    set({
      activities,
      ...(added ? { ownershipConfirmed: false } : {}),
      importStatus: parts.join(' '),
      storageMode: saved.backend,
      assessmentRequested: get().assessmentRequested + 1,
    });
    if (activities.length) get().prepareBackup();
  },

  clearHistory: async () => {
    await ready;
    await storage.clear();
    set({ activities: [], ownershipConfirmed: false, importStatus: 'Activity history cleared.', backupText: '' });
  },

  prepareBackup: () => {
    const { activities } = get();
    if (!activities.length) {
      set({ importStatus: 'There are no activities to back up yet. Import your FIT files first.', backupText: '' });
      return null;
    }
    const text = buildBackup(activities);
    set({ backupText: text, backupStatus: `Backup data prepared for ${activities.length} activities. Tap SELECT BACKUP TEXT, then copy and paste into Notes.` });
    return text;
  },

  restoreBackup: async (file) => {
    try {
      const incoming = parseBackup(await file.text());
      await ready;
      const current = [...get().activities];
      const fps = new Set(current.map((a) => a.fingerprint).filter(Boolean) as string[]);
      const ids = new Set(current.map(activityIdentity));
      let added = 0;
      let skipped = 0;
      for (const a of incoming) {
        const fp = a.fingerprint || '';
        const id = activityIdentity(a);
        if ((fp && fps.has(fp)) || ids.has(id)) { skipped++; continue; }
        current.push(a);
        if (fp) fps.add(fp);
        ids.add(id);
        added++;
      }
      const activities = sortByDate(current);
      const saved = await storage.save(activities);
      set({
        activities,
        ...(added ? { ownershipConfirmed: false } : {}),
        assessmentRequested: get().assessmentRequested + 1,
        importStatus: `Backup restored. ${added} activities added, ${skipped} duplicates skipped. Total history: ${activities.length}.` + (saved.ok ? ' Storage verified: ' + saved.message + '.' : ' Persistent browser storage could not be verified. Keep your backup copy. ' + saved.message),
      });
      get().prepareBackup();
    } catch (e) {
      set({ importStatus: 'Backup restore failed: ' + (e instanceof Error ? e.message : String(e)) });
    }
  },

  loadCourse: async (file) => {
    try {
      const gpx = await file.text();
      const pts = parseXmlPoints(gpx, 'gpx');
      const course = buildCourse(analyseTrack(pts));
      const mid = pts[Math.floor(pts.length / 2)];
      set((s) => ({
        course,
        courseFile: { name: file.name, gpx },
        forecast: null,
        courseStatus: `Loaded ${file.name} · ${pts.length.toLocaleString()} points · smoothed elevation estimate.`,
        race: { ...s.race, raceDistance: course.distance.toFixed(2) },
        lat: mid ? mid.lat.toFixed(5) : s.lat,
        lon: mid ? mid.lon.toFixed(5) : s.lon,
      }));
      if (get().race.date) void get().refreshForecast();
    } catch (err) {
      set({ courseStatus: err instanceof Error ? err.message : String(err) });
    }
  },

  addStop: (s) => {
    const limit = get().course?.distance ?? (Number(get().race.raceDistance) || 0);
    if (!Number.isFinite(s.km) || !Number.isFinite(s.minutes)) return 'Enter a valid checkpoint distance and stop duration.';
    if (s.km < 0 || s.minutes < 0 || s.minutes > 1440) return 'Enter a valid distance and stop duration (0 to 1,440 minutes).';
    if (limit > 0 && s.km > limit) return `Checkpoint must be within the master GPX distance (${limit.toFixed(2)} km). For loop races, enter the stop once here. RACEPLAN repeats it on each loop.`;
    set((st) => ({ stops: [...st.stops, { ...s, id: newId('stop') }].sort((a, b) => a.km - b.km) }));
    return null;
  },
  removeStop: (id) => set((s) => ({ stops: s.stops.filter((x) => x.id !== id) })),

  addFeature: (f) => {
    const limit = get().course?.distance ?? (Number(get().race.raceDistance) || 0);
    if (!Number.isFinite(f.km)) return 'Enter a valid distance from start in km.';
    if (f.km < 0) return 'Course distance must be zero or greater.';
    if (limit > 0 && f.km > limit) return `Feature distance is beyond the loaded course distance (${limit.toFixed(2)} km).`;
    set((s) => ({ features: [...s.features, { ...f, id: newId('feature') }].sort((a, b) => a.km - b.km) }));
    return null;
  },
  updateFeature: (id, patch) => set((s) => ({ features: s.features.map((f) => (f.id === id ? { ...f, ...patch } : f)).sort((a, b) => a.km - b.km) })),
  removeFeature: (id) => set((s) => ({ features: s.features.filter((f) => f.id !== id), courseStatus: 'Course feature removed. Review the course details and regenerate the race strategy.' })),

  refreshForecast: async () => {
    const { race, course, raceId } = get();
    try {
      if (!race.date) throw new Error('Choose the race date first.');
      if (!course) throw new Error('Upload the GPX before checking route-wide weather.');
      const samples = routeSamples(course);
      set({ routeWeatherStatus: 'Retrieving hourly forecast at 5 positions along the GPX route…' });
      const res = await fetch(forecastUrl(samples), { method: 'GET', mode: 'cors', cache: 'no-store' });
      if (!res.ok) throw new Error('Weather service returned HTTP ' + res.status + '.');
      const forecast = buildRouteForecast(await res.json(), samples, race.date, race.start || '06:00');
      if (get().raceId !== raceId) return; // switched race while waiting
      const snap: WeatherSnapshot = { checkedAt: forecast.checkedAt, date: forecast.date, start: forecast.start, source: forecast.source, points: snapshotSummary(forecast) };
      const weatherHistory = [...get().weatherHistory, snap].slice(-10);
      writeJson(KEYS.weather, weatherHistory);
      set({
        forecast, weatherHistory,
        weatherStatus: `Forecast ready for ${race.date} at ${race.start}. Five route points sampled.`,
        routeWeatherStatus: 'Forecast ready · 5 route points sampled. Detailed conditions are used in the simulation.',
      });
    } catch (err) {
      if (get().raceId !== raceId) return;
      const msg = err instanceof Error ? err.message : String(err);
      // Offline or a service error: keep a forecast already held for this date and start.
      const kept = get().forecast;
      if (kept && kept.date === get().race.date && kept.start === (get().race.start || '06:00')) {
        set({ routeWeatherStatus: `Could not refresh: ${msg} Showing the forecast checked ${new Date(kept.checkedAt).toLocaleString()}.`, weatherStatus: 'Weather forecast not refreshed. ' + msg });
      } else set({ forecast: null, routeWeatherStatus: 'Route-wide forecast unavailable: ' + msg, weatherStatus: 'Weather forecast unavailable. ' + msg });
    }
  },
}));

// ---- Saving and restoring the athlete's setup ----

let autosave = false; // off until the saved copy has been read, so defaults never overwrite it
let timer: ReturnType<typeof setTimeout> | null = null;
let writing: Promise<void> = Promise.resolve();

const SAVED_KEYS = ['profile', 'race', 'strategy', 'report', 'ownershipConfirmed', 'lat', 'lon', 'course', 'courseFile', 'stops', 'features', 'forecast', 'activities', 'fuel', 'raceId', 'otherRaces'] as const;

function haltSaving(): void {
  autosave = false;
  if (timer) clearTimeout(timer);
  timer = null;
}

/** Apply a saved setup, leaving alone anything edited while it was loading. */
function restoreWorkspace(w: Workspace): void {
  const initial = useStore.getInitialState();
  const now = useStore.getState();
  const fields = <T extends object>(current: T, start: T, saved: T | undefined): T => {
    const out = { ...current };
    for (const key of Object.keys(saved ?? {}) as (keyof T)[]) if (current[key] === start[key]) out[key] = saved![key];
    return out;
  };
  const keep = <K extends 'course' | 'courseFile' | 'stops' | 'features' | 'forecast' | 'ownershipConfirmed' | 'lat' | 'lon' | 'raceId' | 'otherRaces'>(key: K): State[K] =>
    now[key] === initial[key] && w[key] !== undefined ? (w[key] as unknown as State[K]) : now[key];
  const course = keep('course');
  const courseFile = keep('courseFile');
  const forecast = keep('forecast');
  useStore.setState({
    raceId: keep('raceId'),
    otherRaces: keep('otherRaces'),
    profile: fields(now.profile, initial.profile, w.profile),
    race: fields(now.race, initial.race, w.race),
    strategy: fields(now.strategy, initial.strategy, w.strategy),
    report: fields(now.report, initial.report, w.report),
    ownershipConfirmed: keep('ownershipConfirmed'),
    lat: keep('lat'),
    lon: keep('lon'),
    stops: keep('stops'),
    features: keep('features'),
    course,
    courseFile,
    forecast,
    ...(course && courseFile ? { courseStatus: `Restored ${courseFile.name} · saved on this device.` } : {}),
    ...(forecast ? { weatherStatus: `Saved forecast for ${forecast.date} at ${forecast.start}.`, routeWeatherStatus: `Saved forecast restored, checked ${new Date(forecast.checkedAt).toLocaleString()}. Conditions may have changed.` } : {}),
  });
}

function refreshIfStale(): void {
  const { forecast, race, refreshForecast } = useStore.getState();
  if (!forecast || !navigator.onLine) return;
  const interval = refreshIntervalMs(race.date, race.start);
  if (interval && Date.now() - Date.parse(forecast.checkedAt) > interval) void refreshForecast();
}

/** Write any pending change now. */
export function flushWorkspace(): Promise<void> {
  if (!timer) return writing;
  clearTimeout(timer);
  timer = null;
  const s = useStore.getState();
  const strategy = computeStrategy(s);
  const workspace: Workspace = {
    savedAt: new Date().toISOString(),
    profile: s.profile, race: s.race, strategy: s.strategy, report: s.report,
    ownershipConfirmed: s.ownershipConfirmed, lat: s.lat, lon: s.lon,
    course: s.course, courseFile: s.courseFile, stops: s.stops, features: s.features, forecast: s.forecast,
    raceId: s.raceId, otherRaces: s.otherRaces,
    result: strategy.kind === 'ready' ? strategy.result : null,
  };
  writing = writing.then(() =>
    storage.saveWorkspace(workspace).catch((e) => {
      // Never leave the user thinking unsaved work is safe.
      const why = 'Latest changes are NOT saved: ' + (e instanceof Error ? e.message : String(e));
      useStore.setState({ storageMode: why, courseStatus: why });
    }),
  );
  return writing;
}

useStore.subscribe((state, previous) => {
  if (!autosave || SAVED_KEYS.every((k) => state[k] === previous[k])) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushWorkspace(), 300);
});
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => void flushWorkspace());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushWorkspace();
  });
}
