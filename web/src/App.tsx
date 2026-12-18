import { useState } from 'react';
import { useAuth } from './auth';
import { SignIn } from './components/SignIn';
import { Home } from './components/Home';
import { BookView } from './components/BookView';
import { LessonView } from './components/LessonView';
import { TestPanel } from './components/TestPanel';
import { lessonById } from './data';

type View =
  | { kind: 'home' }
  | { kind: 'book'; book: string }
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'test'; lessonId: string | null; back: View };

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>({ kind: 'home' });

  if (loading) return <div className="splash"><div className="spinner" /></div>;
  if (!user) return <SignIn />;

  // The test panel is an overlay on whichever screen opened it.
  const base: View = view.kind === 'test' ? view.back : view;
  let screen;

  if (base.kind === 'lesson') {
    const lesson = lessonById(base.lessonId);
    const book = lesson?.book ?? '';
    screen = lesson && (
      <LessonView
        lesson={lesson}
        uid={user.uid}
        onBack={() => setView({ kind: 'book', book })}
        onTest={() => setView({ kind: 'test', lessonId: lesson.id, back: base })}
      />
    );
  } else if (base.kind === 'book') {
    screen = (
      <BookView
        book={base.book}
        uid={user.uid}
        onClose={() => setView({ kind: 'home' })}
        onOpenLesson={id => setView({ kind: 'lesson', lessonId: id })}
        onTest={id => setView({ kind: 'test', lessonId: id, back: base })}
      />
    );
  } else {
    screen = (
      <Home
        user={user}
        onOpenBook={book => setView({ kind: 'book', book })}
        onTest={id => setView({ kind: 'test', lessonId: id, back: { kind: 'home' } })}
        onLogout={logout}
      />
    );
  }

  return (
    <>
      {screen}
      {view.kind === 'test' && (
        <TestPanel
          lessonLabel={view.lessonId ? lessonById(view.lessonId)?.label ?? '' : 'All books'}
          onClose={() => setView(view.back)}
        />
      )}
    </>
  );
}
