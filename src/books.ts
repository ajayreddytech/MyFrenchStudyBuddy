import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import type { RawLesson } from './data';

// Books the learner uploaded as PDF. Saved per Google account (or in this browser when Firebase is off).
// Each book holds its lessons in the same shape as the built-in book.
export interface UploadedBook {
  id: string;
  title: string;
  lessons: RawLesson[];
}

interface BookStore {
  subscribe(uid: string, cb: (books: UploadedBook[]) => void): () => void;
  save(uid: string, book: UploadedBook): Promise<void>;
}

// ---- Firestore: one document per book ----
const firestoreStore: BookStore = {
  subscribe(uid, cb) {
    return onSnapshot(collection(db!, 'users', uid, 'books'), snap => {
      const out: UploadedBook[] = [];
      snap.forEach(d => {
        const data = d.data() as { title: string; lessons: RawLesson[] };
        out.push({ id: d.id, title: data.title, lessons: data.lessons ?? [] });
      });
      cb(out);
    });
  },
  async save(uid, book) {
    await setDoc(doc(db!, 'users', uid, 'books', book.id), {
      title: book.title,
      lessons: book.lessons,
      createdAt: serverTimestamp(),
    });
  },
};

// ---- Local fallback (when Firebase keys are not set) ----
const localKey = (uid: string) => `alf-books:${uid}`;
const listeners = new Map<string, Set<(books: UploadedBook[]) => void>>();

function readLocal(uid: string): UploadedBook[] {
  try {
    return JSON.parse(localStorage.getItem(localKey(uid)) ?? '[]');
  } catch {
    return [];
  }
}

const localStore: BookStore = {
  subscribe(uid, cb) {
    if (!listeners.has(uid)) listeners.set(uid, new Set());
    listeners.get(uid)!.add(cb);
    cb(readLocal(uid));
    return () => listeners.get(uid)?.delete(cb);
  },
  async save(uid, book) {
    const books = [...readLocal(uid).filter(b => b.id !== book.id), book];
    try {
      localStorage.setItem(localKey(uid), JSON.stringify(books));
    } catch {
      throw new Error('This browser has no room left for the book. Try a shorter PDF, or turn on Firebase.');
    }
    listeners.get(uid)?.forEach(cb => cb(books));
  },
};

const bookStore: BookStore = firebaseEnabled ? firestoreStore : localStore;

export const newBookId = () => `book-${Date.now().toString(36)}`;

export const saveUploadedBook = (uid: string, book: UploadedBook) => bookStore.save(uid, book);

// The learner's uploaded books, updated live.
export function useUploadedBooks(uid: string): UploadedBook[] {
  const [books, setBooks] = useState<UploadedBook[]>([]);
  useEffect(() => (uid ? bookStore.subscribe(uid, setBooks) : undefined), [uid]);
  return books;
}
