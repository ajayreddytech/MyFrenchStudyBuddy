import { useState } from 'react';

// Books kept off the Home shelf until the learner reveals them. Their names must match the "book" field of their lessons.
// Reveal them from the account menu: Reveal hidden books… (a pop-up with one checkbox per book).
export const HIDDEN_BOOKS = [
  'A1 Lectures by Mridul. First Half (1 to 21)',
  'ALF-2',
  'Alter Ego+ A1',
];

const KEY = 'alf-revealed-books';

const readRevealed = (): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((b): b is string => typeof b === 'string') : [];
  } catch {
    return [];
  }
};

// The hidden books the learner has chosen to show on Home. Saved in this browser.
export function useRevealedBooks(): [string[], (book: string, on: boolean) => void] {
  const [revealed, setRevealed] = useState<string[]>(readRevealed);
  const set = (book: string, on: boolean) => {
    const next = on ? [...revealed.filter(b => b !== book), book] : revealed.filter(b => b !== book);
    setRevealed(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage is full or blocked: the choice still works for this visit.
    }
  };
  return [revealed, set];
}
