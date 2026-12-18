import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';

// 'red'     = swiped or tapped away (done for now). Comes back on "Reload all cards".
// 'deleted' = removed for good. Only "Restore deleted" brings it back.
// No entry = active card still in the deck.
export type Status = 'red' | 'deleted';
export type ProgressMap = Record<string, Status>;

export interface ProgressStore {
  subscribe(uid: string, cb: (m: ProgressMap) => void): () => void;
  set(uid: string, cardId: string, status: Status | null): Promise<void>;
  clear(uid: string, cardIds: string[]): Promise<void>;
}

// ---- Firestore (saved in the database, per Google account) ----
const firestoreStore: ProgressStore = {
  subscribe(uid, cb) {
    return onSnapshot(collection(db!, 'users', uid, 'progress'), snap => {
      const m: ProgressMap = {};
      snap.forEach(d => {
        const s = d.data().status;
        if (s === 'red' || s === 'deleted') m[d.id] = s;
      });
      cb(m);
    });
  },
  async set(uid, cardId, status) {
    const ref = doc(db!, 'users', uid, 'progress', cardId);
    if (status) await setDoc(ref, { status, updatedAt: serverTimestamp() });
    else await deleteDoc(ref);
  },
  async clear(uid, cardIds) {
    for (let i = 0; i < cardIds.length; i += 400) {
      const batch = writeBatch(db!);
      cardIds.slice(i, i + 400).forEach(id => batch.delete(doc(db!, 'users', uid, 'progress', id)));
      await batch.commit();
    }
  },
};

// ---- Local fallback (when Firebase keys are not set yet) ----
const localKey = (uid: string) => `alf-progress:${uid}`;
const listeners = new Map<string, Set<(m: ProgressMap) => void>>();

function readLocal(uid: string): ProgressMap {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) ?? '{}');
  } catch {
    return {};
  }
}
function writeLocal(uid: string, m: ProgressMap) {
  localStorage.setItem(localKey(uid), JSON.stringify(m));
  listeners.get(uid)?.forEach(cb => cb(m));
}

const localStore: ProgressStore = {
  subscribe(uid, cb) {
    if (!listeners.has(uid)) listeners.set(uid, new Set());
    listeners.get(uid)!.add(cb);
    cb(readLocal(uid));
    return () => listeners.get(uid)?.delete(cb);
  },
  async set(uid, cardId, status) {
    const m = readLocal(uid);
    if (status) m[cardId] = status;
    else delete m[cardId];
    writeLocal(uid, m);
  },
  async clear(uid, cardIds) {
    const m = readLocal(uid);
    cardIds.forEach(id => delete m[id]);
    writeLocal(uid, m);
  },
};

export const progressStore: ProgressStore = firebaseEnabled ? firestoreStore : localStore;
