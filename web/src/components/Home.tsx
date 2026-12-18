import { useState } from 'react';
import { ConfirmButton } from './ConfirmButton';
import type { AppUser } from '../auth';
import { lessons } from '../data';
import { lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';

interface Props {
  user: AppUser;
  onOpen: (lessonId: string) => void;
  onTest: (lessonId: string | null) => void;
  onLogout: () => Promise<void>;
}

type Filter = 'active' | 'completed' | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All lessons' },
];

export function Home({ user, onOpen, onTest, onLogout }: Props) {
  const progress = useProgress(user.uid);
  const [filter, setFilter] = useState<Filter>('active');
  const [confirmReset, setConfirmReset] = useState(false);
  const books = [...new Set(lessons.map(l => l.book))];
  const totalCards = lessons.reduce((n, l) => n + l.cards.length, 0);
  const doneCount = lessons.filter(l => progress[lessonKey(l.id)] === 'done').length;

  const visible = (done: boolean) => filter === 'all' || (filter === 'completed') === done;

  const resetEverything = async () => {
    await progressStore.clear(user.uid, Object.keys(progress)).catch(console.error);
    setConfirmReset(false);
  };

  const setDone = (lessonId: string, done: boolean) =>
    progressStore.set(user.uid, lessonKey(lessonId), done ? 'done' : null).catch(console.error);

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
        <div className="stat"><span>{doneCount}/{lessons.length}</span>lessons done</div>
        <div className="stat"><span>{books.length}</span>books</div>
        <button className="btn accent" onClick={() => onTest(null)}>📝 Test all</button>
      </div>

      <div className="toolbar">
        <div className="segmented">
          {FILTERS.map(f => (
            <button key={f.id} className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>
              {f.label}
              <span className="count">
                {f.id === 'active' ? lessons.length - doneCount : f.id === 'completed' ? doneCount : lessons.length}
              </span>
            </button>
          ))}
        </div>
        {confirmReset ? (
          <div className="confirm">
            <span>Erase all progress?</span>
            <button className="btn danger small" onClick={resetEverything}>Yes, reset</button>
            <button className="btn ghost small" onClick={() => setConfirmReset(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn ghost small" onClick={() => setConfirmReset(true)}>⟲ Reset everything</button>
        )}
      </div>

      {books.map(book => {
        const items = lessons.filter(l => l.book === book && visible(progress[lessonKey(l.id)] === 'done'));
        if (items.length === 0) return null;
        return (
          <section key={book}>
            <h2 className="book-title">📘 {book}</h2>
            <div className="grid">
              {items.map(l => {
                const red = l.cards.filter(c => progress[c.id] === 'read').length;
                const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
                const left = l.cards.length - red - deleted;
                const pct = l.cards.length ? Math.round(((red + deleted) / l.cards.length) * 100) : 0;
                const done = progress[lessonKey(l.id)] === 'done';
                return (
                  <article key={l.id} className={`lesson-card${done ? ' is-done' : ''}`}>
                    <div className="lesson-head">
                      <div className="lesson-name">
                        <h3>{l.label}</h3>
                        {done && <span className="badge-done">✓ Completed</span>}
                      </div>
                      <p className="muted">{l.subtitle}</p>
                    </div>
                    <div className="bar"><div style={{ width: `${pct}%` }} /></div>
                    <div className="chips">
                      <span className="chip">{left} left</span>
                      <span className="chip read">{red} read</span>
                      {deleted > 0 && <span className="chip gray">{deleted} deleted</span>}
                      {(red > 0 || deleted > 0 || done) && (
                        <ConfirmButton
                          className="btn ghost small"
                          label="⟲ Reset"
                          confirmLabel="Reset lesson?"
                          onConfirm={() =>
                            progressStore.clear(user.uid, [...l.cards.map(c => c.id), lessonKey(l.id)]).catch(console.error)
                          }
                        />
                      )}
                    </div>
                    <div className="lesson-actions">
                      <button className="btn primary" onClick={() => onOpen(l.id)}>Study</button>
                      <button className="btn ghost" onClick={() => onTest(l.id)}>Test</button>
                      {done ? (
                        <button className="btn ghost" onClick={() => setDone(l.id, false)}>Reopen</button>
                      ) : (
                        <button className="btn success" onClick={() => setDone(l.id, true)}>Done</button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      {lessons.every(l => !visible(progress[lessonKey(l.id)] === 'done')) && (
        <div className="empty">
          {filter === 'completed' ? 'No completed lessons yet. Finish a lesson and it will appear here.' : 'Every lesson is completed. 🎉'}
        </div>
      )}
    </div>
  );
}
