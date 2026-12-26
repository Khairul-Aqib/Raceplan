/**
 * Cloud copy of the on-device data in Firestore. Each named snapshot is gzipped JSON
 * split into parts, because one Firestore document holds at most 1 MiB:
 *   users/{uid}/snapshots/{name}                 head: savedAt, version, parts
 *   users/{uid}/snapshots/{name}/parts/{v}-{i}   data
 * Parts are written before the head, so an interrupted upload leaves the old copy intact.
 */
export interface DocStore {
  get(path: string): Promise<Record<string, any> | null>;
  set(path: string, value: Record<string, any>): Promise<void>;
  remove(path: string): Promise<void>;
}

export type SnapshotName = 'history' | 'workspace' | 'prefs';
export interface Snapshot<T> { savedAt: string; data: T }

export const PART_BYTES = 900_000;

const pipe = async (bytes: BlobPart, through: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());

export const head = (name: string) => `snapshots/${name}`;
const part = (name: string, version: string, i: number) => `snapshots/${name}/parts/${version}-${i}`;

export async function readSnapshot<T>(docs: DocStore, name: SnapshotName): Promise<Snapshot<T> | null> {
  const h = await docs.get(head(name));
  if (!h) return null;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < h.parts; i++) {
    const p = await docs.get(part(name, h.version, i));
    if (!p) throw new Error('The cloud copy is incomplete');
    chunks.push(p.data);
  }
  const json = await pipe(new Blob(chunks as BlobPart[]), new DecompressionStream('gzip'));
  return { savedAt: h.savedAt, data: JSON.parse(new TextDecoder().decode(json)) };
}

/** Upload unless the cloud already holds something at least as new. */
export async function writeSnapshot(docs: DocStore, name: SnapshotName, snapshot: Snapshot<unknown>): Promise<void> {
  const old = await docs.get(head(name));
  if (old && old.savedAt >= snapshot.savedAt) return;
  const bytes = await pipe(JSON.stringify(snapshot.data), new CompressionStream('gzip'));
  const parts = Math.ceil(bytes.length / PART_BYTES);
  const version = `${Date.parse(snapshot.savedAt)}-${Math.random().toString(36).slice(2, 8)}`;
  for (let i = 0; i < parts; i++) await docs.set(part(name, version, i), { data: bytes.slice(i * PART_BYTES, (i + 1) * PART_BYTES) });
  await docs.set(head(name), { savedAt: snapshot.savedAt, version, parts });
  for (let i = 0; i < (old?.parts ?? 0); i++) await docs.remove(part(name, old!.version, i));
}
