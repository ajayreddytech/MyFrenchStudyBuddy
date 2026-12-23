import { useState } from 'react';

// Books kept off the Home shelf. They are shown only after the learner turns them on in the account menu, under Settings.
export const HIDDEN_BOOKS = ['A1 First Half'];

const KEY = 'alf-show-hidden-books';

// The Settings switch. Saved in this browser.
export function useShowHidden(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const set = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // Storage is full or blocked: the switch still works for this visit.
    }
  };
  return [on, set];
}
