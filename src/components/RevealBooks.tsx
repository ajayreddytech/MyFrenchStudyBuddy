import { useEffect } from 'react';
import type { Lesson } from '../data';

interface Props {
  books: { book: string; shown: boolean }[]; // every hidden book, and whether the learner shows it on Home
  lessons: Lesson[]; // every lesson (hidden books included), for the lesson and card counts
  onRevealBook: (book: string, on: boolean) => void;
  onClose: () => void;
}

// Pop-up from the account menu: every hidden book, with a checkbox to show it on Home.
export function RevealBooks({ books, lessons, onRevealBook, onClose }: Props) {
  // Close with Esc, like the account menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="reveal-title" style={{ textAlign: 'left' }}>
        <h2 id="reveal-title">Reveal hidden books</h2>
        <p className="muted small">Tick a book to show it on Home. Untick it to hide it again. Progress is kept either way.</p>

        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          {books.map(({ book, shown }) => {
            const bl = lessons.filter(l => l.book === book);
            const cards = bl.reduce((n, l) => n + l.cards.length, 0);
            return (
              <label key={book} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.05)', cursor: 'pointer' }}>
                <input type="checkbox" checked={shown} onChange={e => onRevealBook(book, e.target.checked)} style={{ marginTop: 4 }} />
                <span style={{ display: 'grid', gap: 2 }}>
                  <span style={{ fontWeight: 700 }}>{book}</span>
                  <span className="muted small">
                    {bl.length === 0 ? 'Not loaded' : `${bl.length} lessons · ${cards} cards`} · {shown ? 'Shown on Home' : 'Hidden'}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        {books.length === 0 && <p className="muted">No hidden books.</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn primary small" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
