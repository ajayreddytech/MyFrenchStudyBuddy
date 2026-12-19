import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';

// A record of learning, with the time it happened. One entry each time a card is learned (marked read)
// and one each time a lesson is finished. The revision screens use these to pick the day's, week's and month's cards.
export interface LearnEntry {
  id: string;
  kind: 'card' | 'lesson';
  lessonId: string;
  cardId?: string;
  at: number; // milliseconds since 1970
}

type NewEntry = Omit<LearnEntry, 'id' | 'at'>;

interface LogStore {
  subscribe(uid: string, cb: (entries: LearnEntry[]) => void): () => void;
  add(uid: string, entry: LearnEntry): Promise<void>;
}

// ---- Firestore (saved per Google account) ----
const firestoreStore: LogStore = {
  subscribe(uid, cb) {
    return onSnapshot(collection(db!, 'users', uid, 'learnLog'), snap => {
      const out: LearnEntry[] = [];
      snap.forEach(d => out.push({ ...(d.data() as Omit<LearnEntry, 'id'>), id: d.id }));
      cb(out);
    });
  },
  async add(uid, entry) {
    const { id, ...data } = entry;
    await setDoc(doc(db!, 'users', uid, 'learnLog', id), data);
  },
};

// ---- Local fallback (when Firebase keys are not set) ----
const localKey = (uid: string) => `alf-learnlog:${uid}`;
const MAX_LOCAL = 5000;
const listeners = new Map<string, Set<(entries: LearnEntry[]) => void>>();

function readLocal(uid: string): LearnEntry[] {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) ?? '[]');
  } catch {
    return [];
  }
}

const localStore: LogStore = {
  subscribe(uid, cb) {
    if (!listeners.has(uid)) listeners.set(uid, new Set());
    listeners.get(uid)!.add(cb);
    cb(readLocal(uid));
    return () => listeners.get(uid)?.delete(cb);
  },
  async add(uid, entry) {
    const entries = [...readLocal(uid), entry].slice(-MAX_LOCAL);
    localStorage.setItem(localKey(uid), JSON.stringify(entries));
    listeners.get(uid)?.forEach(cb => cb(entries));
  },
};

const logStore: LogStore = firebaseEnabled ? firestoreStore : localStore;

const newId = () => `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// Writes one entry with the current time.
export function addLearnEntry(uid: string, entry: NewEntry) {
  return logStore.add(uid, { ...entry, id: newId(), at: Date.now() }).catch(console.error);
}

// Every entry for this learner, updated live.
export function useLearnLog(uid: string): LearnEntry[] {
  const [entries, setEntries] = useState<LearnEntry[]>([]);
  useEffect(() => (uid ? logStore.subscribe(uid, setEntries) : undefined), [uid]);
  return entries;
}
