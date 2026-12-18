import { useState } from 'react';
import type { Lesson } from '../data';
import { lessons } from '../data';
import { bookKey, lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { ConfirmButton } from './ConfirmButton';

interface Props {
  book: string;
  uid: string;
  onClose: () => void;
  onOpenLesson: (lessonId: string) => void;
  onTest: (lessonId: string | null) => void;
}

type Filter = 'active' | 'completed' | 'all';

export function BookView({ book, uid, onClose, onOpenLesson, onTest }: Props) {
  const progress = useProgress(uid);
  const [filter, setFilter] = useState<Filter>('active');
  const bookLessons = lessons.filter(l => l.book === book);
  const cardCount = bookLessons.reduce((n, l) => n + l.cards.length, 0);
  const bookDone = progress[bookKey(book)] === 'done';
  const doneCount = bookLessons.filter(l => progress[lessonKey(l.id)] === 'done').length;
  const visible = (done: boolean) => filter === 'all' || (filter === 'completed') === done;

  const setBookDone = (done: boolean) => progressStore.set(uid, bookKey(book), done ? 'done' : null).catch(console.error);
  const setLessonDone = (id: string, done: boolean) =>
    progressStore.set(uid, lessonKey(id), done ? 'done' : null).catch(console.error);
  const resetLesson = (l: Lesson) =>
    progressStore.clear(uid, [...l.cards.map(c => c.id), lessonKey(l.id)]).catch(console.error);

  const shown = bookLessons.filter(l => visible(progress[lessonKey(l.id)] === 'done'));

  return (
    <div className="page">
      <header className="book-top">
        <button className="btn ghost" onClick={onClose}>✕ Close book</button>
        <div className="book-title-block">
          <div className="eyebrow">Book</div>
          <h1>📘 {book}</h1>
          <p className="muted">
            {bookLessons.length} lessons · {cardCount} cards · {doneCount} done
          </p>
        </div>
        <div className="book-top-actions">
          <button className="btn accent" onClick={() => onTest(null)}>📝 Test book</button>
          {bookDone ? (
            <>
              <span className="badge-done">✓ Book done</span>
              <button className="btn ghost" onClick={() => setBookDone(false)}>Reopen book</button>
            </>
          ) : (
            <button className="btn success" onClick={() => setBookDone(true)}>✓ Book done</button>
          )}
        </div>
      </header>

      <div className="toolbar">
        <div className="segmented">
          {(['active', 'completed', 'all'] as Filter[]).map(f => (
            <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
              {f === 'active' ? 'Active' : f === 'completed' ? 'Completed' : 'All lessons'}
              <span className="count">
                {f === 'active' ? bookLessons.length - doneCount : f === 'completed' ? doneCount : bookLessons.length}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid lessons-grid">
        {shown.map(l => {
          const read = l.cards.filter(c => progress[c.id] === 'read').length;
          const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
          const left = l.cards.length - read - deleted;
          const pct = l.cards.length ? Math.round(((read + deleted) / l.cards.length) * 100) : 0;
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
                <span className="chip read">{read} read</span>
                {deleted > 0 && <span className="chip gray">{deleted} deleted</span>}
                {(read > 0 || deleted > 0 || done) && (
                  <ConfirmButton
                    className="btn ghost small"
                    label="⟲ Reset"
                    confirmLabel="Reset lesson?"
                    onConfirm={() => resetLesson(l)}
                  />
                )}
              </div>
              <div className="lesson-actions">
                <button className="btn primary" onClick={() => onOpenLesson(l.id)}>Study</button>
                <button className="btn ghost" onClick={() => onTest(l.id)}>Test</button>
                {done ? (
                  <button className="btn ghost" onClick={() => setLessonDone(l.id, false)}>Reopen</button>
                ) : (
                  <button className="btn success" onClick={() => setLessonDone(l.id, true)}>Done</button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {shown.length === 0 && (
        <div className="empty">
          {filter === 'completed' ? 'No completed lessons in this book yet.' : 'All lessons in this book are done. 🎉'}
        </div>
      )}
    </div>
  );
}
