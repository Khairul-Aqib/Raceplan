import type { Activity } from '../domain/types';
import { browserHistory, type LoadOutcome, type SaveOutcome } from './history';
import { KEYS, readJson, readString, setPrefMirror, writeString } from './prefs';
import { openDatabase, type Db } from './db/client';
import type { SyncResult } from './db/repo';

/**
 * The app's history storage: SQLite (OPFS) when this browser supports it, with the
 * 0.9.32 IndexedDB/localStorage copy still written alongside. That copy is what a
 * second tab, or a browser without OPFS, reads and writes; SQLite catches up on the
 * next load. It stays until the SQLite copy has been verified on real devices.
 */
export const CLEARED_KEY = 'raceplan_history_cleared_at';
export const SQLITE_MODE = 'SQLite (OPFS)';

export interface StorageLoad extends LoadOutcome {
  backend: string;
  /** True when settings missing from localStorage were recovered from SQLite. */
  restoredPrefs: boolean;
}

const PREF_KEYS: string[] = [KEYS.fuel, KEYS.training, KEYS.theme, KEYS.raceFormat];
let db: Db | null = null;
let opening: Promise<Db> | null = null;

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function mirrorPref(key: string, value: string) {
  if (!db) return;
  if (PREF_KEYS.includes(key)) void db.call({ op: 'pref', key, value }).catch(() => {});
  else if (key === KEYS.weather) void db.call({ op: 'weather', snapshots: JSON.parse(value) }).catch(() => {});
}

export const storage = {
  async load(): Promise<StorageLoad> {
    const legacy = await browserHistory.load();
    try {
      opening ??= openDatabase();
      db = await opening;
      setPrefMirror(mirrorPref);
      void navigator.storage.persist?.().catch(() => {});
      const prefs: Record<string, string> = {};
      for (const key of PREF_KEYS) {
        const value = readString(key, '');
        if (value) prefs[key] = value;
      }
      const res = await db.call<SyncResult>({
        op: 'sync',
        legacy: {
          activities: legacy.activities,
          savedAt: legacy.savedAt,
          clearedAt: readString(CLEARED_KEY, '') || null,
          prefs,
          weather: readJson(KEYS.weather, []),
        },
      });
      let restoredPrefs = false;
      for (const [key, value] of Object.entries(res.prefs)) {
        if (!prefs[key]) restoredPrefs = writeString(key, value) || restoredPrefs;
      }
      if (res.weather.length && !readString(KEYS.weather, '')) restoredPrefs = writeString(KEYS.weather, JSON.stringify(res.weather)) || restoredPrefs;
      return { activities: res.activities, savedAt: res.savedAt, source: res.activities.length ? SQLITE_MODE : null, errors: [], backend: SQLITE_MODE, restoredPrefs };
    } catch (e) {
      db = null;
      return { ...legacy, errors: [...legacy.errors, 'SQLite unavailable: ' + message(e)], backend: 'IndexedDB (SQLite unavailable)', restoredPrefs: false };
    }
  },

  async save(activities: Activity[]): Promise<SaveOutcome & { backend: string }> {
    const savedAt = new Date().toISOString();
    const legacy = await browserHistory.save(activities, savedAt);
    let sqlite = '';
    let sqliteSaved = false;
    if (db) {
      try {
        await db.call({ op: 'save', activities, savedAt });
        sqliteSaved = true;
        sqlite = 'SQLite verified; ';
      } catch (e) {
        sqlite = 'SQLite write failed: ' + message(e) + '; ';
      }
    }
    const backend = sqliteSaved ? SQLITE_MODE : legacy.indexedSaved ? 'IndexedDB' : legacy.localSaved ? 'browser storage' : 'unavailable';
    return { ...legacy, ok: sqliteSaved || legacy.ok, message: sqlite + legacy.message, backend };
  },

  async clear(): Promise<void> {
    const at = new Date().toISOString();
    writeString(CLEARED_KEY, at);
    await browserHistory.clear();
    if (db) await db.call({ op: 'save', activities: [], savedAt: at }).catch(() => {});
  },
};
