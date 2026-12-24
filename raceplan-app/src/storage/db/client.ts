import type { Request } from './worker';

export interface Db {
  call<T = void>(req: Request): Promise<T>;
}

/** Start the database worker. Rejects when SQLite cannot be stored persistently here. */
export async function openDatabase(): Promise<Db> {
  if (typeof Worker === 'undefined' || !navigator.storage?.getDirectory) throw new Error('this browser has no OPFS storage');
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  let next = 0;
  worker.onmessage = (e) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.ok) p.resolve(e.data.result);
    else p.reject(new Error(e.data.error));
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'database worker failed'));
    pending.clear();
  };
  const db: Db = {
    call: (req) =>
      new Promise((resolve, reject) => {
        const id = ++next;
        pending.set(id, { resolve, reject });
        worker.postMessage({ ...req, id });
      }),
  };
  try {
    await db.call({ op: 'open' });
  } catch (e) {
    worker.terminate();
    throw e;
  }
  return db;
}
