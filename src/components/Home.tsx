import { useState } from 'react';
import type { AppUser } from '../auth';
import type { Lesson } from '../data';
import { bookKey, lessonKey, progressStore } from '../progress';
import { useProgress } from '../useProgress';
import { UploadBook } from './UploadBook';
import { RevisionPanel } from './RevisionPanel';
import { useLearnLog } from '../learnLog';
import { revisionFor, type Period } from '../revision';

const REVISION_TITLES: Record<Period, string> = {
  day: "Today's Revision",
  week: "This Week's Revision",
  month: "This Month's Revision",
};

interface Props {
  user: AppUser;
  lessons: Lesson[]; // the built-in book plus any uploaded PDF books
  onOpenBook: (book: string) => void;
  onTest: (lessonId: string | null) => void;
  onLogout: () => Promise<void>;
}

type Filter = 'active' | 'completed' | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'all', label: 'All Books' },
];

export function Home({ user, lessons, onOpenBook, onTest, onLogout }: Props) {
  const progress = useProgress(user.uid);
  const [filter, setFilter] = useState<Filter>('active');
  const [confirmReset, setConfirmReset] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [revising, setRevising] = useState<Period | null>(null);
  const learnLog = useLearnLog(user.uid);
  const [notice, setNotice] = useState('');
  const books = [...new Set(lessons.map(l => l.book))];
  const totalCards = lessons.reduce((n, l) => n + l.cards.length, 0);
  const doneBooks = books.filter(b => progress[bookKey(b)] === 'done').length;
  const lessonsDone = lessons.filter(l => progress[lessonKey(l.id)] === 'done').length;
  const cardsDone = lessons.flatMap(l => l.cards).filter(c => progress[c.id] === 'read' || progress[c.id] === 'deleted').length;
  const visible = (done: boolean) => filter === 'all' || (filter === 'completed') === done;

  const resetEverything = async () => {
    await progressStore.clear(user.uid, Object.keys(progress).filter(id => progress[id] !== 'deleted')).catch(console.error);
    setConfirmReset(false);
  };

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <div className="eyebrow">French flashcards</div>
          <h1>Your books</h1>
        </div>
        <div className="user">
          {user.photo ? <img src={user.photo} alt="" /> : <span className="avatar">{user.name[0]}</span>}
          <span className="user-name">{user.name}</span>
          {user.cloud && <button className="btn ghost small" onClick={() => onLogout()}>Sign Out</button>}
        </div>
      </header>

      {!user.cloud && <div className="banner">Saving on this device only. Set up Firebase to save to your account.</div>}

      <div className="hero-row">
        <div className="stat"><span>{books.length}</span>books</div>
        <div className="stat"><span>{doneBooks}/{books.length}</span>books completed</div>
        <div className="stat"><span>{lessons.length}</span>lessons</div>
        <div className="stat"><span>{lessonsDone}/{lessons.length}</span>lessons completed</div>
        <div className="stat"><span>{totalCards}</span>cards</div>
        <div className="stat"><span>{cardsDone}/{totalCards}</span>cards completed</div>
        <button className="btn accent" onClick={() => onTest(null)}>📝 Test All</button>
      </div>

      <div className="toolbar">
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
        {confirmReset ? (
          <div className="confirm">
            <span>Erase all progress?</span>
            <button className="btn danger small" onClick={resetEverything}>Yes, Reset</button>
            <button className="btn ghost small" onClick={() => setConfirmReset(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn ghost small" onClick={() => setConfirmReset(true)}>⟲ Reset Everything</button>
        )}
        <button className="btn accent small" onClick={() => setRevising('day')}>🧠 Today's Revision</button>
        <button className="btn accent small" onClick={() => setRevising('week')}>🧠 This Week's Revision</button>
        <button className="btn accent small" onClick={() => setRevising('month')}>🧠 This Month's Revision</button>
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
            const lessonsDone = bl.filter(l => progress[lessonKey(l.id)] === 'done').length;
            const pct = cards.length ? Math.round(((read + deleted) / cards.length) * 100) : 0;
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
                  <p className="cover-sub">
                    {bl.length} lessons · {cards.length} cards
                  </p>
                  <div className="bar"><div style={{ width: `${pct}%` }} /></div>
                  <div className="chips">
                    <span className="chip">{lessonsDone}/{bl.length} lessons done</span>
                    <span className="chip read">{read} read</span>
                    {deleted > 0 && <span className="chip gray">{deleted} deleted</span>}
                  </div>
                  <div className="cover-actions">
                    <span className="btn primary cover-open">Open Book →</span>
                  </div>
                </div>
              </article>
            );
          })}
      </div>

      <footer className="site-foot">
        <span>French Study Buddy · {totalCards} cards · {lessons.length} lessons</span>
        <span className="muted">Tap a book to open it · Tap a lesson to study it</span>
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
          onDone={title => { setUploading(false); setNotice(`"${title}" is ready. Its lessons are in the list below.`); }}
        />
      )}

      {books.every(b => !visible(progress[bookKey(b)] === 'done')) && (
        <div className="empty">
          {filter === 'completed' ? 'No completed books yet. Mark a book done and it will appear here.' : 'Every book is done. 🎉'}
        </div>
      )}
    </div>
  );
}
