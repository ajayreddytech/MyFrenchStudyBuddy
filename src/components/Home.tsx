import { useState } from 'react';
import type { AppUser } from '../auth';
import type { Lesson } from '../data';
import { bookKey, lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { UploadBook } from './UploadBook';
import { ProfileMenu } from './ProfileMenu';
import { RevisionPanel } from './RevisionPanel';
import { useLearnLog } from '../learnLog';
import { revisionFor, type Period } from '../revision';

const REVISION_TITLES: Record<Period, string> = {
  day: "Day Revision",
  week: "Week Revision",
  month: "Month Revision",
};

interface Props {
  user: AppUser;
  lessons: Lesson[]; // the built-in book plus any uploaded PDF books
  onOpenBook: (book: string) => void;
  onOpenLesson: (lessonId: string) => void;
  onPickTest: () => void;
  onLogout: () => Promise<void>;
  showHidden: boolean; // Settings: show the books hidden from the shelf
  onShowHidden: (on: boolean) => void;
}

type Filter = 'active' | 'completed' | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All Books' },
];

// Percentage, safe when the total is zero.
const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);

export function Home({ user, lessons, onOpenBook, onOpenLesson, onPickTest, onLogout, showHidden, onShowHidden }: Props) {
  const progress = useProgress(user.uid);
  const learnLog = useLearnLog(user.uid);
  const [filter, setFilter] = useState<Filter>('active');
  const [confirmReset, setConfirmReset] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [revising, setRevising] = useState<Period | null>(null);
  const [notice, setNotice] = useState('');

  const books = [...new Set(lessons.map(l => l.book))];
  const doneBooks = books.filter(b => progress[bookKey(b)] === 'done').length;
  const lessonsDone = lessons.filter(l => progress[lessonKey(l.id)] === 'done').length;
  const totalCards = lessons.reduce((n, l) => n + l.cards.length, 0);
  const cardsDone = lessons
    .flatMap(l => l.cards)
    .filter(c => progress[c.id] === 'read' || progress[c.id] === 'deleted').length;
  const visible = (done: boolean) => filter === 'all' || (filter === 'completed') === done;

  // The first lesson with cards still to learn, so the learner can pick up where they stopped.
  const nextLesson = lessons.find(l => progress[lessonKey(l.id)] !== 'done' && l.cards.some(c => !progress[c.id]));
  const weekCards = revisionFor('week', learnLog, lessons, progress).cards.length;

  const resetEverything = async () => {
    // Deleted cards stay deleted, like Reset lesson and Reset book. Everything else (read cards, lesson/book marks) is cleared.
    const toClear = Object.keys(progress).filter(id => progress[id] !== 'deleted');
    await progressStore.clear(user.uid, toClear).catch(console.error);
    setConfirmReset(false);
  };

  const tiles = [
    { label: 'Books', done: doneBooks, total: books.length },
    { label: 'Lessons', done: lessonsDone, total: lessons.length },
    { label: 'Cards', done: cardsDone, total: totalCards },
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
          onRevise={period => setRevising(period)}
          showHidden={showHidden}
          onShowHidden={onShowHidden}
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
        {nextLesson ? (
          <>
            <div className="home-continue-text">
              <span className="eyebrow">Continue learning</span>
              <h2>{nextLesson.label}</h2>
              <p className="muted small">{nextLesson.subtitle} · {nextLesson.cards.length} cards</p>
            </div>
            <button className="btn primary" onClick={() => onOpenLesson(nextLesson.id)}>Study Now →</button>
          </>
        ) : (
          <div className="home-continue-text">
            <span className="eyebrow">All caught up</span>
            <h2>Every lesson is complete</h2>
          </div>
        )}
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

      <div className="shelf">
        {books
          .filter(b => visible(progress[bookKey(b)] === 'done'))
          .map(book => {
            const bl = lessons.filter(l => l.book === book);
            const cards = bl.flatMap(l => l.cards);
            const read = cards.filter(c => progress[c.id] === 'read').length;
            const deleted = cards.filter(c => progress[c.id] === 'deleted').length;
            const lessonsDoneInBook = bl.filter(l => progress[lessonKey(l.id)] === 'done').length;
            const bookPct = pct(read + deleted, cards.length);
            const done = progress[bookKey(book)] === 'done';
            return (
              <article
                key={book}
                className={`book-cover${done ? ' is-done' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => onOpenBook(book)}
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
          {filter === 'completed' ? 'No completed books yet. Finish a book and it will appear here.' : 'Every book is done. 🎉'}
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
        <span className="muted small">Tap a book to open it</span>
      </footer>

      {revising && (() => {
        const r = revisionFor(revising, learnLog, lessons, progress);
        return (
          <RevisionPanel
            title={REVISION_TITLES[revising]}
            label={r.label}
            cards={r.cards}
            lessons={r.lessons}
            onClose={() => setRevising(null)}
          />
        );
      })()}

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
