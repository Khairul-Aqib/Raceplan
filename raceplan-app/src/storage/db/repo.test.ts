// @vitest-environment node
import sqlite3InitModule, { type Database } from '@sqlite.org/sqlite-wasm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Activity } from '../../domain/types';
import { loadActivities, openSchema, saveActivities, syncFromLegacy, type LegacyData } from './repo';

const sqlite3 = await sqlite3InitModule();
const activity = (n: number, extra: Partial<Activity> = {}) =>
  ({ name: `run ${n}`, sportName: 'Running', activityDate: `2026-01-0${n}`, duration: 100 * n, distance: n, fingerprint: `fp${n}`, ...extra }) as Activity;
const legacy = (patch: Partial<LegacyData> = {}): LegacyData => ({ activities: [], savedAt: null, clearedAt: null, prefs: {}, weather: [], ...patch });

let db: Database;
beforeEach(() => {
  db = new sqlite3.oo1.DB(':memory:');
  openSchema(db);
});

describe('schema', () => {
  it('creates the 13 tables and can be reopened', () => {
    openSchema(db);
    expect(db.selectValue("SELECT count(*) FROM sqlite_master WHERE type = 'table'")).toBe(13);
    expect(db.selectValue('PRAGMA user_version')).toBe(1);
    expect(db.selectValue('PRAGMA foreign_keys')).toBe(1);
  });
});

describe('migration from the legacy stores', () => {
  const data = legacy({
    activities: [activity(2), activity(1)],
    savedAt: '2026-02-01T00:00:00.000Z',
    prefs: { raceplan_theme: 'field', raceplanFuelProfile: '{"name":"Gel","carbs":"25"}' },
    weather: [{ checkedAt: '2026-02-01T00:00:00.000Z', date: '2026-03-01' }],
  });

  it('copies activities, preferences and weather unchanged', () => {
    const res = syncFromLegacy(db, data);
    expect(res.migratedNow).toBe(true);
    expect(res.activities).toEqual(data.activities);
    expect(res.prefs).toEqual(data.prefs);
    expect(res.weather).toEqual(data.weather);
  });

  it('is repeatable without duplicates', () => {
    syncFromLegacy(db, data);
    const again = syncFromLegacy(db, data);
    expect(again.migratedNow).toBe(false);
    expect(again.activities.length).toBe(2);
    expect(db.selectValue('SELECT count(*) FROM weather_snapshots')).toBe(1);
  });

  it('keeps every record when two legacy activities look identical', () => {
    const twin = activity(1, { fingerprint: undefined });
    expect(syncFromLegacy(db, legacy({ activities: [twin, twin], savedAt: data.savedAt })).activities.length).toBe(2);
  });

  it('rolls back completely when it fails part way', () => {
    const broken = legacy({ activities: [activity(1)], savedAt: data.savedAt, weather: [{ checkedAt: 'x', date: {} as string }] });
    expect(() => syncFromLegacy(db, broken)).toThrow();
    expect(db.selectValue('SELECT count(*) FROM activities')).toBe(0);
    expect(syncFromLegacy(db, data).activities.length).toBe(2);
  });

  it('keeps SQLite when the legacy copy is older or gone', () => {
    saveActivities(db, [activity(1), activity(2), activity(3)], '2026-03-01T00:00:00.000Z');
    expect(syncFromLegacy(db, data).activities.length).toBe(3);
    expect(syncFromLegacy(db, legacy()).activities.length).toBe(3);
  });

  it('picks up changes and clears made while SQLite was unavailable', () => {
    syncFromLegacy(db, data);
    const newer = legacy({ activities: [activity(1), activity(2), activity(3)], savedAt: '2026-04-01T00:00:00.000Z' });
    expect(syncFromLegacy(db, newer).activities.length).toBe(3);
    expect(syncFromLegacy(db, legacy({ clearedAt: '2026-05-01T00:00:00.000Z' })).activities).toEqual([]);
  });

  it('keeps attached source files when history is saved again', () => {
    saveActivities(db, [activity(1)], '2026-03-01T00:00:00.000Z');
    db.exec("INSERT INTO activity_files (id, activity_id, name) VALUES ('f', 'fp1', 'a.fit')");
    saveActivities(db, [activity(2), activity(1)], '2026-03-02T00:00:00.000Z');
    expect(db.selectValue('SELECT count(*) FROM activity_files')).toBe(1);
    expect(loadActivities(db).map((a) => a.name)).toEqual(['run 2', 'run 1']);
  });
});
