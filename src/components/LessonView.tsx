import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { uniqueCards, type Lesson } from '../data';
import { lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { useCustomCards } from '../customCards';
import { playFrench } from '../speech';
import { speechText } from '../verbForms';
import { SwipeCard, type Exit } from './SwipeCard';
import { ConfirmButton } from './ConfirmButton';
import { AddWord } from './AddWord';
import { celebrate } from '../celebrate';
import { addLearnEntry, openCycles, useLearnLog } from '../learnLog';
import { SPACED_START } from '../spaced';
import { useHoldRepeat } from '../useHoldRepeat';

interface Props {
  lesson: Lesson;
  uid: string;
  onBack: () => void;
}

export function LessonView({ lesson, uid, onBack }: Props) {
  const progress = useProgress(uid);
  const learnLog = useLearnLog(uid);
  // Cards that already have an open learning cycle. Reading one of them again (for example in a Reload
  // revision) does not start a new cycle.
  const openIds = openCycles(learnLog, SPACED_START);
  // Cards whose read in this session started a new cycle. Only these are taken off the schedule by Undo.
  const openedHere = useRef<Set<string>>(new Set());
  // The lesson's cards plus any words the learner added to it.
  const custom = useCustomCards(uid, lesson.id);
  const cards = uniqueCards([...lesson.cards, ...custom.map(c => ({ ...c, lessonLabel: lesson.label }))]);
  const [adding, setAdding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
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
      // After a reload the session list is empty, so fall back to the last card saved as read in this lesson.
      const savedRead = cards.filter(c => progress[c.id] === 'read');
      const last = history.length ? history[history.length - 1] : savedRead[savedRead.length - 1]?.id;
      if (!last || exiting) return;
      setHistory(h => h.slice(0, -1));
      setFront(last);
      progressStore.clear(uid, [last]).catch(console.error);
      // Undo takes the card off the schedule only when this session's read started the card's learning cycle.
      // Undoing a revision read (a card that was already on the schedule, or a Reload) leaves the schedule alone.
      if (openedHere.current.has(last)) {
        openedHere.current.delete(last);
        addLearnEntry(uid, { kind: 'reset', cardId: last, lessonId: lesson.id });
      }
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
        // A card with an open cycle keeps it (for example after Reload Read); only a new learning starts one.
        if (!openIds.has(top.id)) {
          openedHere.current.add(top.id);
          addLearnEntry(uid, { kind: 'card', cardId: top.id, lessonId: lesson.id });
        }
      }
    }, 280);
  };

  // Dock buttons: a tap does one step; holding the button keeps stepping at a steady pace.
  const undoHold = useHoldRepeat(() => decide('undo'));
  const gotItHold = useHoldRepeat(() => decide('right'));

  // Each time a new card comes to the top, play its French word (like pressing Listen).
  const topId = active[0]?.id;
  // Verb cards: the tense shown on the top card. Each new card starts at its first tense.
  const [shownTense, setShownTense] = useState({ id: '', tense: 0 });
  const tenseOf = (id: string) => (shownTense.id === id ? shownTense.tense : 0);
  useEffect(() => {
    const top = active[0];
    if (top) playFrench(speechText(top, tenseOf(top.id)), false);
    // Runs only when the top card changes, not on every re-render.
  }, [topId]);

  // Keyboard: ← undo, → or Enter mark read, ↑ listen, ↓ slow. Keys typed in the Ask box are left alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showDeleted) { setShowDeleted(false); return; }
      if (e.repeat || adding || showDeleted) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.ask, input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        decide('undo');
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        decide('right');
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') {
        // ↑ or Space plays the top card like Listen; ↓ plays it slowly like Slow.
        e.preventDefault();
        const top = active[0];
        if (top) playFrench(speechText(top, tenseOf(top.id)), e.key === 'ArrowDown');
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
    // Reset ends the learning cycles in this lesson, so those cards leave the schedule.
    addLearnEntry(uid, { kind: 'reset', lessonId: lesson.id });
  };
  // Once every card is read or deleted, the lesson marks itself done and moves to the Completed tab.
  const lessonDone = progress[lessonKey(lesson.id)] === 'done';
  useEffect(() => {
    if (cards.length > 0 && remaining.length === 0 && !lessonDone) {
      progressStore.set(uid, lessonKey(lesson.id), 'done').catch(console.error);
      addLearnEntry(uid, { kind: 'lesson', lessonId: lesson.id });
      celebrate('lesson');
    }
  }, [remaining.length, lessonDone, cards.length, uid, lesson.id]);

  const pct = cards.length ? Math.round(((read.length + deleted.length) / cards.length) * 100) : 0;

  // Brings deleted cards back into the lesson (and so back into tests). A finished lesson reopens too.
  const restoreCards = (ids: string[]) => {
    if (!ids.length) return;
    const clearing = lessonDone ? [...ids, lessonKey(lesson.id)] : ids;
    progressStore.clear(uid, clearing).catch(console.error);
  };

  return (
    <div className="lesson-page">
      <header className="lv-header">
        <button className="btn ghost lv-back" onClick={onBack} aria-label="Back to lessons">←<span className="lv-long"> Lessons</span></button>
        <div className="lv-title">
          <span className="eyebrow lv-long">{lesson.book}</span>
          <h2>{lesson.label}</h2>
          <p className="muted lv-long">{lesson.subtitle}</p>
        </div>
        {/* Phone only: the less-used tools live in this menu. */}
        <div className="menu-wrap lv-m">
          <button className="btn ghost menu-btn" aria-label="Lesson options" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>⋯</button>
          {menuOpen && (
            <>
              <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="menu" role="menu" onClick={() => setMenuOpen(false)}>
                <button role="menuitem" onClick={() => setAdding(true)}>＋ Add Word</button>
                <button role="menuitem" onClick={reloadAll} disabled={read.length === 0}>↻ Reload Read Cards</button>
                {lastDeleted && <button role="menuitem" onClick={undoDelete}>↶ Undo Delete</button>}
                {/* Stop the menu closing on the first tap, so the confirm step can be shown. */}
                <span onClick={e => e.stopPropagation()}>
                  <ConfirmButton className="menu-item" label="⟲ Reset Lesson" confirmLabel="Reset This Lesson?" onConfirm={resetLesson} />
                </span>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="lv-bar">
        <div className="lv-progress">
          <div className="lv-progress-track"><div style={{ width: `${pct}%` }} /></div>
          <div className="lv-stats">
            <span className="chip">{remaining.length} left</span>
            <span className="chip read">{read.length} read</span>
            {deleted.length > 0 && (
              <button className="chip gray chip-btn" onClick={() => setShowDeleted(o => !o)} aria-expanded={showDeleted}>
                {deleted.length} deleted {showDeleted ? '▴' : '▾'}
              </button>
            )}
          </div>
        </div>
        <div className="lv-tools">
          <button className="btn ghost small" onClick={() => decide('undo')} disabled={history.length === 0 && read.length === 0} aria-label="Undo: bring back last read card (left arrow)">←<span className="lv-long"> Undo</span></button>
          {lastDeleted && (
            <button className="btn ghost small undo-delete-btn" onClick={undoDelete} aria-label="Undo delete: bring back the card you just deleted">↶<span className="lv-long"> Undo Delete</span></button>
          )}
          <button className="btn ghost small" onClick={() => setAdding(true)}>＋<span className="lv-long"> Add Word</span></button>
          <button className="btn ghost small" onClick={reloadAll} disabled={read.length === 0}>↻<span className="lv-long"> Reload Read</span></button>
          <ConfirmButton
            className="btn ghost small"
            label="⟲ Reset Lesson"
            confirmLabel="Reset This Lesson?"
            onConfirm={resetLesson}
          />
        </div>
      </div>

      {showDeleted && createPortal(
        <div className="modal-backdrop" onClick={() => setShowDeleted(false)}>
          <section className="modal deleted-modal" role="dialog" aria-modal="true" aria-label="Deleted cards in this lesson" onClick={e => e.stopPropagation()}>
            <div className="deleted-head">
              <h2>Deleted cards · {deleted.length}</h2>
              <button className="btn ghost small" onClick={() => setShowDeleted(false)} aria-label="Close deleted cards">✕</button>
            </div>
            {deleted.length === 0 ? (
              <p className="muted">No deleted cards in this lesson.</p>
            ) : (
              <>
                <ul className="deleted-list">
                  {deleted.map(c => (
                    <li key={c.id}>
                      <span><b>{c.fr}</b> <span className="muted">— {c.en}</span></span>
                      <button className="btn ghost small" onClick={() => restoreCards([c.id])}>↺ Restore</button>
                    </li>
                  ))}
                </ul>
                <button className="btn primary" onClick={() => restoreCards(deleted.map(c => c.id))}>↺ Restore all {deleted.length}</button>
              </>
            )}
          </section>
        </div>,
        document.body,
      )}

      {remaining.length === 0 ? (
        <div className="done">
          <div className="done-icon">🎉</div>
          <h3>Lesson complete</h3>
          <p className="muted">Find it in the Completed lessons tab to test yourself. You can also reload the read cards to revise.</p>
          <div className="done-actions">
            <button className="btn primary" onClick={reloadAll} disabled={read.length === 0}>↻ Reload Read Cards</button>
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
                  tense={tenseOf(card.id)}
                  onTense={tense => setShownTense({ id: card.id, tense })}
                  exit={exiting?.id === card.id ? exiting.kind : null}
                  onSwipe={dir => decide(dir === 'left' ? 'undo' : 'right')}
                  onDelete={depth === 0 ? () => decide('delete') : undefined}
                />
              );
            })}
          </main>

          {/* Phone only: the card actions, big and labelled, under the thumb. */}
          <nav className="lv-dock" aria-label="Card actions">
            <button className="lv-dock-btn" {...undoHold} disabled={history.length === 0 && read.length === 0}><span>↶</span>Undo</button>
            <button className="lv-dock-btn danger" onClick={() => decide('delete')}><span>🗑</span>Delete</button>
            <button className="lv-dock-btn primary" {...gotItHold}><span>✓</span>Got It</button>
          </nav>
        </>
      )}

      {adding && (
        <AddWord
          lesson={lesson}
          uid={uid}
          existing={cards.map(c => c.fr)}
          onClose={() => setAdding(false)}
          onAdded={id => { setAdding(false); setFront(id); }}
        />
      )}
    </div>
  );
}
