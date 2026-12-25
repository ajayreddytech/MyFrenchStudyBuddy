import { useState } from 'react';
import type { Card, Lesson } from '../data';
import { playFrench } from '../speech';
import { speechText } from '../verbForms';

interface Props {
  title: string; // e.g. "Day Revision"
  label: string; // e.g. "Today"
  summary: string; // the line under the title on the first screen
  emptyText: string; // shown instead of Start when there are no cards
  cards: Card[];
  lessons: Lesson[];
  onGotIt?: (card: Card) => void; // called when a card is marked Got It
  onClose: () => void;
}

// A quick revision: see the French, say the meaning in your head, reveal it, then mark it Got It or Again.
// Again cards come back later in the same session, until every card is Got It.
export function RevisionPanel({ title, label, summary, emptyText, cards, lessons, onGotIt, onClose }: Props) {
  const [phase, setPhase] = useState<'intro' | 'card' | 'done'>('intro');
  const [queue, setQueue] = useState<Card[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [total, setTotal] = useState(0);

  const start = () => {
    setQueue(cards);
    setTotal(cards.length);
    setRevealed(false);
    setPhase(cards.length ? 'card' : 'done');
  };

  const current = queue[0];

  const gotIt = () => {
    if (current) onGotIt?.(current);
    const rest = queue.slice(1);
    setQueue(rest);
    setRevealed(false);
    if (rest.length === 0) setPhase('done');
  };

  const again = () => {
    setQueue(q => [...q.slice(1), q[0]]);
    setRevealed(false);
  };

  const done = total - queue.length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal revision" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="revision-head">
          <div>
            <span className="eyebrow">Revision · {label}</span>
            <h2>{title}</h2>
          </div>
          <button className="btn close-btn" onClick={onClose}>✕ Close</button>
        </div>

        {phase === 'intro' && (
          <div className="revision-body">
            <p className="muted">{summary}</p>
            {lessons.length > 0 && (
              <div className="revision-lessons">
                {lessons.map(l => <span key={l.id} className="chip">{l.label}</span>)}
              </div>
            )}
            {cards.length === 0 ? (
              <div className="empty">{emptyText}</div>
            ) : (
              <button className="btn primary big" onClick={start}>Start Revision</button>
            )}
          </div>
        )}

        {phase === 'card' && current && (
          <div className="revision-body">
            <div className="lv-progress-track"><div style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} /></div>
            <p className="muted small">{done} of {total} Got It · {queue.length} left</p>

            <div className="revision-card">
              <div className="revision-fr">{current.fr}</div>
              <button className="btn ghost small" onClick={() => playFrench(speechText(current), false)}>🔊 Listen</button>
              {revealed ? (
                <div className="revision-answer">
                  <div className="revision-en">{current.en}</div>
                  {current.forms?.map(t => (
                    <p key={t.name} className="revision-forms"><b>{t.name}</b>{t.rows.map(r => <span key={r.fr}>{r.fr}</span>)}</p>
                  ))}
                  {current.when && <p className="muted small">{current.when}</p>}
                </div>
              ) : (
                <button className="btn accent" onClick={() => setRevealed(true)}>Show Answer</button>
              )}
            </div>

            {revealed && (
              <div className="revision-actions">
                <button className="btn ghost" onClick={again}>Again</button>
                <button className="btn success" onClick={gotIt}>Got It</button>
              </div>
            )}
          </div>
        )}

        {phase === 'done' && (
          <div className="revision-body">
            <div className="done-icon">🧠</div>
            <h3>Revision complete</h3>
            <p className="muted">{total} {total === 1 ? 'card' : 'cards'} revised. Your memory thanks you.</p>
            <button className="btn primary" onClick={onClose}>Close</button>
          </div>
        )}
      </div>
    </div>
  );
}
