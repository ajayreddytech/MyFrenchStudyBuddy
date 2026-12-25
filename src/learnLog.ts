import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import type { Card, Lesson } from './data';
import type { ProgressMap } from './progress';

// A record of learning, with the time it happened. One entry each time a card is learned (marked read)
// and one each time a lesson is finished. The revision screens use these to pick the day's, week's and month's cards.
// A 'review' entry is one spaced repetition review finished for a card (stage = the step: 0, 1, 2, 4, 8 ... days after the previous review).
// A 'reset' entry ends the learning cycle of a card: from a Reset (cardId missing: lessonId is the lesson,
// or '' for Reset everything) or an Undo (cardId set). Reload Read does not write one, so it keeps the schedule.
export interface LearnEntry {
  id: string;
  kind: 'card' | 'lesson' | 'review' | 'reset';
  lessonId: string;
  cardId?: string;
  stage?: number; // for reviews: the step this review was for (0, 1, 2, 4 ... days after the previous review)
  at: number; // milliseconds since 1970
}

type NewEntry = Omit<LearnEntry, 'id' | 'at'>;

interface LogStore {
  subscribe(uid: string, cb: (entries: LearnEntry[]) => void): () => void;
  add(uid: string, entry: LearnEntry): Promise<void>;
  remove(uid: string, id: string): Promise<void>;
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
  async remove(uid, id) {
    await deleteDoc(doc(db!, 'users', uid, 'learnLog', id));
  },
};

// ---- Local fallback (when Firebase keys are not set) ----
const localKey = (uid: string) => `alf-learnlog:${uid}`;
// Browser storage holds about 5 MB; an entry is about 150 bytes. Older entries are dropped past this, so
// keep it large enough to hold a long history. (Firebase has no such limit.)
const MAX_LOCAL = 30000;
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
  async remove(uid, id) {
    const entries = readLocal(uid).filter(e => e.id !== id);
    localStorage.setItem(localKey(uid), JSON.stringify(entries));
    listeners.get(uid)?.forEach(cb => cb(entries));
  },
};

const logStore: LogStore = firebaseEnabled ? firestoreStore : localStore;

const newId = () => `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// The learning cycles that are open: each card learned from startAt on (its latest 'card' entry), unless a
// reset or undo came at or after that time. Returns card id -> the time its cycle started and its lesson.
// THE one definition of "learned", used for every count and list (Home tiles, Book page, Continue line,
// Week/Month revision). A card is learned if it is marked read, OR it still has an open learning cycle.
// The second part keeps a card learned after Reload Read (Reload clears the read mark, but the card stays
// on the schedule). Deleted cards are never learned. Returns card ids.
export function learnedIds(entries: LearnEntry[], lessons: Lesson[], progress: ProgressMap): Set<string> {
  const cardsById = new Map<string, Card>();
  for (const l of lessons) for (const c of l.cards) cardsById.set(c.id, c);
  const ids = new Set<string>();
  for (const [id] of cardsById) {
    if (progress[id] === 'deleted') continue;
    if (progress[id] === 'read') ids.add(id);
  }
  for (const id of openCycles(entries, 0).keys()) {
    if (cardsById.has(id) && progress[id] !== 'deleted') ids.add(id);
  }
  return ids;
}

export function openCycles(entries: LearnEntry[], startAt: number): Map<string, { start: number; lessonId: string }> {
  const resetAllAt = { t: -Infinity };
  const resetLessonAt = new Map<string, number>();
  const resetCardAt = new Map<string, number>();
  for (const e of entries) {
    if (e.kind !== 'reset') continue;
    if (e.cardId) resetCardAt.set(e.cardId, Math.max(e.at, resetCardAt.get(e.cardId) ?? -Infinity));
    else if (!e.lessonId) resetAllAt.t = Math.max(resetAllAt.t, e.at);
    else resetLessonAt.set(e.lessonId, Math.max(e.at, resetLessonAt.get(e.lessonId) ?? -Infinity));
  }
  const latest = new Map<string, { start: number; lessonId: string }>();
  for (const e of entries) {
    if (e.kind !== 'card' || !e.cardId || e.at < startAt) continue;
    const cur = latest.get(e.cardId);
    if (!cur || e.at > cur.start) latest.set(e.cardId, { start: e.at, lessonId: e.lessonId });
  }
  const open = new Map<string, { start: number; lessonId: string }>();
  for (const [id, c] of latest) {
    const ended = Math.max(resetAllAt.t, resetLessonAt.get(c.lessonId) ?? -Infinity, resetCardAt.get(id) ?? -Infinity);
    if (c.start > ended) open.set(id, c);
  }
  return open;
}

// Writes one entry with the current time.
export function addLearnEntry(uid: string, entry: NewEntry) {
  return logStore.add(uid, { ...entry, id: newId(), at: Date.now() }).catch(console.error);
}

// Writes one entry and returns its id, so it can be taken back with removeLearnEntry. Rejects if the save fails.
export async function recordLearnEntry(uid: string, entry: NewEntry): Promise<string> {
  const full: LearnEntry = { ...entry, id: newId(), at: Date.now() };
  await logStore.add(uid, full);
  return full.id;
}

// Takes one entry back out of the log (used by Undo on a spaced repetition review).
export function removeLearnEntry(uid: string, id: string) {
  return logStore.remove(uid, id).catch(console.error);
}

// Every entry for this learner, updated live, plus whether it has loaded yet.
export function useLearnLogState(uid: string): { entries: LearnEntry[]; loaded: boolean } {
  const [entries, setEntries] = useState<LearnEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!uid) return undefined;
    setLoaded(false);
    return logStore.subscribe(uid, e => { setEntries(e); setLoaded(true); });
  }, [uid]);
  return { entries, loaded };
}

// Every entry for this learner, updated live.
export function useLearnLog(uid: string): LearnEntry[] {
  return useLearnLogState(uid).entries;
}
