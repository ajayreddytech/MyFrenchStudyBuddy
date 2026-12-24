import { useEffect, useRef, useState } from 'react';
import type { AppUser } from '../auth';
import type { ReviseKind } from '../spaced';

interface Props {
  user: AppUser;
  onLogout: () => Promise<void>;
  onTest: () => void;
  onRevise: (kind: ReviseKind | { missedDay: number }) => void;
  missedDays: { day: number; label: string }[]; // earlier days with spaced repetition cards not yet done
  showHidden: boolean;
  onShowHidden: (on: boolean) => void;
}

// Day Revision is hidden from the menu (set to true to show it again). Its code is kept.
const SHOW_DAY_REVISION = false;

const ALL_REVISE: { kind: ReviseKind; icon: string; label: string }[] = [
  { kind: 'day', icon: '☀️', label: 'Day Revision' },
  { kind: 'space', icon: '🔁', label: 'Spaced Repetition' },
  { kind: 'week', icon: '📅', label: 'Week Revision' },
  { kind: 'month', icon: '🗓️', label: 'Month Revision' },
];
const REVISE = ALL_REVISE.filter(r => r.kind !== 'day' || SHOW_DAY_REVISION);

// The menu in the top-right corner: who is signed in, Test, Revise, and Sign Out.
export function ProfileMenu({ user, onLogout, onTest, onRevise, missedDays, showHidden, onShowHidden }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside the menu, or pressing Esc.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const initial = user.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <div className="profile" ref={wrapRef}>
      <button
        className="profile-trigger"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open the account menu"
      >
        {user.photo ? <img src={user.photo} alt="" /> : <span className="avatar">{initial}</span>}
        <span className="profile-trigger-name">{user.name}</span>
        <span className="profile-caret" aria-hidden="true">▾</span>
      </button>

      {open && (
        <div className="profile-menu" role="menu">
          <div className="profile-card">
            {user.photo ? <img src={user.photo} alt="" className="profile-photo" /> : <span className="avatar profile-photo">{initial}</span>}
            <div className="profile-text">
              <div className="profile-name">{user.name}</div>
              <div className="profile-email">{user.cloud ? user.email ?? 'Signed in with Google' : 'Saved on this device only'}</div>
            </div>
          </div>

          <div className="profile-sync">
            {user.cloud ? '● Progress is saved to your account' : '● Progress is saved in this browser'}
          </div>

          <div className="profile-group-label">Learn</div>
          <button className="profile-item" role="menuitem" onClick={() => { setOpen(false); onTest(); }}>
            📝 Test…
          </button>

          <div className="profile-group-label">Revise</div>
          {/* One button per earlier day with spaced repetition cards still to do. Each goes away when its cards are done. */}
          {missedDays.map(m => (
            <button key={`missed-${m.day}`} className="profile-item" role="menuitem" onClick={() => { setOpen(false); onRevise({ missedDay: m.day }); }}>
              🔁 Spaced Repetition · {m.label} <span style={{ color: 'var(--gold)', fontSize: 12, fontWeight: 700 }}>overdue</span>
            </button>
          ))}
          {REVISE.map(r => (
            <button key={r.kind} className="profile-item" role="menuitem" onClick={() => { setOpen(false); onRevise(r.kind); }}>
              {r.icon} {r.label}
            </button>
          ))}

          <div className="profile-group-label">Settings</div>
          <button
            className="profile-item"
            role="menuitemcheckbox"
            aria-checked={showHidden}
            onClick={() => onShowHidden(!showHidden)}
          >
            {showHidden ? '☑' : '☐'} Show A1 First Half on Home
          </button>

          {user.cloud && (
            <button className="profile-signout" role="menuitem" onClick={() => { setOpen(false); void onLogout(); }}>
              Sign Out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
