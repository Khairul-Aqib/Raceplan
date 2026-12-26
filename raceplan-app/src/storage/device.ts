/** The on-device copy of each snapshot, as account sync sees it. */
import type { Activity } from '../domain/types';
import { browserHistory } from './history';
import { KEYS, readString, writeString } from './prefs';
import { localWorkspace, type Workspace } from './workspace';

export const CLEARED_KEY = 'raceplan_history_cleared_at';
export const PREF_KEYS: string[] = [KEYS.fuel, KEYS.training, KEYS.theme, KEYS.raceFormat, KEYS.weather];

export async function readHistory(): Promise<Activity[] | null> {
  const local = await browserHistory.load();
  if (local.savedAt) return local.activities;
  return readString(CLEARED_KEY, '') ? [] : null;
}

export function readPrefValues(): Record<string, string> | null {
  const prefs: Record<string, string> = {};
  for (const key of PREF_KEYS) {
    const value = readString(key, '');
    if (value) prefs[key] = value;
  }
  return Object.keys(prefs).length ? prefs : null;
}

export async function writeHistory(activities: Activity[]): Promise<void> {
  const res = await browserHistory.save(activities);
  if (!res.ok) throw new Error(res.message);
}
export const writeWorkspaceCopy = (workspace: Workspace) => localWorkspace.save({ ...workspace, savedAt: new Date().toISOString() });
export const writePrefs = (prefs: Record<string, string>) => Object.entries(prefs).forEach(([k, v]) => writeString(k, v));

/** Remove this device's data, before loading a different account's. */
export async function wipeDevice(): Promise<void> {
  await browserHistory.clear();
  await localWorkspace.clear();
  for (const key of [...PREF_KEYS, CLEARED_KEY]) localStorage.removeItem(key);
}
