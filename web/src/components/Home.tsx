import type { AppUser } from '../auth';
import { lessons } from '../data';
import { useProgress } from '../useProgress';

interface Props {
  user: AppUser;
  onOpen: (lessonId: string) => void;
  onTest: (lessonId: string | null) => void;
  onLogout: () => Promise<void>;
}

export function Home({ user, onOpen, onTest, onLogout }: Props) {
  const progress = useProgress(user.uid);
  const books = [...new Set(lessons.map(l => l.book))];
  const totalCards = lessons.reduce((n, l) => n + l.cards.length, 0);

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <div className="eyebrow">French flashcards</div>
          <h1>Your lessons</h1>
        </div>
        <div className="user">
          {user.photo ? <img src={user.photo} alt="" /> : <span className="avatar">{user.name[0]}</span>}
          <span className="user-name">{user.name}</span>
          {user.cloud && <button className="btn ghost small" onClick={() => onLogout()}>Sign out</button>}
        </div>
      </header>

      {!user.cloud && <div className="banner">Saving on this device only. Set up Firebase to save to your account.</div>}

      <div className="hero-row">
        <div className="stat"><span>{totalCards}</span>cards</div>
        <div className="stat"><span>{lessons.length}</span>lessons</div>
        <div className="stat"><span>{books.length}</span>books</div>
        <button className="btn accent" onClick={() => onTest(null)}>📝 Test all</button>
      </div>

      {books.map(book => (
        <section key={book}>
          <h2 className="book-title">📘 {book}</h2>
          <div className="grid">
            {lessons
              .filter(l => l.book === book)
              .map(l => {
                const m = progress;
                const red = l.cards.filter(c => m[c.id] === 'red').length;
                const deleted = l.cards.filter(c => m[c.id] === 'deleted').length;
                const left = l.cards.length - red - deleted;
                const pct = l.cards.length ? Math.round(((red + deleted) / l.cards.length) * 100) : 0;
                return (
                  <article key={l.id} className="lesson-card">
                    <div className="lesson-head">
                      <h3>{l.label}</h3>
                      <p className="muted">{l.subtitle}</p>
                    </div>
                    <div className="bar"><div style={{ width: `${pct}%` }} /></div>
                    <div className="chips">
                      <span className="chip">{left} left</span>
                      <span className="chip red">{red} red</span>
                      {deleted > 0 && <span className="chip gray">{deleted} deleted</span>}
                    </div>
                    <div className="lesson-actions">
                      <button className="btn primary" onClick={() => onOpen(l.id)}>Study</button>
                      <button className="btn ghost" onClick={() => onTest(l.id)}>Test</button>
                    </div>
                  </article>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
