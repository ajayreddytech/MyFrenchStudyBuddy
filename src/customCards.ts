import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';

// Words the learner adds while going through a lesson. Saved per Google account (or in this browser
// when Firebase is off), like progress. Their ids start with "custom-", so progress works the same way.
export interface CustomCard {
  id: string;
  lessonId: string;
  fr: string;
  en: string;
  when: string;
  easy: string;
  ipa: string;
}

interface CustomCardStore {
  subscribe(uid: string, cb: (cards: CustomCard[]) => void): () => void;
  add(uid: string, card: CustomCard): Promise<void>;
}

// ---- Firestore (saved in the database, per Google account) ----
const firestoreStore: CustomCardStore = {
  subscribe(uid, cb) {
    return onSnapshot(collection(db!, 'users', uid, 'customCards'), snap => {
      const out: CustomCard[] = [];
      snap.forEach(d => {
        const { createdAt: _ignored, ...data } = d.data();
        out.push({ ...(data as Omit<CustomCard, 'id'>), id: d.id });
      });
      cb(out);
    });
  },
  async add(uid, card) {
    const { id, ...data } = card;
    await setDoc(doc(db!, 'users', uid, 'customCards', id), { ...data, createdAt: serverTimestamp() });
  },
};

// ---- Local fallback (when Firebase keys are not set) ----
const localKey = (uid: string) => `alf-custom:${uid}`;
const listeners = new Map<string, Set<(cards: CustomCard[]) => void>>();

function readLocal(uid: string): CustomCard[] {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) ?? '[]');
  } catch {
    return [];
  }
}

const localStore: CustomCardStore = {
  subscribe(uid, cb) {
    if (!listeners.has(uid)) listeners.set(uid, new Set());
    listeners.get(uid)!.add(cb);
    cb(readLocal(uid));
    return () => listeners.get(uid)?.delete(cb);
  },
  async add(uid, card) {
    const cards = [...readLocal(uid), card];
    localStorage.setItem(localKey(uid), JSON.stringify(cards));
    listeners.get(uid)?.forEach(cb => cb(cards));
  },
};

const customStore: CustomCardStore = firebaseEnabled ? firestoreStore : localStore;

export const newCustomId = () => `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function addCustomCard(uid: string, card: CustomCard) {
  return customStore.add(uid, card);
}

// Every card the learner has added, in every lesson, updated live. Used by the schedule and the revision screens.
export function useAllCustomCards(uid: string): CustomCard[] {
  const [all, setAll] = useState<CustomCard[]>([]);
  useEffect(() => (uid ? customStore.subscribe(uid, setAll) : undefined), [uid]);
  return all;
}

// The learner's added cards for one lesson, updated live.
export function useCustomCards(uid: string, lessonId: string): CustomCard[] {
  const [all, setAll] = useState<CustomCard[]>([]);
  useEffect(() => customStore.subscribe(uid, setAll), [uid]);
  return all.filter(c => c.lessonId === lessonId);
}
