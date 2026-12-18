import raw from './data/alf1.json';

export interface Card {
  id: string;
  fr: string;
  en: string;
  when: string;
  easy: string;
  ipa: string;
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

type RawLesson = { id: string; book: string; name: string; title: string; cards: Omit<Card, 'id' | 'lessonId' | 'lessonLabel'>[] };

// Each Excel workbook is a book; each lesson sheet is a lesson. To add a book later, add its JSON here.
export const lessons: Lesson[] = (raw.lessons as RawLesson[]).map(l => {
  const label = `${l.name} (${l.book})`;
  const subtitle = l.title.includes('·') ? l.title.split('·').slice(1).join('·').trim() : l.title;
  return {
    id: l.id,
    book: l.book,
    label,
    subtitle,
    cards: l.cards.map((c, i) => ({ ...c, id: `${l.id}-${i}`, lessonId: l.id, lessonLabel: label })),
  };
});

export const lessonById = (id: string) => lessons.find(l => l.id === id);
