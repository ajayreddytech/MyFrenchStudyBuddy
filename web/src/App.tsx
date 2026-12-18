import { useState } from 'react';
import { useAuth } from './auth';
import { SignIn } from './components/SignIn';
import { Home } from './components/Home';
import { LessonView } from './components/LessonView';
import { TestPanel } from './components/TestPanel';
import { lessonById } from './data';

type View = { kind: 'home' } | { kind: 'lesson'; lessonId: string } | { kind: 'test'; lessonId: string | null };

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>({ kind: 'home' });

  if (loading) return <div className="splash"><div className="spinner" /></div>;
  if (!user) return <SignIn />;

  if (view.kind === 'lesson') {
    const lesson = lessonById(view.lessonId);
    if (lesson)
      return (
        <LessonView
          lesson={lesson}
          uid={user.uid}
          onBack={() => setView({ kind: 'home' })}
          onTest={() => setView({ kind: 'test', lessonId: lesson.id })}
        />
      );
  }

  return (
    <>
      <Home
        user={user}
        onOpen={id => setView({ kind: 'lesson', lessonId: id })}
        onTest={id => setView({ kind: 'test', lessonId: id })}
        onLogout={logout}
      />
      {view.kind === 'test' && (
        <TestPanel lessonLabel={view.lessonId ? lessonById(view.lessonId)?.label ?? '' : 'All lessons'} onClose={() => setView({ kind: 'home' })} />
      )}
    </>
  );
}
