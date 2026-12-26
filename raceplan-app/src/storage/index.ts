import type { Activity } from '../domain/types';
import { browserHistory, type LoadOutcome, type SaveOutcome } from './history';
import { setPrefMirror, writeString } from './prefs';
import { localWorkspace, type Workspace } from './workspace';
import { CLEARED_KEY } from './device';
import { changed } from './account';

/**
 * The app's storage. The device copy (IndexedDB and localStorage) is what the app
 * reads and writes. With an account, `account.ts` keeps Firestore in step with it.
 */
export interface StorageLoad extends LoadOutcome {
  backend: string;
}

export const storage = {
  async load(): Promise<StorageLoad> {
    void navigator.storage?.persist?.().catch(() => {});
    setPrefMirror(() => changed('prefs'));
    const local = await browserHistory.load();
    return { ...local, backend: local.source ?? 'IndexedDB' };
  },

  async save(activities: Activity[]): Promise<SaveOutcome & { backend: string }> {
    const res = await browserHistory.save(activities);
    if (res.ok) changed('history');
    const backend = res.indexedSaved ? 'IndexedDB' : res.localSaved ? 'browser storage' : 'unavailable';
    return { ...res, backend };
  },

  loadWorkspace: (): Promise<Workspace | null> => localWorkspace.load(),

  /** Throws when the data did not reach the device's storage. */
  async saveWorkspace(workspace: Workspace): Promise<void> {
    await localWorkspace.save(workspace);
    changed('workspace');
  },

  async clear(): Promise<void> {
    writeString(CLEARED_KEY, new Date().toISOString());
    await browserHistory.clear();
    changed('history');
  },
};
