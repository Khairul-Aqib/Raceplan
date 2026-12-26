import type { Activity } from '../domain/types';

export const HISTORY_KEY = 'raceplan_activity_history_v094';
const DB_NAME = 'raceplan_local_data';
const STORE = 'activity_history';

export interface SaveOutcome { ok: boolean; indexedSaved: boolean; localSaved: boolean; count: number; message: string }
export interface LoadOutcome { activities: Activity[]; source: string | null; errors: string[]; savedAt: string | null }

/**
 * Persistence boundary for activity history. The browser implementation below uses
 * the same IndexedDB store and localStorage key as prototype 0.9.32, so existing
 * saved history carries over. The app reaches it through
 * `storage/index.ts`, which adds the cloud backup.
 */
export interface HistoryRepository {
  save(activities: Activity[], savedAt?: string): Promise<SaveOutcome>;
  load(): Promise<LoadOutcome>;
  clear(): Promise<void>;
}

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open local activity database'));
  });
}

async function idbGet(): Promise<any | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get('current');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Activity database read failed'));
    });
  } finally {
    db.close();
  }
}

async function idbPut(snapshot: { id: string; version: number; savedAt: string; activities: Activity[] }): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Activity database write failed'));
      tx.onabort = () => reject(tx.error || new Error('Activity database write aborted'));
    });
  } finally {
    db.close();
  }
  const check = await idbGet();
  if (!check || !Array.isArray(check.activities) || check.activities.length !== snapshot.activities.length) {
    throw new Error('IndexedDB verification did not match the saved activity count');
  }
}

export const browserHistory: HistoryRepository = {
  async save(activities, savedAt = new Date().toISOString()) {
    const outcomes: string[] = [];
    let localSaved = false;
    let indexedSaved = false;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify({ version: '2.0', savedAt, activities }));
      const verify = JSON.parse(localStorage.getItem(HISTORY_KEY) || 'null');
      if (verify && Array.isArray(verify.activities) && verify.activities.length === activities.length) {
        localSaved = true;
        outcomes.push('browser storage verified');
      } else outcomes.push('browser storage verification failed');
    } catch (e) {
      outcomes.push('browser storage unavailable: ' + (e instanceof Error ? e.message : 'write failed'));
    }
    try {
      await idbPut({ id: 'current', version: 2, savedAt, activities });
      indexedSaved = true;
      outcomes.push('IndexedDB verified');
    } catch (e) {
      outcomes.push('IndexedDB unavailable: ' + (e instanceof Error ? e.message : 'write failed'));
    }
    return { ok: indexedSaved || localSaved, indexedSaved, localSaved, count: activities.length, message: outcomes.join('; ') };
  },

  async load() {
    const candidates: { source: string; activities: Activity[]; savedAt: number }[] = [];
    const errors: string[] = [];
    const accept = (c: any, source: string) => {
      if (!c || !Array.isArray(c.activities)) return;
      candidates.push({ source, activities: c.activities.filter((a: unknown) => a && typeof a === 'object'), savedAt: Date.parse(c.savedAt || '') || 0 });
    };
    try {
      accept(await idbGet(), 'IndexedDB');
    } catch (e) {
      errors.push('IndexedDB: ' + (e instanceof Error ? e.message : 'read failed'));
    }
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) accept(JSON.parse(raw), 'browser storage');
    } catch (e) {
      errors.push('browser storage: ' + (e instanceof Error ? e.message : 'read failed'));
    }
    // Prefer the valid snapshot with the most activities, then the newest.
    candidates.sort((a, b) => b.activities.length - a.activities.length || b.savedAt - a.savedAt);
    const best = candidates[0];
    return { activities: best ? best.activities : [], source: best ? best.source : null, errors, savedAt: best ? new Date(best.savedAt).toISOString() : null };
  },

  async clear() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      /* ignore */
    }
    try {
      const db = await openDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete('current');
        tx.oncomplete = tx.onerror = tx.onabort = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      /* ignore */
    }
  },
};

export function buildBackup(activities: Activity[]): string {
  return JSON.stringify({ app: 'RACEPLAN', backupVersion: 2, createdAt: new Date().toISOString(), activities }, null, 2);
}

/** Validate a RACEPLAN history backup and return its activities. Throws on invalid input. */
export function parseBackup(text: string): Activity[] {
  const backup = JSON.parse(text);
  if (backup.app !== 'RACEPLAN' || !Array.isArray(backup.activities)) throw new Error('This is not a valid RACEPLAN history backup.');
  return backup.activities.filter((a: unknown) => a && typeof a === 'object');
}
