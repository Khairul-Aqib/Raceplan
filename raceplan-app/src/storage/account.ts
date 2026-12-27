/**
 * Email and password account, required to open the app once Firebase is configured.
 * Signed in, the device copy and Firestore are kept in step.
 */
import type { SnapshotName } from './cloud';
import * as device from './device';
import { historyDigest, mergeHistory, mergePrefs, mergeWorkspace, workspaceDigest } from './merge';
import { pushOne, syncOne, hash, type Seen } from './sync';
import { localWorkspace } from './workspace';
import type { User } from './firebase';

export type CloudStatus = 'signed out' | 'syncing' | 'up to date' | 'changed on another device' | 'failed';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const accountsAvailable = env.MODE !== 'test' && Object.values(config).every(Boolean);

const SYNC_KEY = 'raceplan_sync_v1';
type Meta = { uid?: string } & Partial<Record<SnapshotName, Seen>>;
const readMeta = (): Meta => {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY) || '{}'); } catch { return {}; }
};
const writeMeta = (meta: Meta) => {
  try { localStorage.setItem(SYNC_KEY, JSON.stringify(meta)); } catch { /* sync runs again next load */ }
};

interface Hooks {
  onState: (email: string | null, status: CloudStatus) => void;
  /** Save anything still pending before the device copy is read. */
  flush: () => Promise<void>;
  /** The device copy was replaced, so the app must load it again. */
  reload: () => void;
  /** Stop saving, so data that is being erased is not written back. */
  halt: () => void;
}
let hooks: Hooks;
let user: User | null = null;
let synced = false; // uploads wait until this session has merged with the cloud
let queue: Promise<unknown> = Promise.resolve();

let firebase: ReturnType<typeof load> | null = null;
function load() {
  return import('./firebase').then((m) => m.startFirebase(config as Record<string, string>));
}
const connect = () => (firebase ??= load().catch((e) => { firebase = null; throw e; }));

const status = (s: CloudStatus) => hooks?.onState(user?.email ?? null, s);
const enqueue = (work: () => Promise<void>) => {
  queue = queue.then(work).catch(() => status('failed')); // the device copy is intact
  return queue;
};

async function sync() {
  if (!user) return;
  status('syncing');
  const meta = readMeta();
  if (meta.uid && meta.uid !== user.uid) {
    if (!window.confirm("This device holds another account's data. Replace it with this account's data? The other account keeps what it had backed up.")) {
      await (await connect()).signOut();
      return;
    }
    await device.wipeDevice();
    for (const name of ['history', 'workspace', 'prefs'] as const) delete meta[name];
  }
  meta.uid = user.uid;
  const docs = (await connect()).docs(user.uid);
  await hooks.flush();

  const history = await syncOne({ docs, name: 'history', local: await device.readHistory(), seen: meta.history, merge: mergeHistory, digest: historyDigest });
  if (history.apply) await device.writeHistory(history.apply);
  meta.history = history.seen;
  writeMeta(meta);

  const workspace = await syncOne({ docs, name: 'workspace', local: await localWorkspace.load(), seen: meta.workspace, merge: mergeWorkspace, digest: workspaceDigest });
  if (workspace.apply) await device.writeWorkspaceCopy(workspace.apply);
  meta.workspace = workspace.seen;
  writeMeta(meta);

  const prefs = await syncOne({ docs, name: 'prefs', local: device.readPrefValues(), seen: meta.prefs, merge: mergePrefs });
  if (prefs.apply) device.writePrefs(prefs.apply);
  meta.prefs = prefs.seen;
  writeMeta(meta);

  synced = true;
  status('up to date');
  if (history.apply || workspace.apply || prefs.apply) hooks.reload();
}

let watching = false;
function watch(fb: Awaited<ReturnType<typeof load>>) {
  if (watching || !hooks) return;
  watching = true;
  fb.onUser((u) => {
    const isNew = u?.uid !== user?.uid;
    user = u;
    if (!u) { synced = false; status('signed out'); }
    else if (isNew) { synced = false; status('syncing'); void enqueue(sync); }
  });
  window.addEventListener('online', () => { if (user && !synced) void enqueue(sync); });
}

/** Call once the app has loaded its own data. */
export async function startAccount(next: Hooks): Promise<void> {
  hooks = next;
  if (!accountsAvailable) return;
  try {
    watch(await connect());
  } catch {
    hooks.onState(null, 'failed');
  }
}

/** A change was saved on this device. */
export function changed(name: SnapshotName): void {
  if (!accountsAvailable || !user) return;
  void enqueue(async () => {
    if (!user || !synced) return;
    const meta = readMeta();
    const data: any = name === 'history' ? await device.readHistory() : name === 'workspace' ? await localWorkspace.load() : device.readPrefValues();
    if (data === null) return;
    const seen = await pushOne(( await connect()).docs(user.uid), name, data, meta[name], (name === 'workspace' ? workspaceDigest : name === 'history' ? historyDigest : hash) as (d: any) => string);
    if (seen === false) { synced = false; status('changed on another device'); return; }
    writeMeta({ ...meta, [name]: seen });
    status('up to date');
  });
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/wrong-password': 'Password is incorrect.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/weak-password': 'Use a password of at least 6 characters.',
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Try again when you are online.',
  'auth/operation-not-allowed': 'Email sign-in is not switched on for this Firebase project.',
};

/** Returns an error message, or null on success. */
export async function authAction(action: 'signIn' | 'signUp' | 'reset' | 'signOut', email = '', password = ''): Promise<string | null> {
  try {
    const fb = await connect();
    watch(fb); // in case the first connection at startup failed
    if (action === 'signOut') await fb.signOut();
    else if (action === 'reset') await fb.reset(email.trim());
    else await fb[action](email.trim(), password);
    return null;
  } catch (e: any) {
    return MESSAGES[e?.code] ?? 'Something went wrong. Try again.';
  }
}

/** Erase the account, its cloud backup and this device's data. Returns an error message, or does not return. */
export async function deleteAccount(password: string): Promise<string | null> {
  try {
    const fb = await connect();
    const who = fb.user();
    if (!who) return 'Sign in again, then delete the account.';
    await fb.confirmPassword(password); // nothing is removed unless this passes
    // Queued behind any upload in progress, so it cannot recreate what is deleted.
    const removal = queue.then(async () => {
      synced = false;
      await fb.deleteData(who.uid);
      writeMeta({ uid: who.uid }); // if the last step fails, the next load uploads again
      await fb.deleteUser();
    });
    queue = removal.catch(() => {});
    await removal;
  } catch (e: any) {
    if (e?.code === 'auth/invalid-credential') return 'Password is incorrect.';
    return MESSAGES[e?.code] ?? 'Could not delete the account. Try again.';
  }
  hooks.halt();
  await device.wipeDevice();
  localStorage.removeItem(SYNC_KEY);
  localStorage.removeItem('raceplan_signed_in');
  window.location.reload();
  return null;
}
