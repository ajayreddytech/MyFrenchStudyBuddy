import { useState } from 'react';
import type { Lesson } from '../data';
import { bookKey, lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { celebrate } from '../celebrate';

interface Props {
  book: string;
  lessons: Lesson[]; // the built-in book plus any uploaded PDF books
  uid: string;
  onClose: () => void;
  onOpenLesson: (lessonId: string) => void;
  onTest: (lessonId: string | null) => void;
}

type Tab = 'learning' | 'completed';

// The book as a list of lessons. A lesson unlocks when every lesson before it is done.
// A lesson marks itself done once all its cards are handled. Tests live under Test and in the Completed tab.
export function BookView({ book, lessons, uid, onClose, onOpenLesson, onTest }: Props) {
  const progress = useProgress(uid);
  const [tab, setTab] = useState<Tab>('learning');
  const [menuOpen, setMenuOpen] = useState(false);

  const bookLessons = lessons.filter(l => l.book === book);
  const cards = bookLessons.flatMap(l => l.cards);
  const cardCount = cards.length;
  const cardsDone = cards.filter(c => progress[c.id] === 'read' || progress[c.id] === 'deleted').length;
  const pct = cardCount ? Math.round((cardsDone / cardCount) * 100) : 0;
  const bookDone = progress[bookKey(book)] === 'done';
  const completed = bookLessons.filter(l => progress[lessonKey(l.id)] === 'done');
  const doneCount = completed.length;

  // Index of the lesson to study now: the first one not yet done. -1 when every lesson is done.
  const currentIndex = bookLessons.findIndex(l => progress[lessonKey(l.id)] !== 'done');
  const current = currentIndex >= 0 ? bookLessons[currentIndex] : undefined;
  const lockedAfter = currentIndex >= 0 && currentIndex < bookLessons.length - 1;

  const setBookDone = (done: boolean) => {
    if (done) celebrate('book');
    return progressStore.set(uid, bookKey(book), done ? 'done' : null).catch(console.error);
  };
  const reopenLesson = (id: string) => progressStore.set(uid, lessonKey(id), null).catch(console.error);

  return (
    <div className="page book-page">
      <header className="bk-top">
        <button className="btn ghost bk-back" onClick={onClose} aria-label="Back to books">←</button>
        <div className="bk-title">
          <span className="eyebrow">Book</span>
          <h1>📘 {book}</h1>
        </div>
        <div className="menu-wrap">
          <button
            className="btn ghost menu-btn"
            aria-label="Book options"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(o => !o)}
          >
            ⋯
          </button>
          {menuOpen && (
            <>
              <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="menu" role="menu">
                {bookDone ? (
                  <button role="menuitem" onClick={() => { setMenuOpen(false); setBookDone(false); }}>↺ Reopen Book</button>
                ) : (
                  <button role="menuitem" onClick={() => { setMenuOpen(false); setBookDone(true); }}>✓ Mark Book Done</button>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Summary: how far along the book is, and the one next step. */}
      <section className="bk-hero">
        <div className="bk-ring" style={{ ['--pct' as string]: pct }}>
          <span>{pct}%</span>
        </div>
        <div className="bk-stats">
          <div className="bk-stat">
            <b>{doneCount} / {bookLessons.length}</b>
            <span>lessons completed</span>
          </div>
          <div className="bk-stat">
            <b>{cardsDone} / {cardCount}</b>
            <span>cards handled</span>
          </div>
        </div>
      </section>

      <div className="bk-actions">
        {current ? (
          <button className="btn primary" onClick={() => onOpenLesson(current.id)}>Continue · {current.label} →</button>
        ) : (
          <div className="bk-all-done">🎉 Every lesson in this book is complete</div>
        )}
        <button className="btn ghost" onClick={() => onTest(null)}>📝 Test</button>
      </div>

      <div className="segmented book-tabs">
        <button className={tab === 'learning' ? 'on' : ''} onClick={() => setTab('learning')}>
          Learning
          <span className="count">{bookLessons.length - doneCount}</span>
        </button>
        <button className={tab === 'completed' ? 'on' : ''} onClick={() => setTab('completed')}>
          Completed
          <span className="count">{doneCount}</span>
        </button>
      </div>

      {tab === 'learning' && (
        <>
          <ol className="bk-list">
            {bookLessons.map((l, i) => {
              const status = progress[lessonKey(l.id)] === 'done' ? 'done' : i === currentIndex ? 'current' : 'locked';
              const read = l.cards.filter(c => progress[c.id] === 'read').length;
              const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
              const left = l.cards.length - read - deleted;
              const lessonPct = l.cards.length ? Math.round(((read + deleted) / l.cards.length) * 100) : 0;
              const side = status === 'done' ? 'Done' : status === 'locked' ? `${l.cards.length} cards` : `${left} left`;
              return (
                <li key={l.id}>
                  <button
                    className={`bk-lesson ${status}`}
                    disabled={status === 'locked'}
                    onClick={() => onOpenLesson(l.id)}
                    aria-label={`${l.label}, ${side}`}
                  >
                    <span className="bk-num">{status === 'done' ? '✓' : status === 'locked' ? '🔒' : i + 1}</span>
                    <span className="bk-body">
                      <strong>{l.label}</strong>
                      <span className="bk-sub">{l.subtitle}</span>
                      <span className="bk-mini"><span style={{ width: `${lessonPct}%` }} /></span>
                    </span>
                    <span className="bk-side">{side}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {lockedAfter && (
            <p className="bk-foot">🔒 Finish this lesson to unlock the next one.</p>
          )}
          {bookLessons.length === 0 && <div className="empty">No lessons in this book.</div>}
        </>
      )}

      {tab === 'completed' && (
        <div className="completed-list">
          {completed.length === 0 && (
            <div className="empty">No completed lessons yet. A lesson moves here once all its cards are handled.</div>
          )}
          {completed.map(l => (
            <article key={l.id} className="completed-row">
              <div className="completed-info">
                <h3>{l.label}</h3>
                <p className="muted">{l.subtitle} · {l.cards.length} cards</p>
              </div>
              <div className="completed-actions">
                <button className="btn test-btn" onClick={() => onTest(l.id)}>📝 Test</button>
                <button className="btn ghost" onClick={() => onOpenLesson(l.id)}>Review</button>
                <button className="btn ghost" onClick={() => reopenLesson(l.id)}>Reopen</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
