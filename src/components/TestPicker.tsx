import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import type { Lesson } from '../data';

interface Props {
  lessons: Lesson[];
  picked: Set<string>; // kept by the app, so ticks survive a test
  setPicked: Dispatch<SetStateAction<Set<string>>>;
  onStart: (lessonIds: string[]) => void;
  onClose: () => void;
}

// Choose what to test: whole books, single lessons, or any mix. The test then uses only the cards you picked.
export function TestPicker({ lessons, picked, setPicked, onStart, onClose }: Props) {
  // Books shown expanded. All start collapsed so the list stays short.
  const [openBooks, setOpenBooks] = useState<Set<string>>(new Set());

  const toggleOpen = (name: string) =>
    setOpenBooks(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });

  // Books in the order they appear, each with its lessons.
  const books = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, Lesson[]>();
    for (const l of lessons) {
      if (!map.has(l.book)) { map.set(l.book, []); order.push(l.book); }
      map.get(l.book)!.push(l);
    }
    return order.map(name => ({ name, lessons: map.get(name)! }));
  }, [lessons]);

  const toggleLesson = (id: string) =>
    setPicked(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const toggleBook = (lessonIds: string[]) =>
    setPicked(prev => {
      const next = new Set(prev);
      const allOn = lessonIds.every(id => next.has(id));
      lessonIds.forEach(id => (allOn ? next.delete(id) : next.add(id)));
      return next;
    });

  const selectedLessons = lessons.filter(l => picked.has(l.id));
  const cardCount = selectedLessons.reduce((n, l) => n + l.cards.length, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal picker" role="dialog" aria-label="Choose what to test" onClick={e => e.stopPropagation()}>
        <div className="picker-head">
          <div>
            <span className="eyebrow">Test</span>
            <h2>Choose what to test</h2>
          </div>
          <button className="btn close-btn" onClick={onClose}>✕ Close</button>
        </div>

        <div className="picker-tools">
          <button className="btn ghost small" onClick={() => setPicked(new Set(lessons.map(l => l.id)))}>Select All</button>
          <button className="btn ghost small" onClick={() => setPicked(new Set())} disabled={picked.size === 0}>Clear</button>
        </div>

        <div className="picker-list">
          {books.map(b => {
            const ids = b.lessons.map(l => l.id);
            const onCount = ids.filter(id => picked.has(id)).length;
            const allOn = onCount === ids.length;
            const isOpen = openBooks.has(b.name);
            return (
              <section key={b.name} className="picker-book">
                {/* Tapping anywhere on the book row selects the whole book. The arrow only expands it. */}
                <div
                  className="picker-row picker-book-row"
                  role="checkbox"
                  aria-checked={allOn ? "true" : onCount > 0 ? "mixed" : "false"}
                  aria-label={`Select all of ${b.name}`}
                  tabIndex={0}
                  onClick={() => toggleBook(ids)}
                  onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleBook(ids); } }}
                >
                  <input
                    type="checkbox"
                    className="picker-check"
                    tabIndex={-1}
                    aria-hidden="true"
                    checked={allOn}
                    ref={el => { if (el) el.indeterminate = onCount > 0 && !allOn; }}
                    readOnly
                  />
                  <span className="picker-book-name">📘 {b.name}</span>
                  <span className="picker-count">{onCount}/{ids.length}</span>
                  <button
                    type="button"
                    className="picker-chevron-btn"
                    aria-label={isOpen ? `Hide lessons of ${b.name}` : `Show lessons of ${b.name}`}
                    aria-expanded={isOpen}
                    onClick={e => { e.stopPropagation(); toggleOpen(b.name); }}
                  >
                    <span className={`picker-chevron${isOpen ? " open" : ""}`} aria-hidden="true">▾</span>
                  </button>
                </div>
                {isOpen && (
                  <div className="picker-lessons">
                    {b.lessons.map(l => (
                      <div
                        key={l.id}
                        className="picker-row"
                        role="checkbox"
                        aria-checked={picked.has(l.id)}
                        tabIndex={0}
                        onClick={() => toggleLesson(l.id)}
                        onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleLesson(l.id); } }}
                      >
                        <input type="checkbox" className="picker-check" tabIndex={-1} aria-hidden="true" checked={picked.has(l.id)} readOnly />
                        <span className="picker-lesson-text">
                          <span className="picker-lesson-name">{l.label}</span>
                          <span className="picker-lesson-sub muted small">{l.subtitle} · {l.cards.length} cards</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="picker-footer">
          <span className="muted small">
            {selectedLessons.length === 0
              ? 'Pick a book or a lesson'
              : `${selectedLessons.length} ${selectedLessons.length === 1 ? 'lesson' : 'lessons'} · ${cardCount} cards`}
          </span>
          <button
            className="btn test-btn"
            disabled={selectedLessons.length === 0}
            onClick={() => onStart(selectedLessons.map(l => l.id))}
          >
            Start Test
          </button>
        </div>
      </div>
    </div>
  );
}
