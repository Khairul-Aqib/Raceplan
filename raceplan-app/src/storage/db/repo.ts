import type { Database } from '@sqlite.org/sqlite-wasm';
import type { Activity } from '../../domain/types';
import { activityIdentity } from '../../domain/activity';
import { MIGRATIONS } from './schema';

/** What the old stores (IndexedDB and localStorage) hold at startup. */
export interface LegacyData {
  activities: Activity[];
  /** When the legacy history snapshot was written; null when there is none. */
  savedAt: string | null;
  /** Set when history was cleared while SQLite was not available. */
  clearedAt: string | null;
  /** Raw localStorage strings, keyed by their localStorage key. */
  prefs: Record<string, string>;
  weather: { checkedAt?: string; date?: string }[];
}

export interface SyncResult {
  activities: Activity[];
  savedAt: string | null;
  /** Preferences held in SQLite, so missing localStorage keys can be restored. */
  prefs: Record<string, string>;
  weather: unknown[];
  migratedNow: boolean;
}

export function openSchema(db: Database): void {
  db.exec('PRAGMA foreign_keys = ON');
  const version = db.selectValue('PRAGMA user_version') as number;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

const getMeta = (db: Database, key: string) => (db.selectValue('SELECT value FROM app_meta WHERE key = ?', [key]) as string | undefined) ?? null;
const setMeta = (db: Database, key: string, value: string) =>
  db.exec({ sql: 'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', bind: [key, value] });

/** Stable row ids: the file fingerprint when there is one, else the activity identity. */
function rowIds(activities: Activity[]): string[] {
  const seen = new Map<string, number>();
  return activities.map((a) => {
    const base = a.fingerprint || activityIdentity(a);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

export function loadActivities(db: Database): Activity[] {
  return db.selectValues('SELECT payload FROM activities ORDER BY position').map((p) => JSON.parse(p as string) as Activity);
}

/** Replace the history in one transaction, verifying it before commit. Upserts, so attached files survive. */
function writeActivities(db: Database, activities: Activity[], savedAt: string): void {
  const ids = rowIds(activities);
  db.exec({ sql: 'DELETE FROM activities WHERE id NOT IN (SELECT value FROM json_each(?))', bind: [JSON.stringify(ids)] });
  activities.forEach((a, i) => {
    db.exec({
      sql: `INSERT INTO activities (id, position, activity_date, sport_name, fingerprint, payload) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET position = excluded.position, activity_date = excluded.activity_date,
              sport_name = excluded.sport_name, fingerprint = excluded.fingerprint, payload = excluded.payload,
              updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
      bind: [ids[i], i, a.activityDate ?? null, a.sportName ?? null, a.fingerprint ?? null, JSON.stringify(a)],
    });
  });
  const stored = db.selectValues('SELECT payload FROM activities ORDER BY position');
  if (stored.length !== activities.length || stored.some((p, i) => p !== JSON.stringify(activities[i]))) {
    throw new Error('SQLite verification did not match the saved activities');
  }
  setMeta(db, 'history_saved_at', savedAt);
}

export function saveActivities(db: Database, activities: Activity[], savedAt: string): void {
  db.transaction(() => writeActivities(db, activities, savedAt));
}

export function setPreference(db: Database, key: string, value: string): void {
  db.exec({
    sql: `INSERT INTO app_preferences (key, value) VALUES (?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`,
    bind: [key, value],
  });
}

export function addWeather(db: Database, snapshots: LegacyData['weather']): void {
  for (const s of snapshots) {
    if (!s?.checkedAt) continue;
    db.exec({
      sql: 'INSERT OR IGNORE INTO weather_snapshots (id, race_date, checked_at, payload) VALUES (?, ?, ?, ?)',
      bind: [s.checkedAt, s.date ?? null, s.checkedAt, JSON.stringify(s)],
    });
  }
}

/**
 * Bring SQLite up to date with the legacy stores, atomically. The first run is the
 * migration. Later runs pick up anything written while SQLite was unavailable.
 * Legacy data is only read here, never deleted. Safe to run repeatedly.
 */
export function syncFromLegacy(db: Database, legacy: LegacyData): SyncResult {
  let migratedNow = false;
  db.transaction(() => {
    const mine = getMeta(db, 'history_saved_at');
    if (legacy.clearedAt && mine && legacy.clearedAt > mine) {
      writeActivities(db, [], legacy.clearedAt);
    }
    const current = getMeta(db, 'history_saved_at');
    if (legacy.savedAt !== null && (current === null || legacy.savedAt > current)) {
      writeActivities(db, legacy.activities, legacy.savedAt);
    }
    for (const [key, value] of Object.entries(legacy.prefs)) setPreference(db, key, value);
    addWeather(db, legacy.weather);
    if (!getMeta(db, 'migrated_at')) {
      setMeta(db, 'migrated_at', new Date().toISOString());
      migratedNow = true;
    }
  });
  const prefs: Record<string, string> = {};
  for (const r of db.selectObjects('SELECT key, value FROM app_preferences')) prefs[r.key as string] = r.value as string;
  return {
    activities: loadActivities(db),
    savedAt: getMeta(db, 'history_saved_at'),
    prefs,
    weather: db.selectValues('SELECT payload FROM weather_snapshots ORDER BY checked_at').slice(-10).map((p) => JSON.parse(p as string)),
    migratedNow,
  };
}
