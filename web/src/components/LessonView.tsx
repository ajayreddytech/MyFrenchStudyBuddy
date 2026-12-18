import { useState } from 'react';
import type { Lesson } from '../data';
import { progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { SwipeCard, type Exit } from './SwipeCard';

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
  const red = lesson.cards.filter(c => progress[c.id] === 'red');
  const deleted = lesson.cards.filter(c => progress[c.id] === 'deleted');
  const stack = active.slice(0, 3);

  // Animate the card out, then save: 'red' for swipe/tap left or right, 'deleted' for delete.
  const decide = (kind: Exit) => {
    const top = active[0];
    if (!top || exiting) return;
    setExiting({ id: top.id, kind });
    setTimeout(() => {
      setExiting(null);
      progressStore.set(uid, top.id, kind === 'delete' ? 'deleted' : 'red').catch(console.error);
    }, 280);
  };

  const reloadAll = () => progressStore.clear(uid, red.map(c => c.id)).catch(console.error);
  const restoreDeleted = () => progressStore.clear(uid, deleted.map(c => c.id)).catch(console.error);

  return (
    <div className="page lesson-page">
      <header className="lesson-top">
        <button className="btn ghost small" onClick={onBack}>← Lessons</button>
        <div className="lesson-title">
          <h2>{lesson.label}</h2>
          <p className="muted">{lesson.subtitle}</p>
        </div>
        <button className="btn ghost small" onClick={onTest}>📝 Test</button>
      </header>

      <div className="counts">
        <span className="chip">{active.length} left</span>
        <span className="chip red">{red.length} red</span>
        {deleted.length > 0 && <span className="chip gray">{deleted.length} deleted</span>}
        <button className="btn ghost small" onClick={reloadAll} disabled={red.length === 0}>↻ Reload all cards</button>
        {deleted.length > 0 && (
          <button className="btn ghost small" onClick={restoreDeleted}>Restore deleted</button>
        )}
      </div>

      {active.length === 0 ? (
        <div className="done">
          <div className="done-icon">🎉</div>
          <h3>All cards done</h3>
          <p className="muted">Reload the cards to revise, or go back to your lessons.</p>
          <div className="done-actions">
            <button className="btn primary" onClick={reloadAll} disabled={red.length === 0}>↻ Reload all cards</button>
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
            <button className="ctrl red-btn" onClick={() => decide('left')} aria-label="Mark red, left">◀ Red</button>
            <button className="ctrl delete-btn" onClick={() => decide('delete')} aria-label="Delete card">🗑 Delete</button>
            <button className="ctrl red-btn" onClick={() => decide('right')} aria-label="Mark red, right">Red ▶</button>
          </div>
          <p className="hint">Swipe or tap: left or right marks the card red. Delete removes it for good.</p>
        </>
      )}
    </div>
  );
}
