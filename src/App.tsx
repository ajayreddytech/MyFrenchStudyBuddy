import { useMemo, useState } from 'react';
import { useAuth } from './auth';
import { useProgress } from './useProgress';
import { useAllCustomCards } from './customCards';
import { SignIn } from './components/SignIn';
import { Home } from './components/Home';
import { BookView } from './components/BookView';
import { LessonView } from './components/LessonView';
import { TestPanel, type Skill } from './components/TestPanel';
import { TestPicker } from './components/TestPicker';
import { builtInLessons, toLessons, type Lesson } from './data';
import { useUploadedBooks } from './books';
import { HIDDEN_BOOKS, useRevealedBooks } from './hiddenBooks';

type View =
  | { kind: 'home' }
  | { kind: 'book'; book: string }
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'test'; scope: TestScope; back: View } // closing a test returns to the picker
  | { kind: 'pick'; back: View };

// What a test covers: one lesson, a whole book, or every book.
type TestScope =
  | { type: 'lesson'; lessonId: string }
  | { type: 'book'; book: string }
  | { type: 'lessons'; ids: string[] }
  | { type: 'all' };

function scopeCards(all: Lesson[], scope: TestScope) {
  if (scope.type === 'lesson') return all.find(l => l.id === scope.lessonId)?.cards ?? [];
  if (scope.type === 'book') return all.filter(l => l.book === scope.book).flatMap(l => l.cards);
  if (scope.type === 'lessons') return all.filter(l => scope.ids.includes(l.id)).flatMap(l => l.cards);
  return all.flatMap(l => l.cards);
}
function scopeTitle(all: Lesson[], scope: TestScope) {
  if (scope.type === 'lesson') return all.find(l => l.id === scope.lessonId)?.label ?? 'Lesson';
  if (scope.type === 'book') return scope.book;
  if (scope.type === 'lessons') {
    const n = scope.ids.length;
    return n === 1 ? all.find(l => l.id === scope.ids[0])?.label ?? 'Test' : `${n} lessons`;
  }
  return 'All books';
}

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>({ kind: 'home' });
  // Test choices live here, so closing a test brings them back.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [testSkills, setTestSkills] = useState<Skill[]>(['listen', 'read']); // both skills on by default
  const uploaded = useUploadedBooks(user?.uid ?? '');
  const progress = useProgress(user?.uid ?? '');
  // The built-in book first, then every uploaded PDF book, all in one list.
  const allLessons = useMemo(
    () => [...builtInLessons, ...toLessons(uploaded.flatMap(b => b.lessons))],
    [uploaded],
  );
  // Hidden books leave the shelf, the counts and the tests until the learner reveals them in the menu.
  const [revealed, setRevealed] = useRevealedBooks();
  const shownLessons = useMemo(
    () => allLessons.filter(l => !HIDDEN_BOOKS.includes(l.book) || revealed.includes(l.book)),
    [allLessons, revealed],
  );
  // Everything the learner has learned, for the schedule and revision: every book (hidden ones too) and every added word.
  // Nothing learned is left out, so no card is lost from review.
  const allAddedWords = useAllCustomCards(user?.uid ?? '');
  const scheduleLessons = useMemo(
    () => allLessons.map(l => ({
      ...l,
      cards: [
        ...l.cards,
        ...allAddedWords.filter(c => c.lessonId === l.id).map(c => ({ ...c, lessonLabel: l.label })),
      ],
    })),
    [allLessons, allAddedWords],
  );
  // Deleted cards are gone for good, so tests and test counts leave them out.
  const testLessons = useMemo(
    () => shownLessons.map(l => ({ ...l, cards: l.cards.filter(c => progress[c.id] !== 'deleted') })),
    [shownLessons, progress],
  );

  if (loading) return <div className="splash"><div className="spinner" /></div>;
  if (!user) return <SignIn />;

  // The test panel is an overlay on whichever screen opened it.
  // The screen under any overlay: follow the back links past test and picker.
  const baseOf = (v: View): View => (v.kind === 'test' || v.kind === 'pick' ? baseOf(v.back) : v);
  const base = baseOf(view);
  let screen;

  if (base.kind === 'lesson') {
    const lesson = allLessons.find(l => l.id === base.lessonId);
    const book = lesson?.book ?? '';
    screen = lesson && (
      <LessonView
        lesson={lesson}
        uid={user.uid}
        onBack={() => setView({ kind: 'book', book })}
      />
    );
  } else if (base.kind === 'book') {
    screen = (
      <BookView
        book={base.book}
        lessons={allLessons}
        uid={user.uid}
        onClose={() => setView({ kind: 'home' })}
        onOpenLesson={id => setView({ kind: 'lesson', lessonId: id })}
        onTest={id => setView({
          kind: 'test',
          scope: id ? { type: 'lesson', lessonId: id } : { type: 'book', book: base.book },
          back: base,
        })}
      />
    );
  } else {
    screen = (
      <Home
        user={user}
        lessons={shownLessons}
        scheduleLessons={scheduleLessons}
        onOpenBook={book => setView({ kind: 'book', book })}
        onOpenLesson={id => setView({ kind: 'lesson', lessonId: id })}
        onPickTest={() => setView({ kind: 'pick', back: { kind: 'home' } })}
        onLogout={logout}
        hiddenBooks={HIDDEN_BOOKS.map(book => ({ book, shown: revealed.includes(book) }))}
        onRevealBook={setRevealed}
      />
    );
  }

  return (
    <>
      {screen}
      {view.kind === 'pick' && (
        <TestPicker
          lessons={testLessons}
          picked={picked}
          setPicked={setPicked}
          onStart={ids => setView({ kind: 'test', scope: { type: 'lessons', ids }, back: { kind: 'pick', back: { kind: 'home' } } })}
          onClose={() => setView(view.back)}
        />
      )}
      {view.kind === 'test' && (
        <TestPanel
          title={scopeTitle(testLessons, view.scope)}
          cards={scopeCards(testLessons, view.scope)}
          skills={testSkills}
          onSkillsChange={setTestSkills}
          onClose={() => setView(view.back)}
        />
      )}
    </>
  );
}
