// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Activity } from '../domain/types';
import { readSnapshot, type DocStore } from './cloud';
import { mergeHistory, mergeWorkspace, racesOf } from './merge';
import { pushOne, syncOne, type Seen } from './sync';
import type { Workspace } from './workspace';

function memory(): DocStore {
  const docs = new Map<string, Record<string, any>>();
  return { get: async (p) => docs.get(p) ?? null, set: async (p, v) => void docs.set(p, v), remove: async (p) => void docs.delete(p) };
}
const union = (a: number[], b: number[]) => [...new Set([...b, ...a])];
const phone = (docs: DocStore) => {
  const me = { data: null as number[] | null, seen: undefined as Seen | undefined };
  return Object.assign(me, {
    async sync() {
      const res = await syncOne({ docs, name: 'history', local: me.data, seen: me.seen, merge: union });
      if (res.apply) me.data = res.apply;
      me.seen = res.seen;
    },
  });
};

describe('account sync', () => {
  it('uploads from the first device and restores on a new one', async () => {
    const docs = memory();
    const a = phone(docs), b = phone(docs);
    a.data = [1];
    await a.sync();
    await b.sync();
    expect(b.data).toEqual([1]);
  });

  it('merges a device that already had its own data, and passes on later deletions', async () => {
    const docs = memory();
    const a = phone(docs), b = phone(docs);
    a.data = [1];
    b.data = [2];
    await a.sync();
    await b.sync();
    expect(b.data).toEqual([1, 2]);
    await a.sync();
    expect(a.data).toEqual([1, 2]);
    a.data = [2]; // deleted 1
    await a.sync();
    await b.sync();
    expect(b.data).toEqual([2]);
  });

  it('does not put a deleted cloud copy back from another device', async () => {
    const docs = memory();
    const a = phone(docs);
    a.data = [1];
    await a.sync();
    await docs.remove('snapshots/history'); // account deleted elsewhere
    expect(await pushOne(docs, 'history', [1, 2], a.seen)).toBe(false);
    await a.sync();
    expect(await docs.get('snapshots/history')).toBeNull();
    expect(a.data).toEqual([1]);
  });

  it('refuses to upload over another device and merges on the next load', async () => {
    const docs = memory();
    const a = phone(docs), b = phone(docs);
    a.data = [1];
    await a.sync();
    await b.sync();
    b.data = [1, 3];
    await b.sync();
    expect(await pushOne(docs, 'history', [1, 4], a.seen)).toBe(false);
    a.data = [1, 4];
    await a.sync();
    expect((await readSnapshot<number[]>(docs, 'history'))!.data.sort()).toEqual([1, 3, 4]);
  });
});

describe('merging', () => {
  const ws = (savedAt: string, raceName: string, patch: Partial<Workspace> = {}) =>
    ({
      savedAt, raceId: 'current', otherRaces: [], ownershipConfirmed: false,
      profile: { runnerName: 'Trail Runner', weight: '' },
      race: { raceName, date: '2027-01-17' }, course: null, stops: [], features: [],
      ...patch,
    }) as unknown as Workspace;

  it('keeps two different races that share the starting id, and drops blank ones', () => {
    const merged = mergeWorkspace(ws('2027-01-02', 'Mine'), ws('2027-01-01', 'Theirs'));
    expect(racesOf(merged).map((r) => r.race.raceName).sort()).toEqual(['Mine', 'Theirs']);
    expect(merged.race.raceName).toBe('Mine');
    expect(new Set(racesOf(merged).map((r) => r.id)).size).toBe(2);
    const blank = ws('2027-01-03', '', { race: { raceName: '', date: '' } as Workspace['race'] });
    expect(racesOf(mergeWorkspace(blank, ws('2027-01-01', 'Theirs'))).map((r) => r.race.raceName)).toEqual(['Theirs']);
  });

  it('does not let an untouched profile erase a filled one', () => {
    const filled = ws('2027-01-01', 'R', { profile: { runnerName: 'Aina', weight: '60' } as Workspace['profile'] });
    expect(mergeWorkspace(ws('2027-01-02', 'R'), filled).profile).toMatchObject({ runnerName: 'Aina', weight: '60' });
  });

  it('joins activity history without duplicates', () => {
    const a = (n: number) => ({ fingerprint: 'f' + n, activityDate: '2027-01-0' + n, duration: n }) as Activity;
    expect(mergeHistory([a(1), a(2)], [a(1)]).map((x) => x.fingerprint)).toEqual(['f1', 'f2']);
  });
});
