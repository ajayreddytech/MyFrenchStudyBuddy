import { useEffect, useState } from 'react';
import { progressStore } from '../progress';
import { playFrench } from '../speech';
import { speechText } from '../verbForms';
import { recordLearnEntry, removeLearnEntry } from '../learnLog';
import type { SpacedItem } from '../spaced';
import { useHoldRepeat } from '../useHoldRepeat';
import { SwipeCard, type Exit } from './SwipeCard';

interface Props {
  uid: string;
  title: string; // "Spaced Repetition"
  label: string; // "Due today", or "Overdue · due Mon 21 Dec"
  summary: string; // the line under the title
  emptyText: string; // shown when there is nothing due
  items: SpacedItem[]; // the cards due, taken once when the deck opens
  onClose: () => void;
}

// Spaced repetition runs as the same card deck as a lesson: swipe, arrows, Listen on each new top card,
// Undo, Delete and Got It all work the same way. Got It saves that card's review; Undo takes it back.
export function SpacedDeck({ uid, title, label, summary, emptyText, items, onClose }: Props) {
  // The cards still to do this session. Taken once, so a review saved while the deck is open does not reshuffle it.
  const [queue, setQueue] = useState<SpacedItem[]>(items);
  const [total] = useState(items.length);
  // Cards marked Got It this session, most recent last. Each keeps the id of its saved review.
  const [history, setHistory] = useState<{ item: SpacedItem; entryId: string }[]>([]);
  const [exiting, setExiting] = useState<{ id: string; kind: Exit } | null>(null);
  // The card deleted most recently in this session, so a mistaken delete can be undone.
  const [lastDeleted, setLastDeleted] = useState<SpacedItem | null>(null);
  const [notice, setNotice] = useState('');
  // Verb cards: the tense shown on the top card. Each new card starts at its first tense.
  const [shownTense, setShownTense] = useState({ id: '', tense: 0 });
  const [menuOpen, setMenuOpen] = useState(false);

  const top = queue[0];
  const stack = queue.slice(0, 3);
  const done = total - queue.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const tenseOf = (id: string) => (shownTense.id === id ? shownTense.tense : 0);

  // → / swipe right / Enter: Got It. Delete: remove the card for good. ← / swipe left: undo the last Got It.
  const decide = (kind: Exit | 'undo') => {
    if (exiting) return;
    if (kind === 'undo') {
      const last = history[history.length - 1];
      if (!last) return;
      setHistory(h => h.slice(0, -1));
      setQueue(q => [last.item, ...q]);
      removeLearnEntry(uid, last.entryId);
      return;
    }
    if (!top) return;
    const card = top.card;
    setExiting({ id: card.id, kind });
    setTimeout(() => {
      setExiting(null);
      setQueue(q => q.filter(x => x.card.id !== card.id));
      if (kind === 'delete') {
        setLastDeleted(top);
        progressStore.set(uid, card.id, 'deleted').catch(console.error);
      } else {
        setLastDeleted(null);
        recordLearnEntry(uid, { kind: 'review', lessonId: card.lessonId, cardId: card.id, stage: top.step })
          .then(entryId => setHistory(h => [...h, { item: top, entryId }]))
          .catch(() => {
            // The review did not save: the card comes back as due, and the learner is told.
            setQueue(q => [top, ...q]);
            setNotice(`Could not save the review of "${card.fr}". It will show again. Check your connection.`);
          });
      }
    }, 280);
  };

  // Dock buttons: a tap does one step; holding the button keeps stepping at a steady pace.
  const undoHold = useHoldRepeat(() => decide('undo'));
  const gotItHold = useHoldRepeat(() => decide('right'));

  // Each time a new card comes to the top, play its French word (like pressing Listen).
  const topId = top?.card.id;
  useEffect(() => {
    if (top) playFrench(speechText(top.card, tenseOf(top.card.id)), false);
    // Runs only when the top card changes, not on every re-render.
  }, [topId]);

  // Keyboard: ← undo, → or Enter got it, ↑ or Space listen, ↓ slow. Keys typed in the Ask box are left alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.ask, input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'Escape') {
        // Esc leaves the deck. Cards not yet done stay due and come back next time.
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        decide('undo');
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        decide('right');
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        if (top) playFrench(speechText(top.card, tenseOf(top.card.id)), e.key === 'ArrowDown');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Brings back the card deleted by mistake. Only works right after the delete, in this session.
  const undoDelete = () => {
    if (!lastDeleted || exiting) return;
    const item = lastDeleted;
    setLastDeleted(null);
    setQueue(q => [item, ...q]);
    progressStore.clear(uid, [item.card.id]).catch(console.error);
  };

  return (
    <div className="lesson-page">
      <header className="lv-header">
        <button className="btn ghost lv-back" onClick={onClose} aria-label="Back to Home">←<span className="lv-long"> Home</span></button>
        <div className="lv-title">
          <span className="eyebrow">Revision · {label}</span>
          <h2>{title}</h2>
          <p className="muted lv-long">{summary}</p>
        </div>
        {/* Phone only: the less-used tools live in this menu. */}
        <div className="menu-wrap lv-m">
          <button className="btn ghost menu-btn" aria-label="Deck options" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>⋯</button>
          {menuOpen && (
            <>
              <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="menu" role="menu" onClick={() => setMenuOpen(false)}>
                {lastDeleted && <button role="menuitem" onClick={undoDelete}>↶ Undo Delete</button>}
              </div>
            </>
          )}
        </div>
      </header>

      {total > 0 && (
        <div className="lv-bar">
          <div className="lv-progress">
            <div className="lv-progress-track"><div style={{ width: `${pct}%` }} /></div>
            <div className="lv-stats">
              <span className="chip">{queue.length} left</span>
              <span className="chip read">{done} done</span>
            </div>
          </div>
          <div className="lv-tools">
            <button className="btn ghost small" onClick={() => decide('undo')} disabled={history.length === 0} aria-label="Undo: bring back last card (left arrow)">←<span className="lv-long"> Undo</span></button>
            {lastDeleted && (
              <button className="btn ghost small undo-delete-btn" onClick={undoDelete} aria-label="Undo delete: bring back the card you just deleted">↶<span className="lv-long"> Undo Delete</span></button>
            )}
          </div>
        </div>
      )}

      {notice && <div className="banner">{notice}</div>}

      {total === 0 ? (
        <div className="done">
          <div className="done-icon">🧠</div>
          <h3>Nothing to review</h3>
          <p className="muted">{emptyText}</p>
          <div className="done-actions">
            <button className="btn primary" onClick={onClose}>Close</button>
          </div>
        </div>
      ) : queue.length === 0 ? (
        <div className="done">
          <div className="done-icon">🧠</div>
          <h3>Revision complete</h3>
          <p className="muted">{total} {total === 1 ? 'card' : 'cards'} revised. Your memory thanks you.</p>
          <div className="done-actions">
            <button className="btn primary" onClick={onClose}>Close</button>
          </div>
        </div>
      ) : (
        <>
          <main className="deck">
            {[...stack].reverse().map((item, rev) => {
              const depth = stack.length - 1 - rev;
              const card = item.card;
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
            <button className="lv-dock-btn" {...undoHold} disabled={history.length === 0}><span>↶</span>Undo</button>
            <button className="lv-dock-btn danger" onClick={() => decide('delete')}><span>🗑</span>Delete</button>
            <button className="lv-dock-btn primary" {...gotItHold}><span>✓</span>Got It</button>
          </nav>
        </>
      )}
    </div>
  );
}
