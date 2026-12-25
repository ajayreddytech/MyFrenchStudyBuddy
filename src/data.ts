import raw from './data/alf1.json';
import type { VerbTense } from './verbForms';

export interface Card {
  id: string;
  fr: string;
  en: string;
  when: string;
  easy: string;
  ipa: string;
  memo?: string; // A short memory sentence that shows how the word is used. Shown small at the bottom of the card.
  emoji?: string; // A picture for the word: one emoji, or an image URL. Shown beside the word on the card.
  forms?: VerbTense[]; // Verb cards only: every form of the verb, stacked by tense.
  lessonId: string;
  lessonLabel: string;
}

export interface Lesson {
  id: string;
  book: string;
  label: string; // e.g. "Lesson 1 (ALF-1)"
  subtitle: string; // e.g. "Les salutations"
  cards: Card[];
}

// A card's id is fixed in the data file, so cards can be reordered without losing their saved progress.
export type RawLesson = { id: string; book: string; name: string; title: string; cards: (Omit<Card, 'id' | 'lessonId' | 'lessonLabel'> & { id?: string })[] };

// The same French written two ways ("Bonne nuit !" and "bonne nuit") counts as one card.
export const cardKey = (fr: string) =>
  fr.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.!?,;:]/g, '').replace(/\s+/g, ' ').trim();

// Drops repeats of the same French within one list, keeping the first. Card ids are set before this runs,
// so removing a repeat never shifts the saved progress of the cards after it.
export function uniqueCards<T extends { fr: string }>(cards: T[]): T[] {
  const seen = new Set<string>();
  return cards.filter(c => {
    const key = cardKey(c.fr);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Each Excel workbook is a book; each lesson sheet is a lesson. To add a book, put its JSON file in src/data/
// (a "lessons" list, as the existing files have). Every JSON file there is picked up automatically, so its
// lessons and cards join the shelf, the tests, the revision and the Spaced Repetition schedule with no code change.
// Builds lessons from raw lesson data (the built-in book or an uploaded PDF book).
export function toLessons(rawLessons: RawLesson[]): Lesson[] {
  return rawLessons.map(l => {
  const label = `${l.name} (${l.book})`;
  const subtitle = l.title.includes('·') ? l.title.split('·').slice(1).join('·').trim() : l.title;
  return {
    id: l.id,
    book: l.book,
    label,
    subtitle,
    cards: uniqueCards(l.cards.map((c, i) => ({ ...c, id: c.id ?? `${l.id}-${i}`, lessonId: l.id, lessonLabel: label }))),
  };
  });
}

// The built-in book (ALF-1).
export const lessons: Lesson[] = toLessons(raw.lessons as RawLesson[]);

// Every built-in book: each JSON file in src/data/ that has a "lessons" list. Found automatically, so a new
// file needs no code change. The existing books keep their order: ALF-1, Rules, A1 First Half, then any others by name.
// The Rules book holds rule cards (pronunciation and grammar rules), kept apart from the vocabulary books.
const BOOK_ORDER = ['alf1', 'rules', 'a1-first-half'];
const bookFiles = import.meta.glob('./data/*.json', { eager: true }) as Record<string, unknown>;
const builtInFiles = Object.entries(bookFiles)
  .map(([path, mod]) => {
    const file = path.split('/').pop()!.replace(/\.json$/, '');
    const data = ((mod as { default?: unknown }).default ?? mod) as { lessons?: RawLesson[] };
    return { file, lessons: data.lessons ?? [] };
  })
  .filter(b => b.lessons.length > 0)
  .sort((a, b) => {
    const ia = BOOK_ORDER.indexOf(a.file);
    const ib = BOOK_ORDER.indexOf(b.file);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.file.localeCompare(b.file);
  });

export const builtInLessons: Lesson[] = builtInFiles.flatMap(b => toLessons(b.lessons));

// Two lessons with the same id would share progress and schedule, so flag it loudly.
{
  const seenLessonIds = new Set<string>();
  for (const l of builtInLessons) {
    if (seenLessonIds.has(l.id)) console.error(`Duplicate lesson id "${l.id}" in the built-in books. Give each lesson a unique id.`);
    seenLessonIds.add(l.id);
  }
}

export const lessonById = (id: string) => lessons.find(l => l.id === id);
