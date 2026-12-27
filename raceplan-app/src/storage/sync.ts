/**
 * Two-way sync for one account. Each device remembers, per snapshot, the cloud copy
 * it last saw (savedAt) and what the data was then (hash). That tells apart "only I
 * changed", "only another device changed" and "both changed", which are merged.
 */
import { head, readSnapshot, writeSnapshot, type DocStore, type SnapshotName } from './cloud';

export interface Seen { savedAt: string; hash: string }

/** Key-order independent, so the same data always hashes the same. */
export function hash(value: unknown): string {
  const text = JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${text.length}-${(h >>> 0).toString(36)}`;
}

const later = (than: string) => new Date(Math.max(Date.now(), Date.parse(than) + 1)).toISOString();

async function upload<T>(docs: DocStore, name: SnapshotName, data: T, after: string | undefined, digest: (d: T) => string): Promise<Seen> {
  const savedAt = after ? later(after) : new Date().toISOString();
  await writeSnapshot(docs, name, { savedAt, data });
  return { savedAt, hash: digest(data) };
}

export async function syncOne<T>(options: {
  docs: DocStore;
  name: SnapshotName;
  local: T | null;
  seen: Seen | undefined;
  merge: (local: T, cloud: T) => T;
  digest?: (data: T) => string;
}): Promise<{ apply: T | null; seen: Seen | undefined }> {
  const { docs, name, local, seen, merge, digest = hash } = options;
  const top = await docs.get(head(name));
  // A copy seen before and now gone means the account was deleted elsewhere: do not put it back.
  if (!top) return { apply: null, seen: local === null || seen ? seen : await upload(docs, name, local, undefined, digest) };
  const changedHere = local !== null && digest(local) !== seen?.hash;
  if (top.savedAt === seen?.savedAt) {
    return { apply: null, seen: changedHere ? await upload(docs, name, local!, top.savedAt, digest) : seen };
  }
  const cloud = (await readSnapshot<T>(docs, name))!;
  const result = changedHere ? merge(local!, cloud.data) : cloud.data;
  const next = digest(result) === digest(cloud.data) ? { savedAt: cloud.savedAt, hash: digest(result) } : await upload(docs, name, result, cloud.savedAt, digest);
  return { apply: local !== null && digest(local) === digest(result) ? null : result, seen: next };
}

/** Upload a change made on this device. False when another device has written since. */
export async function pushOne<T>(docs: DocStore, name: SnapshotName, data: T, seen: Seen | undefined, digest: (d: T) => string = hash): Promise<Seen | false> {
  const top = await docs.get(head(name));
  if (top?.savedAt !== seen?.savedAt) return false;
  if (seen && digest(data) === seen.hash) return seen;
  return upload(docs, name, data, top?.savedAt, digest);
}
