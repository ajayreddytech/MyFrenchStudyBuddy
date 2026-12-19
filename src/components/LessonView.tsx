import { useEffect, useState } from 'react';
import type { Lesson } from '../data';
import { lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { useCustomCards } from '../customCards';
import { playFrench } from '../speech';
import { SwipeCard, type Exit } from './SwipeCard';
import { ConfirmButton } from './ConfirmButton';
import { AddWord } from './AddWord';

interface Props {
  lesson: Lesson;
  uid: string;
  onBack: () => void;
  onTest: () => void;
}

export function LessonView({ lesson, uid, onBack, onTest }: Props) {
  const progress = useProgress(uid);
  // The lesson's cards plus any words the learner added to it.
  const custom = useCustomCards(uid, lesson.id);
  const cards = [...lesson.cards, ...custom.map(c => ({ ...c, lessonLabel: lesson.label }))];
  const [adding, setAdding] = useState(false);
  const [exiting, setExiting] = useState<{ id: string; kind: Exit } | null>(null);
  // Cards marked read in this session, most recent last. ← brings the latest one back.
  const [history, setHistory] = useState<string[]>([]);
  // A card brought back with ← is shown first until it is decided again.
  const [front, setFront] = useState<string | null>(null);
  // The card deleted most recently in this session, so a mistaken delete can be undone.
  const [lastDeleted, setLastDeleted] = useState<string | null>(null);

  const remaining = cards.filter(c => !progress[c.id]);
  const frontCard = front ? remaining.find(c => c.id === front) : undefined;
  const active = frontCard ? [frontCard, ...remaining.filter(c => c.id !== front)] : remaining;
  const read = cards.filter(c => progress[c.id] === 'read');
  const deleted = cards.filter(c => progress[c.id] === 'deleted');
  const stack = active.slice(0, 3);

  // → / swipe right / Enter: mark the top card read. Delete: remove it for good.
  // ← / swipe left: bring back the most recent card read in this session.
  const decide = (kind: Exit | 'undo') => {
    if (kind === 'undo') {
      const last = history[history.length - 1];
      if (!last || exiting) return;
      setHistory(h => h.slice(0, -1));
      setFront(last);
      progressStore.clear(uid, [last]).catch(console.error);
      return;
    }
    const top = active[0];
    if (!top || exiting) return;
    setExiting({ id: top.id, kind });
    setTimeout(() => {
      setExiting(null);
      setFront(null);
      if (kind === 'delete') {
        setLastDeleted(top.id);
        progressStore.set(uid, top.id, 'deleted').catch(console.error);
      } else {
        setLastDeleted(null);
        setHistory(h => [...h, top.id]);
        progressStore.set(uid, top.id, 'read').catch(console.error);
      }
    }, 280);
  };

  // Each time a new card comes to the top, play its French word (like pressing Listen).
  const topId = active[0]?.id;
  useEffect(() => {
    const top = active[0];
    if (top) playFrench(top.fr, false);
    // Runs only when the top card changes, not on every re-render.
  }, [topId]);

  // Keyboard: ← undo, → or Enter mark read, ↑ listen, ↓ slow. Keys typed in the Ask box are left alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || adding) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.ask, input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        decide('undo');
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        decide('right');
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        // ↑ plays the top card like Listen; ↓ plays it slowly like Slow.
        e.preventDefault();
        const top = active[0];
        if (top) playFrench(top.fr, e.key === 'ArrowDown');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Brings back the card deleted by mistake. Only works right after the delete, in this session.
  const undoDelete = () => {
    if (!lastDeleted || exiting) return;
    const id = lastDeleted;
    setLastDeleted(null);
    setFront(id);
    progressStore.clear(uid, [id]).catch(console.error);
  };
  const reloadAll = () => {
    setHistory([]);
    setFront(null);
    setLastDeleted(null);
    progressStore.clear(uid, read.map(c => c.id)).catch(console.error);
  };
  // Clears every read card in this lesson and the lesson's Done flag. Deleted cards stay deleted.
  const resetLesson = () => {
    setHistory([]);
    setFront(null);
    setLastDeleted(null);
    const toClear = cards.filter(c => progress[c.id] !== 'deleted').map(c => c.id);
    progressStore.clear(uid, [...toClear, lessonKey(lesson.id)]).catch(console.error);
  };
  const finishLesson = async () => {
    await progressStore.set(uid, lessonKey(lesson.id), 'done').catch(console.error);
    onBack();
  };

  const pct = cards.length ? Math.round(((read.length + deleted.length) / cards.length) * 100) : 0;

  return (
    <div className="lesson-page">
      <header className="lv-header">
        <button className="btn ghost lv-back" onClick={onBack}>← Lessons</button>
        <div className="lv-title">
          <span className="eyebrow lv-long">{lesson.book}</span>
          <h2>{lesson.label}</h2>
          <p className="muted lv-long">{lesson.subtitle}</p>
        </div>
        <div className="lv-actions">
          <button className="btn test-btn" onClick={onTest}>📝 Test<span className="lv-long"> this lesson</span></button>
          <button className="btn success" onClick={finishLesson}>✓<span className="lv-long"> Lesson</span> done</button>
        </div>
      </header>

      <div className="lv-bar">
        <div className="lv-progress">
          <div className="lv-progress-track"><div style={{ width: `${pct}%` }} /></div>
          <div className="lv-stats">
            <span className="chip">{remaining.length} left</span>
            <span className="chip read">{read.length} read</span>
            {deleted.length > 0 && <span className="chip gray">{deleted.length} deleted</span>}
          </div>
        </div>
        <div className="lv-tools">
          <button className="btn ghost small" onClick={() => setAdding(true)}>＋<span className="lv-long"> Add word</span></button>
          <button className="btn ghost small" onClick={reloadAll} disabled={read.length === 0}>↻<span className="lv-long"> Reload read</span></button>
          <ConfirmButton
            className="btn ghost small"
            label="⟲ Reset lesson"
            confirmLabel="Reset this lesson?"
            onConfirm={resetLesson}
          />
        </div>
      </div>

      {remaining.length === 0 ? (
        <div className="done">
          <div className="done-icon">🎉</div>
          <h3>All cards done</h3>
          <p className="muted">Reload the read cards to revise, or mark the lesson done.</p>
          <div className="done-actions">
            <button className="btn primary" onClick={reloadAll} disabled={read.length === 0}>↻ Reload read cards</button>
            <button className="btn success" onClick={finishLesson}>✓ Lesson done</button>
          </div>
        </div>
      ) : (
        <>
          <main className="deck">
            {[...stack].reverse().map((card, rev) => {
              const depth = stack.length - 1 - rev;
              return (
                <SwipeCard
                  key={card.id}
                  card={card}
                  isTop={depth === 0}
                  depth={depth}
                  exit={exiting?.id === card.id ? exiting.kind : null}
                  onSwipe={dir => decide(dir === 'left' ? 'undo' : 'right')}
                  onDelete={depth === 0 ? () => decide('delete') : undefined}
                />
              );
            })}
          </main>

          <footer className="lv-footer">
            <div className="controls">
              <button
                className="ctrl undo-btn"
                onClick={() => decide('undo')}
                disabled={history.length === 0}
                aria-label="Undo: bring back last read card (left arrow)"
              >
                <kbd>←</kbd> Undo
              </button>
              {lastDeleted && (
                <button className="ctrl undo-delete-btn" onClick={undoDelete} aria-label="Undo delete: bring back the card you just deleted">
                  ↶ Undo delete
                </button>
              )}
              <button
                className="ctrl listen-btn"
                onClick={() => active[0] && playFrench(active[0].fr, false)}
                aria-label="Listen (up arrow)"
              >
                <kbd>↑</kbd> Listen
              </button>
              <button
                className="ctrl slow-btn"
                onClick={() => active[0] && playFrench(active[0].fr, true)}
                aria-label="Slow (down arrow)"
              >
                <kbd>↓</kbd> Slow
              </button>
              <button className="ctrl read-btn" onClick={() => decide('right')} aria-label="Mark read (right arrow)">
                Read <kbd>→</kbd>
              </button>
            </div>
            <p className="hint">Enter also marks read · Delete (top-right of the card) removes it for good · Undo delete brings back the last one</p>
          </footer>
        </>
      )}

      {adding && (
        <AddWord
          lesson={lesson}
          uid={uid}
          onClose={() => setAdding(false)}
          onAdded={id => { setAdding(false); setFront(id); }}
        />
      )}
    </div>
  );
}
