import { useCallback, useState } from 'react';

// Books that start hidden: off the Home shelf until the learner reveals them. Their names must match the "book" field of their lessons.
// Any book can be hidden by holding it on Home, and shown again from the account menu: Reveal hidden books…
export const HIDDEN_BOOKS = [
  'A1 Lectures by Mridul. First Half (1 to 21)',
  'ALF-2',
  'Alter Ego+ A1',
];

const REVEALED_KEY = 'alf-revealed-books'; // books that start hidden, which the learner has shown
const HIDDEN_KEY = 'alf-hidden-books'; // books that start shown, which the learner has hidden

const readList = (key: string): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(list) ? list.filter((b): b is string => typeof b === 'string') : [];
  } catch {
    return [];
  }
};

// Which books show on Home, and a way to show or hide any of them. Saved in this browser.
export function useBookVisibility(): { isShown: (book: string) => boolean; setShown: (book: string, on: boolean) => void } {
  const [revealed, setRevealed] = useState<string[]>(() => readList(REVEALED_KEY));
  const [hidden, setHidden] = useState<string[]>(() => readList(HIDDEN_KEY));

  const isShown = useCallback(
    (book: string) => (HIDDEN_BOOKS.includes(book) ? revealed.includes(book) : !hidden.includes(book)),
    [revealed, hidden],
  );

  const setShown = (book: string, on: boolean) => {
    // Each list holds only the books that differ from how they start.
    const startsHidden = HIDDEN_BOOKS.includes(book);
    const [list, setList, key] = startsHidden
      ? [revealed, setRevealed, REVEALED_KEY] as const
      : [hidden, setHidden, HIDDEN_KEY] as const;
    const rest = list.filter(b => b !== book);
    const next = on === startsHidden ? [...rest, book] : rest;
    setList(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage is full or blocked: the choice still works for this visit.
    }
  };

  return { isShown, setShown };
}
