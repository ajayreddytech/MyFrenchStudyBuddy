import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';

// Card statuses:
// 'read'    = swiped or tapped as read (green). Comes back on "Reload all cards".
// 'deleted' = removed for good. Reload, Reset lesson, Reset book and Reset everything all keep it.
// No entry  = active card still in the deck.
// Lesson statuses use the key `lesson:<id>` with status 'done' (lesson finished, hidden from the main list).
export type Status = 'read' | 'deleted' | 'done';
export type ProgressMap = Record<string, Status>;

export const lessonKey = (lessonId: string) => `lesson:${lessonId}`;

// Cards that are still in the app: deleted cards are gone, so every count leaves them out.
export const activeCards = <T extends { id: string }>(cards: T[], progress: ProgressMap): T[] =>
  cards.filter(c => progress[c.id] !== 'deleted');
export const bookKey = (book: string) => `book:${book}`;

export interface ProgressStore {
  subscribe(uid: string, cb: (m: ProgressMap) => void): () => void;
  set(uid: string, id: string, status: Status | null): Promise<void>;
  clear(uid: string, ids: string[]): Promise<void>;
}

const VALID: Status[] = ['read', 'deleted', 'done'];

// ---- Firestore (saved in the database, per Google account) ----
const firestoreStore: ProgressStore = {
  subscribe(uid, cb) {
    return onSnapshot(collection(db!, 'users', uid, 'progress'), snap => {
      const m: ProgressMap = {};
      snap.forEach(d => {
        const s = d.data().status;
        if (VALID.includes(s)) m[d.id] = s;
      });
      cb(m);
    });
  },
  async set(uid, id, status) {
    const ref = doc(db!, 'users', uid, 'progress', id);
    if (status) await setDoc(ref, { status, updatedAt: serverTimestamp() });
    else await deleteDoc(ref);
  },
  async clear(uid, ids) {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db!);
      ids.slice(i, i + 400).forEach(id => batch.delete(doc(db!, 'users', uid, 'progress', id)));
      await batch.commit();
    }
  },
};

// ---- Local fallback (when Firebase keys are not set) ----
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
  async set(uid, id, status) {
    const m = readLocal(uid);
    if (status) m[id] = status;
    else delete m[id];
    writeLocal(uid, m);
  },
  async clear(uid, ids) {
    const m = readLocal(uid);
    ids.forEach(id => delete m[id]);
    writeLocal(uid, m);
  },
};

export const progressStore: ProgressStore = firebaseEnabled ? firestoreStore : localStore;
