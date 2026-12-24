import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm';
import type { Activity } from '../../domain/types';
import { addWeather, openSchema, saveActivities, setPreference, syncFromLegacy, type LegacyData } from './repo';

export type Request =
  | { op: 'open' }
  | { op: 'sync'; legacy: LegacyData }
  | { op: 'save'; activities: Activity[]; savedAt: string }
  | { op: 'pref'; key: string; value: string }
  | { op: 'weather'; snapshots: LegacyData['weather'] };

let db: Database | null = null;

async function open(): Promise<void> {
  if (db) return;
  const sqlite3 = await sqlite3InitModule();
  // "opfs-sahpool" needs no COOP/COEP headers. It allows one connection, so a second
  // tab fails here; retry briefly in case a reloading page has not released it yet.
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      // Without this flag a failed install is cached and every retry fails. The package types omit it.
      // preserveOnInitFailure: the default deletes the whole database when opening fails.
      const options = { name: 'raceplan', forceReinitIfPreviouslyFailed: true, preserveOnInitFailure: true };
      const pool = await sqlite3.installOpfsSAHPoolVfs(options);
      const opened = new pool.OpfsSAHPoolDb('/raceplan.sqlite3');
      openSchema(opened);
      db = opened;
      return;
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw lastError;
}

async function handle(req: Request): Promise<unknown> {
  await open();
  const d = db!;
  switch (req.op) {
    case 'open': return null;
    case 'sync': return syncFromLegacy(d, req.legacy);
    case 'save': return saveActivities(d, req.activities, req.savedAt);
    case 'pref': return setPreference(d, req.key, req.value);
    case 'weather': return addWeather(d, req.snapshots);
  }
}

// One request at a time, in the order sent.
let queue: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent<Request & { id: number }>) => {
  const { id } = e.data;
  queue = queue.then(async () => {
    try {
      self.postMessage({ id, ok: true, result: await handle(e.data) });
    } catch (err) {
      self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
};
