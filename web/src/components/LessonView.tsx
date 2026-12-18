import { useEffect, useState } from 'react';
import type { Lesson } from '../data';
import { lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { SwipeCard, type Exit } from './SwipeCard';
import { ConfirmButton } from './ConfirmButton';

interface Props {
  lesson: Lesson;
  uid: string;
  onBack: () => void;
  onTest: () => void;
}

export function LessonView({ lesson, uid, onBack, onTest }: Props) {
  const progress = useProgress(uid);
  const [exiting, setExiting] = useState<{ id: string; kind: Exit } | null>(null);

  const active = lesson.cards.filter(c => !progress[c.id]);
  const read = lesson.cards.filter(c => progress[c.id] === 'read');
  const deleted = lesson.cards.filter(c => progress[c.id] === 'deleted');
  const stack = active.slice(0, 3);

  // Animate the card out, then save: 'read' for swipe/tap left or right, 'deleted' for delete.
  const decide = (kind: Exit) => {
    const top = active[0];
    if (!top || exiting) return;
    setExiting({ id: top.id, kind });
    setTimeout(() => {
      setExiting(null);
      progressStore.set(uid, top.id, kind === 'delete' ? 'deleted' : 'read').catch(console.error);
    }, 280);
  };

  // Keyboard: ← or → or Enter marks the card read.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        decide(e.key === 'ArrowLeft' ? 'left' : 'right');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const reloadAll = () => progressStore.clear(uid, read.map(c => c.id)).catch(console.error);
  const restoreDeleted = () => progressStore.clear(uid, deleted.map(c => c.id)).catch(console.error);
  // Clears every card in this lesson (read and deleted) and the lesson's Done flag.
  const resetLesson = () =>
    progressStore.clear(uid, [...lesson.cards.map(c => c.id), lessonKey(lesson.id)]).catch(console.error);
  const finishLesson = async () => {
    await progressStore.set(uid, lessonKey(lesson.id), 'done').catch(console.error);
    onBack();
  };

  return (
    <div className="page lesson-page">
      <header className="lesson-top">
        <button className="btn ghost small" onClick={onBack}>← Lessons</button>
        <div className="lesson-title">
          <h2>{lesson.label}</h2>
          <p className="muted">{lesson.subtitle}</p>
        </div>
        <div className="lesson-top-actions">
          <button className="btn ghost small" onClick={onTest}>📝 Test</button>
          <button className="btn success small" onClick={finishLesson}>✓ Lesson done</button>
        </div>
      </header>

      <div className="counts">
        <span className="chip">{active.length} left</span>
        <span className="chip read">{read.length} read</span>
        {deleted.length > 0 && <span className="chip gray">{deleted.length} deleted</span>}
        <button className="btn ghost small" onClick={reloadAll} disabled={read.length === 0}>↻ Reload all cards</button>
        <ConfirmButton
          className="btn ghost small"
          label="⟲ Reset lesson"
          confirmLabel="Reset this lesson?"
          onConfirm={resetLesson}
        />
        {deleted.length > 0 && <button className="btn ghost small" onClick={restoreDeleted}>Restore deleted</button>}
      </div>

      {active.length === 0 ? (
        <div className="done">
          <div className="done-icon">🎉</div>
          <h3>All cards done</h3>
          <p className="muted">Reload the cards to revise, or mark the lesson done.</p>
          <div className="done-actions">
            <button className="btn primary" onClick={reloadAll} disabled={read.length === 0}>↻ Reload all cards</button>
            <button className="btn success" onClick={finishLesson}>✓ Lesson done</button>
            <button className="btn ghost" onClick={onBack}>Back to lessons</button>
          </div>
        </div>
      ) : (
        <>
          <div className="deck">
            {[...stack].reverse().map((card, rev) => {
              const depth = stack.length - 1 - rev;
              return (
                <SwipeCard
                  key={card.id}
                  card={card}
                  isTop={depth === 0}
                  depth={depth}
                  exit={exiting?.id === card.id ? exiting.kind : null}
                  onSwipe={dir => decide(dir)}
                />
              );
            })}
          </div>
          <div className="controls">
            <button className="ctrl read-btn" onClick={() => decide('left')} aria-label="Mark read, left">◀ Read</button>
            <button className="ctrl delete-btn" onClick={() => decide('delete')} aria-label="Delete card">🗑 Delete</button>
            <button className="ctrl read-btn" onClick={() => decide('right')} aria-label="Mark read, right">Read ▶</button>
          </div>
          <p className="hint">← / → / Enter or swipe marks a card read. Tap Delete to remove it for good.</p>
        </>
      )}
    </div>
  );
}
