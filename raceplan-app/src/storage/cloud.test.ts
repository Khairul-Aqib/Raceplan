// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PART_BYTES, readSnapshot, writeSnapshot, type DocStore } from './cloud';

function memory() {
  const docs = new Map<string, Record<string, any>>();
  let failOn = '';
  const store: DocStore = {
    get: async (p) => docs.get(p) ?? null,
    set: async (p, v) => {
      if (failOn && p === failOn) throw new Error('offline');
      docs.set(p, v);
    },
    remove: async (p) => void docs.delete(p),
  };
  return { docs, store, fail: (p: string) => (failOn = p) };
}
const big = () => ({ noise: randomBytes(2_000_000).toString('base64') }); // too large for one document

describe('cloud snapshots', () => {
  it('splits large data into parts under the Firestore limit and reads it back', async () => {
    const { docs, store } = memory();
    const data = big();
    await writeSnapshot(store, 'workspace', { savedAt: '2026-01-01T00:00:00.000Z', data });
    const parts = [...docs].filter(([k]) => k.includes('/parts/'));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every(([, v]) => v.data.length <= PART_BYTES)).toBe(true);
    expect((await readSnapshot(store, 'workspace'))!.data).toEqual(data);
  });

  it('never replaces a newer copy, and removes old parts when it does replace one', async () => {
    const { docs, store } = memory();
    await writeSnapshot(store, 'history', { savedAt: '2026-02-01T00:00:00.000Z', data: [1] });
    await writeSnapshot(store, 'history', { savedAt: '2026-01-01T00:00:00.000Z', data: [] });
    expect((await readSnapshot(store, 'history'))!.data).toEqual([1]);
    await writeSnapshot(store, 'history', { savedAt: '2026-03-01T00:00:00.000Z', data: [2] });
    expect((await readSnapshot(store, 'history'))!.data).toEqual([2]);
    expect(docs.size).toBe(2);
  });

  it('keeps the previous copy when an upload is interrupted', async () => {
    const { store, fail } = memory();
    await writeSnapshot(store, 'history', { savedAt: '2026-01-01T00:00:00.000Z', data: [1] });
    fail('snapshots/history');
    await expect(writeSnapshot(store, 'history', { savedAt: '2026-02-01T00:00:00.000Z', data: [2] })).rejects.toThrow();
    expect((await readSnapshot(store, 'history'))!.data).toEqual([1]);
  });
});
