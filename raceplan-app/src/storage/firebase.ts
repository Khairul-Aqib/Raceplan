/** The only file that touches the Firebase SDK. It is loaded on demand. */
import { initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, getAuth, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { Bytes, collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore, setDoc } from 'firebase/firestore';
import type { DocStore } from './cloud';

export interface User { uid: string; email: string }

export async function startFirebase(config: Record<string, string>) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  await auth.authStateReady();
  const asUser = (u: typeof auth.currentUser): User | null => (u ? { uid: u.uid, email: u.email ?? '' } : null);
  return {
    user: () => asUser(auth.currentUser),
    onUser: (fn: (user: User | null) => void) => onAuthStateChanged(auth, (u) => fn(asUser(u))),
    signIn: async (email: string, password: string) => void (await signInWithEmailAndPassword(auth, email, password)),
    signUp: async (email: string, password: string) => void (await createUserWithEmailAndPassword(auth, email, password)),
    reset: (email: string) => sendPasswordResetEmail(auth, email),
    signOut: () => signOut(auth),
    /** Firebase deletes an account only after a fresh password check. */
    confirmPassword: async (password: string) => void (await reauthenticateWithCredential(auth.currentUser!, EmailAuthProvider.credential(auth.currentUser!.email!, password))),
    async deleteData(uid: string) {
      for (const name of ['history', 'workspace', 'prefs']) {
        const top = `users/${uid}/snapshots/${name}`;
        // Listed rather than counted, so parts left by an interrupted upload go too.
        const parts = await getDocsFromServer(collection(db, `${top}/parts`));
        for (const part of parts.docs) await deleteDoc(part.ref);
        await deleteDoc(doc(db, top));
      }
    },
    deleteUser: () => deleteUser(auth.currentUser!),
    docs(uid: string): DocStore {
      const ref = (path: string) => doc(db, `users/${uid}/${path}`);
      return {
        async get(path) {
          const snap = await getDocFromServer(ref(path));
          if (!snap.exists()) return null;
          const value = snap.data();
          return value.data instanceof Bytes ? { ...value, data: value.data.toUint8Array() } : value;
        },
        set: (path, value) => setDoc(ref(path), value.data instanceof Uint8Array ? { ...value, data: Bytes.fromUint8Array(value.data) } : value),
        remove: (path) => deleteDoc(ref(path)),
      };
    },
  };
}
