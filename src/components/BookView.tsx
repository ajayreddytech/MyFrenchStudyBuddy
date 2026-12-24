import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { Lesson } from '../data';
import { activeCards, bookKey, lessonKey, progressStore } from '../progress';
import { addLearnEntry, learnedIds, useLearnLog } from '../learnLog';
import { useProgress } from '../useProgress';
import { ConfirmButton } from './ConfirmButton';
import { celebrate } from '../celebrate';

interface Props {
  book: string;
  lessons: Lesson[]; // the built-in book plus any uploaded PDF books
  uid: string;
  onClose: () => void;
  onOpenLesson: (lessonId: string) => void;
  onTest: (lessonId: string | null) => void;
}

type Tab = 'learning' | 'completed' | 'overview';

// One lesson at a time. A lesson unlocks only when every lesson before it in this book is done.
// A lesson is marked done by itself once all its cards are handled. Tests are only in the Completed tab.
export function BookView({ book, lessons, uid, onClose, onOpenLesson, onTest }: Props) {
  const progress = useProgress(uid);
  const bookLessons = lessons.filter(l => l.book === book);
  const cardCount = bookLessons.reduce((n, l) => n + activeCards(l.cards, progress).length, 0);
  const learnLog = useLearnLog(uid);
  const learned = learnedIds(learnLog, bookLessons, progress);
  const cardsDone = bookLessons.flatMap(l => l.cards).filter(c => learned.has(c.id)).length;
  const bookDone = progress[bookKey(book)] === 'done';
  const completed = bookLessons.filter(l => progress[lessonKey(l.id)] === 'done');
  const doneCount = completed.length;
  const [tab, setTab] = useState<Tab>('learning');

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

  // ← / → move between unlocked lessons. Ignored while a dialog (such as Test) is open or the Completed tab is shown.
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

  const setBookDone = (done: boolean) => {
    if (done) celebrate('book');
    return progressStore.set(uid, bookKey(book), done ? 'done' : null).catch(console.error);
  };
  const reopenLesson = (id: string) => progressStore.set(uid, lessonKey(id), null).catch(console.error);
  const resetLesson = (l: Lesson) => {
    // Reset ends the learning cycles in this lesson, so those cards leave the schedule.
    addLearnEntry(uid, { kind: 'reset', lessonId: l.id });
    return progressStore.clear(uid, [...l.cards.filter(c => progress[c.id] !== 'deleted').map(c => c.id), lessonKey(l.id)]).catch(console.error);
  };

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
          <h1>
            <button className="book-home-btn" onClick={onClose} aria-label="Go to Home" title="Go to Home">📘</button>
            {' '}{book}
          </h1>
          <p className="muted">
            {bookLessons.length} lessons · {doneCount} lessons completed · {cardCount} cards · {cardsDone} cards completed
          </p>
        </div>
        <div className="book-top-actions">
          <button className="btn test-btn" onClick={() => onTest(null)}>📝 Test This Book</button>
          {bookDone ? (
            <button className="btn ghost" onClick={() => setBookDone(false)}>↺ Reopen Book</button>
          ) : (
            <button className="btn success" onClick={() => setBookDone(true)}>✓ Book Done</button>
          )}
          <button className="btn close-btn" onClick={onClose}>✕ Close Book</button>
        </div>
      </header>

      <div className="segmented book-tabs">
        <button className={tab === 'learning' ? 'on' : ''} onClick={() => setTab('learning')}>
          Learning
          <span className="count">{bookLessons.length - doneCount}</span>
        </button>
        <button className={tab === 'completed' ? 'on' : ''} onClick={() => setTab('completed')}>
          Completed Lessons
          <span className="count">{doneCount}</span>
        </button>
        <button className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}>
          Overview
          <span className="count">{bookLessons.length}</span>
        </button>
      </div>

      {tab === 'overview' && (
        <div className="overview-list">
          <p className="muted overview-summary">
            {doneCount} completed · {maxUnlocked + 1 - doneCount > 0 ? maxUnlocked + 1 - doneCount : 0} unlocked and open · {bookLessons.length - maxUnlocked - 1 > 0 ? bookLessons.length - maxUnlocked - 1 : 0} locked
          </p>
          {bookLessons.map((l, i) => {
            const locked = i > maxUnlocked;
            const done = progress[lessonKey(l.id)] === 'done';
            const read = l.cards.filter(c => progress[c.id] === 'read').length;
            const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
            const left = activeCards(l.cards, progress).length - read;
            const pct = activeCards(l.cards, progress).length ? Math.round((read / activeCards(l.cards, progress).length) * 100) : 0;
            const status = done ? 'completed' : locked ? 'locked' : 'unlocked';
            return (
              <button
                key={l.id}
                className={`overview-row ${status}`}
                disabled={locked}
                onClick={() => onOpenLesson(l.id)}
                aria-label={`${l.label}: ${status}`}
              >
                <span className="ov-num">{i + 1}</span>
                <span className="ov-main">
                  <b>{l.label}</b>
                  <span className="muted">{l.subtitle} · {activeCards(l.cards, progress).length} cards</span>
                  <span className="bar"><span style={{ width: `${pct}%` }} /></span>
                </span>
                <span className="ov-counts">{left} left · {read} read · {deleted} deleted</span>
                <span className={`ov-status ${status}`}>
                  {status === 'locked' ? '🔒 Locked' : status === 'completed' ? '✓ Completed' : '🔓 Unlocked'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'learning' && lesson && (() => {
        const l = lesson;
        const read = l.cards.filter(c => progress[c.id] === 'read').length;
        const deleted = l.cards.filter(c => progress[c.id] === 'deleted').length;
        const left = activeCards(l.cards, progress).length - read;
        const pct = activeCards(l.cards, progress).length ? Math.round((read / activeCards(l.cards, progress).length) * 100) : 0;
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
                      confirmLabel="Reset Lesson?"
                      onConfirm={() => resetLesson(l)}
                    />
                  </span>
                )}
              </div>
              {/* Buttons in the footer do their own job; they must not also open the lesson. */}
              <div className="lesson-actions" onClick={stop}>
                <button className="btn primary" onClick={() => onOpenLesson(l.id)}>Study</button>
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
                ? `🔒 Finish this lesson's cards to unlock ${nextLessonLabel}`
                : '← → or swipe to move between unlocked lessons'}
            </p>
          </div>
        );
      })()}

      {tab === 'learning' && bookLessons.length > 0 && !lesson && (
        <div className="empty">Every lesson is complete. Open the Completed lessons tab to test yourself.</div>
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
                <p className="muted">{l.subtitle} · {activeCards(l.cards, progress).length} cards</p>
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

      {bookLessons.length === 0 && <div className="empty">No lessons in this book.</div>}
    </div>
  );
}
