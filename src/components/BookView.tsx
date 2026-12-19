import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { Lesson } from '../data';
import { bookKey, lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { ConfirmButton } from './ConfirmButton';

interface Props {
  book: string;
  lessons: Lesson[]; // the built-in book plus any uploaded PDF books
  uid: string;
  onClose: () => void;
  onOpenLesson: (lessonId: string) => void;
  onTest: (lessonId: string | null) => void;
}

// One lesson at a time. A lesson unlocks only when every lesson before it in this book is done.
export function BookView({ book, lessons, uid, onClose, onOpenLesson, onTest }: Props) {
  const progress = useProgress(uid);
  const bookLessons = lessons.filter(l => l.book === book);
  const cardCount = bookLessons.reduce((n, l) => n + l.cards.length, 0);
  const bookDone = progress[bookKey(book)] === 'done';
  const doneCount = bookLessons.filter(l => progress[lessonKey(l.id)] === 'done').length;

  // Highest index the learner may open: the first lesson not yet done (or the last one, if all are done).
  const firstOpen = bookLessons.findIndex(l => progress[lessonKey(l.id)] !== 'done');
  const maxUnlocked = firstOpen === -1 ? bookLessons.length - 1 : firstOpen;
  // The lesson the learner picked with the arrows; it never goes past the unlocked limit.
  const [picked, setPicked] = useState<number | null>(null);
  const index = Math.max(0, Math.min(picked ?? maxUnlocked, maxUnlocked));
  const lesson: Lesson | undefined = bookLessons[index];

  const go = (delta: number) => {
    const next = Math.max(0, Math.min(index + delta, maxUnlocked));
    if (next !== index) setPicked(next);
  };

  // ← / → move between unlocked lessons. Ignored while a dialog (such as Test) is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || document.querySelector('.modal-backdrop')) return;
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

  const setBookDone = (done: boolean) => progressStore.set(uid, bookKey(book), done ? 'done' : null).catch(console.error);
  const setLessonDone = (id: string, done: boolean) =>
    progressStore.set(uid, lessonKey(id), done ? 'done' : null).catch(console.error);
  const resetLesson = (l: Lesson) =>
    progressStore.clear(uid, [...l.cards.filter(c => progress[c.id] !== 'deleted').map(c => c.id), lessonKey(l.id)]).catch(console.error);

  const stop = (e: MouseEvent) => e.stopPropagation();
  const open = (id: string) => () => {
    if (swiped.current) { swiped.current = false; return; }
    onOpenLesson(id);
  };

  const nextLocked = index === maxUnlocked && maxUnlocked < bookLessons.length - 1;
  const nextLessonLabel = bookLessons[maxUnlocked + 1]?.label;

  return (
    <div className="page book-page">
      <header className="book-top">
        <div className="book-title-block">
          <span className="eyebrow">Book</span>
          <h1>📘 {book}</h1>
          <p className="muted">
            {bookLessons.length} lessons · {cardCount} cards · {doneCount} done
          </p>
        </div>
        <div className="book-top-actions">
          <button className="btn test-btn" onClick={() => onTest(null)}>📝 Test this book</button>
          {bookDone ? (
            <button className="btn ghost" onClick={() => setBookDone(false)}>↺ Reopen book</button>
          ) : (
            <button className="btn success" onClick={() => setBookDone(true)}>✓ Book done</button>
          )}
          <button className="btn close-btn" onClick={onClose}>✕ Close book</button>
        </div>
      </header>

      {lesson && (() => {
        const l = lesson;
        const read = l.cards.filter(c => progress[c.id] === 'read').length;
        const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
        const left = l.cards.length - read - deleted;
        const pct = l.cards.length ? Math.round(((read + deleted) / l.cards.length) * 100) : 0;
        const done = progress[lessonKey(l.id)] === 'done';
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
              <div className="bar"><div style={{ width: `${pct}%` }} /></div>
              <div className="chips">
                <span className="chip">{left} left</span>
                <span className="chip read">{read} read</span>
                {deleted > 0 && <span className="chip gray">{deleted} deleted</span>}
                {(read > 0 || deleted > 0 || done) && (
                  <span className="stop-click" onClick={stop}>
                    <ConfirmButton
                      className="btn ghost small"
                      label="⟲ Reset"
                      confirmLabel="Reset lesson?"
                      onConfirm={() => resetLesson(l)}
                    />
                  </span>
                )}
              </div>
              {/* Buttons in the footer do their own job; they must not also open the lesson. */}
              <div className="lesson-actions" onClick={stop}>
                <button className="btn primary" onClick={() => onOpenLesson(l.id)}>Study</button>
                <button className="btn ghost" onClick={() => onTest(l.id)}>Test</button>
                {done ? (
                  <button className="btn ghost" onClick={() => setLessonDone(l.id, false)}>Reopen</button>
                ) : (
                  <button className="btn success" onClick={() => setLessonDone(l.id, true)}>Done</button>
                )}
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
                ? `🔒 Mark this lesson done to unlock ${nextLessonLabel}`
                : '← → or swipe to move between unlocked lessons'}
            </p>
          </div>
        );
      })()}

      {bookLessons.length === 0 && <div className="empty">No lessons in this book.</div>}
    </div>
  );
}
