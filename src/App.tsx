import { useMemo, useState } from 'react';
import { useAuth } from './auth';
import { SignIn } from './components/SignIn';
import { Home } from './components/Home';
import { BookView } from './components/BookView';
import { LessonView } from './components/LessonView';
import { TestPanel } from './components/TestPanel';
import { lessons as builtInLessons, toLessons, type Lesson } from './data';
import { useUploadedBooks } from './books';

type View =
  | { kind: 'home' }
  | { kind: 'book'; book: string }
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'test'; scope: TestScope; back: View };

// What a test covers: one lesson, a whole book, or every book.
type TestScope = { type: 'lesson'; lessonId: string } | { type: 'book'; book: string } | { type: 'all' };

function scopeCards(all: Lesson[], scope: TestScope) {
  if (scope.type === 'lesson') return all.find(l => l.id === scope.lessonId)?.cards ?? [];
  if (scope.type === 'book') return all.filter(l => l.book === scope.book).flatMap(l => l.cards);
  return all.flatMap(l => l.cards);
}
function scopeTitle(all: Lesson[], scope: TestScope) {
  if (scope.type === 'lesson') return all.find(l => l.id === scope.lessonId)?.label ?? 'Lesson';
  if (scope.type === 'book') return scope.book;
  return 'All books';
}

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>({ kind: 'home' });
  const uploaded = useUploadedBooks(user?.uid ?? '');
  // The built-in book first, then every uploaded PDF book, all in one list.
  const allLessons = useMemo(
    () => [...builtInLessons, ...toLessons(uploaded.flatMap(b => b.lessons))],
    [uploaded],
  );

  if (loading) return <div className="splash"><div className="spinner" /></div>;
  if (!user) return <SignIn />;

  // The test panel is an overlay on whichever screen opened it.
  const base: View = view.kind === 'test' ? view.back : view;
  let screen;

  if (base.kind === 'lesson') {
    const lesson = allLessons.find(l => l.id === base.lessonId);
    const book = lesson?.book ?? '';
    screen = lesson && (
      <LessonView
        lesson={lesson}
        uid={user.uid}
        onBack={() => setView({ kind: 'book', book })}
        onTest={() => setView({ kind: 'test', scope: { type: 'lesson', lessonId: lesson.id }, back: base })}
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
        lessons={allLessons}
        onOpenBook={book => setView({ kind: 'book', book })}
        onTest={() => setView({ kind: 'test', scope: { type: 'all' }, back: { kind: 'home' } })}
        onLogout={logout}
      />
    );
  }

  return (
    <>
      {screen}
      {view.kind === 'test' && (
        <TestPanel
          title={scopeTitle(allLessons, view.scope)}
          cards={scopeCards(allLessons, view.scope)}
          onClose={() => setView(view.back)}
        />
      )}
    </>
  );
}
