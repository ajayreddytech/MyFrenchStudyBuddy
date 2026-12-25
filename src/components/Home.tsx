import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { AppUser } from '../auth';
import type { Card, Lesson } from '../data';
import { activeCards, bookKey, lessonKey, progressStore } from '../progress';
import { useProgressState } from '../useProgress';
import { UploadBook } from './UploadBook';
import { RevealBooks } from './RevealBooks';
import { ProfileMenu } from './ProfileMenu';
import { RevisionPanel } from './RevisionPanel';
import { addLearnEntry, learnedIds, useLearnLogState } from '../learnLog';
import { periodRange, revisionFor } from '../revision';
import { spacedDue, type ReviseKind } from '../spaced';

// What the menu can open: a revision, today's spaced repetition, or the spaced repetition of one missed day.
export type Opened = ReviseKind | { missedDay: number };

const REVISION_TITLES: Record<ReviseKind, string> = {
  day: "Day Revision",
  space: "Spaced Repetition",
  week: "Week Revision",
  month: "Month Revision",
};

// The line under the title on a period revision: how many cards and lessons it covers.
const periodSummary = (cards: number, lessons: number) =>
  `${cards} ${cards === 1 ? 'card' : 'cards'} learned in this period · ${lessons} ${lessons === 1 ? 'lesson' : 'lessons'} completed`;
const periodEmpty = 'Nothing learned in this period yet. Learn some cards and they will appear here.';

interface Props {
  user: AppUser;
  lessons: Lesson[]; // the built-in book plus any uploaded PDF books, as shown on the shelf
  scheduleLessons: Lesson[]; // every book (hidden too) with every added word: used for the schedule and revision
  onOpenBook: (book: string) => void;
  onOpenLesson: (lessonId: string) => void;
  onPickTest: () => void;
  onLogout: () => Promise<void>;
  bookChoices: { book: string; shown: boolean }[]; // every book, and whether it is on the shelf
  onShowBook: (book: string, on: boolean) => void;
}

type Filter = 'active' | 'completed' | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All Books' },
];

// Percentage, safe when the total is zero.
const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);

// Hidden for now: the Cards tile and the Continue learning block. Set to true to show them again.
const SHOW_CARD_TILE = false;
const SHOW_CONTINUE = false;

// Hold a book this long (ms) to hide it. Moving further than HOLD_MOVE px means scrolling, not holding.
const HOLD_MS = 600;
const HOLD_MOVE = 10;

export function Home({ user, lessons, scheduleLessons, onOpenBook, onOpenLesson, onPickTest, onLogout, bookChoices, onShowBook }: Props) {
  const { map: progress, loaded: progressLoaded } = useProgressState(user.uid);
  const { entries: learnLog, loaded: logLoaded } = useLearnLogState(user.uid);
  const [filter, setFilter] = useState<Filter>('active');
  const [revealOpen, setRevealOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [revising, setRevising] = useState<Opened | null>(null);
  const [notice, setNotice] = useState('');
  const [justHidden, setJustHidden] = useState(''); // the book just hidden by holding it, for the Undo message

  // Hold a book to hide it. `held` stops the end of the hold from also opening a book.
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);
  const endHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };
  const startHold = (e: PointerEvent, book: string) => {
    endHold();
    held.current = false;
    if (e.button !== 0 || !e.isPrimary) return;
    const timer = window.setTimeout(() => {
      hold.current = null;
      held.current = true;
      onShowBook(book, false);
      setJustHidden(book);
    }, HOLD_MS);
    hold.current = { timer, x: e.clientX, y: e.clientY };
  };
  const moveHold = (e: PointerEvent) => {
    if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > HOLD_MOVE) endHold();
  };
  useEffect(() => endHold, []);
  // Every card whose review is due today or earlier and not yet done. Cards are grouped by the day they were due.
  const ready = progressLoaded && logLoaded;
  const pending = ready ? spacedDue(learnLog, scheduleLessons, progress) : [];
  const todayStart = periodRange('day').start;
  // Today's group: the main Spaced Repetition button.
  const dueToday = pending.filter(d => d.dueDay === todayStart);
  // Earlier days that still have cards not reviewed: one button each, oldest first, until they are done.
  const missedDays = [...new Set(pending.filter(d => d.dueDay < todayStart).map(d => d.dueDay))].sort((a, b) => a - b);
  const dayLabel = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  const books = [...new Set(lessons.map(l => l.book))];
  const doneBooks = books.filter(b => progress[bookKey(b)] === 'done').length;
  const lessonsDone = lessons.filter(l => progress[lessonKey(l.id)] === 'done').length;
  // Cards in the app (deleted ones are gone) and how many of them are learned (read).
  const totalCards = lessons.reduce((n, l) => n + activeCards(l.cards, progress).length, 0);
  const learned = learnedIds(learnLog, lessons, progress);
  const cardsDone = lessons.flatMap(l => l.cards).filter(c => learned.has(c.id)).length;
  const visible = (done: boolean) => filter === 'all' || (filter === 'completed') === done;

  // The first lesson with cards still to learn, so the learner can pick up where they stopped.
  const nextLesson = lessons.find(l => progress[lessonKey(l.id)] !== 'done' && l.cards.some(c => !progress[c.id]));
  const weekCards = revisionFor('week', learnLog, scheduleLessons, progress).cards.length;

  const resetEverything = async () => {
    // Deleted cards stay deleted, like Reset lesson and Reset book. Everything else (read cards, lesson/book marks) is cleared.
    const toClear = Object.keys(progress).filter(id => progress[id] !== 'deleted');
    // Reset everything ends every learning cycle (lessonId '' means all). Deleted cards stay deleted.
    await addLearnEntry(user.uid, { kind: 'reset', lessonId: '' });
    await progressStore.clear(user.uid, toClear).catch(console.error);
    setConfirmReset(false);
  };

  // Got It on a spaced repetition card records that card's one due review. The next review is then counted
  // from today, so a missed review is never skipped: it stays on the list until it is done.
  const markReviewed = (card: Card) => {
    const item = pending.find(d => d.card.id === card.id);
    if (!item) return;
    addLearnEntry(user.uid, { kind: 'review', lessonId: card.lessonId, cardId: card.id, stage: item.step }).catch(() =>
      setNotice(`Could not save the review of "${card.fr}". It will show again. Check your connection.`),
    );
  };

  const tiles = [
    { label: 'Books', done: doneBooks, total: books.length },
    { label: 'Lessons', done: lessonsDone, total: lessons.length },
    ...(SHOW_CARD_TILE ? [{ label: 'Cards', done: cardsDone, total: totalCards }] : []),
  ];

  return (
    <div className="page home">
      <header className="topbar">
        <div className="brand">
          <img className="brand-logo" src="/icon-512.png" alt="" />
          <div className="brand-text">
            <div className="eyebrow">French Flashcards</div>
            <h1>Your Books</h1>
          </div>
        </div>
        <ProfileMenu
          user={user}
          onLogout={onLogout}
          onTest={onPickTest}
          onRevise={kind => setRevising(kind)}
          missedDays={missedDays.map(day => ({ day, label: dayLabel(day) }))}
          onRevealHidden={() => setRevealOpen(true)}
        />
      </header>

      {!user.cloud && <div className="banner">Saving on this device only. Set up Firebase to save to your account.</div>}

      {/* Overview: how far along you are, and the one main action. */}
      <section className="home-overview">
        {tiles.map(t => (
          <div key={t.label} className="home-tile">
            <span className="home-tile-label">{t.label}</span>
            <span className="home-tile-value">
              {t.done}<span className="home-tile-total"> / {t.total}</span>
            </span>
            <span className="home-tile-sub">{t.label === 'Books' ? 'completed' : t.label === 'Lessons' ? 'completed' : 'learned'}</span>
            <div className="home-tile-bar"><div style={{ width: `${pct(t.done, t.total)}%` }} /></div>
          </div>
        ))}
      </section>

      {/* Encouragement: where to pick up, and what was learned this week. */}
      <section className="home-continue">
        {SHOW_CONTINUE && (nextLesson ? (
          <>
            <div className="home-continue-text">
              <span className="eyebrow">Continue learning</span>
              <h2>{nextLesson.label}</h2>
              <p className="muted small">{nextLesson.subtitle} · {activeCards(nextLesson.cards, progress).length} cards</p>
            </div>
            <button className="btn primary" onClick={() => onOpenLesson(nextLesson.id)}>Study Now →</button>
          </>
        ) : (
          <div className="home-continue-text">
            <span className="eyebrow">All caught up</span>
            <h2>Every lesson is complete</h2>
          </div>
        ))}
        <p className="home-encourage">
          {weekCards > 0
            ? `🌱 You learned ${weekCards} ${weekCards === 1 ? 'card' : 'cards'} this week. Keep going!`
            : '🌱 Learn a few cards today and your week starts moving.'}
        </p>
      </section>

      {/* Book shelf: filter on the left, add a book on the right. */}
      <div className="home-shelf-bar">
        <div className="segmented">
          {FILTERS.map(f => (
            <button key={f.id} className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>
              {f.label}
              <span className="count">
                {f.id === 'active' ? books.length - doneBooks : f.id === 'completed' ? doneBooks : books.length}
              </span>
            </button>
          ))}
        </div>
        <button className="btn ghost small" onClick={() => setUploading(true)}>＋ Upload PDF Book</button>
      </div>

      {notice && <div className="banner">{notice}</div>}
      {justHidden && (
        <div className="banner hidden-note" role="status">
          <span>"{justHidden}" is hidden. To show it again, open the menu and choose Reveal hidden books.</span>
          <button className="btn ghost small" onClick={() => { onShowBook(justHidden, true); setJustHidden(''); }}>Undo</button>
        </div>
      )}

      <div className="shelf">
        {books
          .filter(b => visible(progress[bookKey(b)] === 'done'))
          .map(book => {
            const bl = lessons.filter(l => l.book === book);
            const all = bl.flatMap(l => l.cards);
            const cards = activeCards(all, progress);
            const read = cards.filter(c => progress[c.id] === 'read').length;
            const deleted = all.length - cards.length;
            const lessonsDoneInBook = bl.filter(l => progress[lessonKey(l.id)] === 'done').length;
            const bookPct = pct(read, cards.length);
            const done = progress[bookKey(book)] === 'done';
            return (
              <article
                key={book}
                className={`book-cover${done ? ' is-done' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => { if (!held.current) onOpenBook(book); }}
                onPointerDown={e => startHold(e, book)}
                onPointerMove={moveHold}
                onPointerUp={endHold}
                onPointerLeave={endHold}
                onPointerCancel={endHold}
                onContextMenu={e => { if (hold.current) e.preventDefault(); }}
                onKeyDown={e => { if (e.key === 'Enter') onOpenBook(book); }}
              >
                <div className="cover-spine" />
                <div className="cover-body">
                  <div className="cover-top">
                    <span className="cover-kicker">Français</span>
                    {done && <span className="badge-done">✓ Done</span>}
                  </div>
                  <h2 className="cover-title">{book}</h2>
                  <p className="cover-sub">{bl.length} lessons · {cards.length} cards</p>
                  <div className="bar"><div style={{ width: `${bookPct}%` }} /></div>
                  <p className="cover-stats">
                    {lessonsDoneInBook} of {bl.length} lessons completed · {read} read
                    {deleted > 0 && ` · ${deleted} deleted`}
                  </p>
                  <div className="cover-actions">
                    <span className="btn primary cover-open">Open Book →</span>
                  </div>
                </div>
              </article>
            );
          })}
      </div>

      {books.every(b => !visible(progress[bookKey(b)] === 'done')) && (
        <div className="empty">
          {books.length === 0 ? 'Every book is hidden. Open the menu and choose Reveal hidden books.' : filter === 'completed' ? 'No completed books yet. Finish a book and it will appear here.' : 'Every book is done. 🎉'}
        </div>
      )}

      <footer className="home-foot">
        {confirmReset ? (
          <div className="confirm">
            <span>Erase all progress?</span>
            <button className="btn danger small" onClick={resetEverything}>Yes, Reset</button>
            <button className="btn ghost small" onClick={() => setConfirmReset(false)}>Cancel</button>
          </div>
        ) : (
          <button className="link-btn" onClick={() => setConfirmReset(true)}>Reset Everything</button>
        )}
        <span className="muted small">Tap a book to open it. Hold it to hide it.</span>
      </footer>

      {revising === 'space' && (
        <RevisionPanel
          title={REVISION_TITLES.space}
          label="Due today"
          summary={!ready
            ? 'Loading your history…'
            : `${dueToday.length} ${dueToday.length === 1 ? 'card' : 'cards'} due today${missedDays.length ? ` · ${missedDays.length} missed ${missedDays.length === 1 ? 'day' : 'days'}: see the buttons in the menu` : ''}`}
          emptyText={ready ? "No cards are due today. Cards you learn come back here the same day, then the next day, then on day 2, 4, 8, 16, 32 and so on." : "Loading your learning history. Try again in a moment."}
          cards={dueToday.map(d => d.card)}
          lessons={[]}
          onGotIt={markReviewed}
          onClose={() => setRevising(null)}
        />
      )}

      {revising && typeof revising === 'object' && (() => {
        // A missed day: the cards that were due on that day and are still not reviewed.
        const items = pending.filter(d => d.dueDay === revising.missedDay);
        return (
          <RevisionPanel
            title={REVISION_TITLES.space}
            label={`Overdue · due ${dayLabel(revising.missedDay)}`}
            summary={items.length
              ? `${items.length} ${items.length === 1 ? 'card was' : 'cards were'} due on this day and not yet reviewed`
              : 'Every card for this day is done.'}
            emptyText="Every card for this day is done."
            cards={items.map(d => d.card)}
            lessons={[]}
            onGotIt={markReviewed}
            onClose={() => setRevising(null)}
          />
        );
      })()}

      {revising && typeof revising === 'string' && revising !== 'space' && (() => {
        const r = revisionFor(revising, learnLog, scheduleLessons, progress);
        return (
          <RevisionPanel
            title={REVISION_TITLES[revising]}
            label={r.label}
            summary={periodSummary(r.cards.length, r.lessons.length)}
            emptyText={periodEmpty}
            cards={r.cards}
            lessons={r.lessons}
            onClose={() => setRevising(null)}
          />
        );
      })()}

      {revealOpen && (
        <RevealBooks
          books={bookChoices}
          lessons={scheduleLessons}
          onShowBook={(book, on) => { onShowBook(book, on); setJustHidden(''); }}
          onClose={() => setRevealOpen(false)}
        />
      )}

      {uploading && (
        <UploadBook
          uid={user.uid}
          onClose={() => setUploading(false)}
          onDone={title => { setUploading(false); setNotice(`"${title}" is ready. Its lessons are on the shelf.`); }}
        />
      )}
    </div>
  );
}
