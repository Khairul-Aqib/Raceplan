/**
 * Everything the athlete has set up apart from activity history and preferences.
 * `localWorkspace` is the device copy (IndexedDB, else localStorage).
 */
import type { Course, Feature, RouteForecast, Stop } from '../domain/types';
import type { SimulationResult } from '../domain/simulation';
import type { Profile, RaceSettings, ReportInputs, StrategyInputs } from '../state/store';
import { openDb } from './history';

/** Everything that belongs to one race. Profile, activities and fuel are shared by all. */
export interface RaceRecord {
  id: string;
  race: RaceSettings;
  strategy: StrategyInputs;
  report: ReportInputs;
  lat: string;
  lon: string;
  course: Course | null;
  /** The uploaded GPX, kept so the course can be re-analysed later. */
  courseFile: { name: string; gpx: string } | null;
  stops: Stop[];
  features: Feature[];
  forecast: RouteForecast | null;
}

/** The open race's fields sit at the top level; the rest are in otherRaces. */
export interface Workspace extends Omit<RaceRecord, 'id'> {
  savedAt: string;
  profile: Profile;
  ownershipConfirmed: boolean;
  /** Absent in data saved before more than one race was supported. */
  raceId?: string;
  otherRaces?: RaceRecord[];
  /** The plan as generated at save time. The app recalculates it from the inputs above. */
  result: SimulationResult | null;
}

const KEY = 'raceplan_workspace_v1';
const STORE = 'activity_history'; // the existing 0.9.32 store; this record has its own id

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result as T);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Could not access the local database'));
    });
  } finally {
    db.close();
  }
}

export const localWorkspace = {
  async load(): Promise<Workspace | null> {
    const found: Workspace[] = [];
    try {
      const record = await idb<{ workspace?: Workspace } | undefined>('readonly', (s) => s.get('workspace'));
      if (record?.workspace) found.push(record.workspace);
    } catch {
      /* try localStorage */
    }
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) found.push(JSON.parse(raw));
    } catch {
      /* unreadable copy */
    }
    return found.sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null;
  },

  async clear(): Promise<void> {
    localStorage.removeItem(KEY);
    await idb('readwrite', (s) => s.delete('workspace')).catch(() => {});
  },

  /** Throws when neither store accepts the write. */
  async save(workspace: Workspace): Promise<void> {
    try {
      await idb('readwrite', (s) => s.put({ id: 'workspace', workspace }));
    } catch {
      localStorage.setItem(KEY, JSON.stringify(workspace));
    }
  },
};
