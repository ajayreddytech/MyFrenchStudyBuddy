import raw from './data/alf1.json';
import rulesRaw from './data/rules.json';
import a1Raw from './data/a1-first-half.json';

export interface Card {
  id: string;
  fr: string;
  en: string;
  when: string;
  easy: string;
  ipa: string;
  memo?: string; // A short memory sentence that shows how the word is used. Shown small at the bottom of the card.
  emoji?: string; // A picture for the word: one emoji, or an image URL. Shown beside the word on the card.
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

// Each Excel workbook is a book; each lesson sheet is a lesson. To add a book later, add its JSON here.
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

// The built-in Rules book: rule cards (pronunciation and grammar rules), kept apart from the vocabulary books.
export const rulesLessons: Lesson[] = toLessons((rulesRaw as { lessons: RawLesson[] }).lessons);

// The A1 First Half book, from the TEF workbook: one lesson per sheet, with Alphabet and Numbers as their own lessons.
export const a1Lessons: Lesson[] = toLessons((a1Raw as { lessons: RawLesson[] }).lessons);

export const lessonById = (id: string) => lessons.find(l => l.id === id);
