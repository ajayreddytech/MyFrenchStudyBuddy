import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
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

// One lesson at a time. A lesson unlocks only when every lesson before it in this book is done.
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

  // The highest lesson the learner may open: the first one not yet done (or the last one, when all are done).
  const firstOpen = bookLessons.findIndex(l => progress[lessonKey(l.id)] !== 'done');
  const maxUnlocked = firstOpen === -1 ? Math.max(0, bookLessons.length - 1) : firstOpen;
  const current = bookLessons[maxUnlocked];

  // The lesson the learner has moved to with the arrows. It never goes past the unlocked lesson.
  const [picked, setPicked] = useState<number | null>(null);
  const index = Math.max(0, Math.min(picked ?? maxUnlocked, maxUnlocked));
  const lesson: Lesson | undefined = bookLessons[index];

  const go = (delta: number) => {
    const next = Math.max(0, Math.min(index + delta, maxUnlocked));
    if (next !== index) setPicked(next);
  };

  // ← / → move between unlocked lessons. Ignored while a dialog is open or the Completed tab is shown.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || tab !== 'learning' || document.querySelector('.modal-backdrop')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Swipe left / right on the card to move. A swipe must not also count as a tap that opens the lesson.
  const swipeStart = useRef<number | null>(null);
  const swiped = useRef(false);
  const onPointerDown = (e: PointerEvent) => {
    swiped.current = false;
    if ((e.target as HTMLElement).closest('button, .stop-click')) { swipeStart.current = null; return; }
    swipeStart.current = e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (swipeStart.current === null) return;
    const dx = e.clientX - swipeStart.current;
    swipeStart.current = null;
    if (Math.abs(dx) > 10) swiped.current = true;
    if (dx < -50) go(1);
    if (dx > 50) go(-1);
  };
  const stop = (e: MouseEvent) => e.stopPropagation();
  const open = (id: string) => () => {
    if (swiped.current) { swiped.current = false; return; }
    onOpenLesson(id);
  };

  const setBookDone = (done: boolean) => {
    if (done) celebrate('book');
    return progressStore.set(uid, bookKey(book), done ? 'done' : null).catch(console.error);
  };
  const reopenLesson = (id: string) => progressStore.set(uid, lessonKey(id), null).catch(console.error);

  const nextLocked = index === maxUnlocked && maxUnlocked < bookLessons.length - 1;
  const nextLessonLabel = bookLessons[maxUnlocked + 1]?.label;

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

      {tab === 'learning' && lesson && (() => {
        const l = lesson;
        const read = l.cards.filter(c => progress[c.id] === 'read').length;
        const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
        const left = l.cards.length - read - deleted;
        const lessonPct = l.cards.length ? Math.round(((read + deleted) / l.cards.length) * 100) : 0;
        const done = progress[lessonKey(l.id)] === 'done';
        const label = done ? 'Review' : read + deleted > 0 ? 'Continue' : 'Study';
        return (
          <div className="lesson-stage">
            <article
              key={l.id}
              className={`lesson-card lesson-single${done ? ' is-done' : ''}`}
              role="button"
              tabIndex={0}
              onClick={open(l.id)}
              onKeyDown={e => { if (e.key === 'Enter') onOpenLesson(l.id); }}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={() => { swipeStart.current = null; }}
            >
              <div className="lesson-head">
                <div className="lesson-name">
                  <h3>{l.label}</h3>
                  {done && <span className="badge-done">✓ Completed</span>}
                </div>
                <p className="muted">{l.subtitle}</p>
              </div>
              <div className="bar"><div style={{ width: `${lessonPct}%` }} /></div>
              <div className="chips">
                <span className="chip">{left} left</span>
                <span className="chip read">{read} read</span>
                {deleted > 0 && <span className="chip gray">{deleted} deleted</span>}
              </div>
              <div className="lesson-actions" onClick={stop}>
                <button className="btn primary" onClick={() => onOpenLesson(l.id)}>{label}</button>
              </div>
            </article>

            <div className="stage-nav">
              <button className="nav-btn" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous lesson">‹</button>
              <span className="stage-count">
                Lesson {index + 1} of {bookLessons.length}
                <span className="muted"> · unlocked {maxUnlocked + 1}</span>
              </span>
              <button className="nav-btn" onClick={() => go(1)} disabled={index >= maxUnlocked} aria-label="Next lesson">›</button>
            </div>
            <p className="stage-hint">
              {nextLocked
                ? `🔒 Finish this lesson to unlock ${nextLessonLabel}`
                : '← → or swipe to move between unlocked lessons'}
            </p>
          </div>
        );
      })()}

      {tab === 'learning' && bookLessons.length === 0 && <div className="empty">No lessons in this book.</div>}
      {tab === 'learning' && bookLessons.length > 0 && !lesson && (
        <div className="empty">Every lesson is complete. Open the Completed tab to test yourself.</div>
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
