import { useRef, useState, type CSSProperties } from 'react';
import type { Card } from '../data';
import { playFrench } from '../speech';
import { cardTitle, speechText } from '../verbForms';
import { AskBox } from './AskBox';

export type Exit = 'left' | 'right' | 'delete';

interface Props {
  card: Card;
  isTop: boolean;
  depth: number; // 0 = top card
  exit: Exit | null;
  onSwipe: (dir: 'left' | 'right') => void;
  tense: number; // verb cards: the tense shown
  onTense: (tense: number) => void;
  onDelete?: () => void; // Only the top card gets a delete button.
}

export function SwipeCard({ card, isTop, depth, exit, onSwipe, tense, onTense, onDelete }: Props) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  // Where the touch began, and whether it began on a button or the Ask box (those keep their own taps).
  const downInfo = useRef<{ touch: boolean; control: boolean }>({ touch: false, control: false });

  const SWIPE_PX = 50; // a short, easy flick is enough to swipe
  const TAP_PX = 10; // less movement than this counts as a tap

  const onPointerDown = (e: React.PointerEvent) => {
    if (!isTop) return;
    const target = e.target as HTMLElement | null;
    const control = !!target?.closest?.('button, input, textarea, a, .ask');
    // Buttons and the Ask box keep their own clicks and text selection, so they never start a swipe.
    if (control) return;
    downInfo.current = { touch: e.pointerType === 'touch', control };
    start.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (start.current !== null) setDx(e.clientX - start.current);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (start.current === null) return;
    const moved = e.clientX - start.current;
    start.current = null;
    setDx(0);
    if (Math.abs(moved) >= SWIPE_PX) {
      onSwipe(moved < 0 ? 'left' : 'right');
      return;
    }
    // On a phone, a tap on the left half acts like a left swipe (bring back) and on the right half like a right swipe (read).
    const { touch, control } = downInfo.current;
    if (touch && !control && Math.abs(moved) < TAP_PX && e.type === 'pointerup') {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      onSwipe(e.clientX < rect.left + rect.width / 2 ? 'left' : 'right');
    }
  };

  let transform: string;
  if (exit === 'left') transform = 'translate(-130vw, 40px) rotate(-22deg)';
  else if (exit === 'right') transform = 'translate(130vw, 40px) rotate(22deg)';
  else if (exit === 'delete') transform = 'translate(0, 120vh) scale(.85)';
  else if (isTop) transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
  else transform = `translateY(${depth * 14}px) scale(${1 - depth * 0.04})`;

  // Cards behind the top one stay fully opaque (only dimmed), so the next card never shows through the top one.
  const style: CSSProperties = {
    transform,
    zIndex: 10 - depth,
    transition: start.current !== null || (isTop && dx !== 0 && !exit) ? 'none' : 'transform .28s cubic-bezier(.2,.8,.2,1), opacity .28s',
    opacity: exit ? 0 : 1,
    filter: depth ? `brightness(${1 - depth * 0.22})` : undefined,
    pointerEvents: isTop && !exit ? 'auto' : 'none',
  };
  const tint = isTop && dx !== 0 ? Math.min(Math.abs(dx) / 160, 0.45) : 0;

  return (
    <div className="swipe-card" style={style} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { start.current = null; setDx(0); }}>
      <div className="flash" style={{ boxShadow: tint ? `inset 0 0 0 999px rgba(34,197,94,${tint})` : undefined }}>
        <div className="card-head">
          <div className="card-words">
            <div className="flash-top">
              <div className="fr">{cardTitle(card)}</div>
              <div className="en">{card.en}</div>
            </div>

            <div className="sound-row">
              <button className="sound" aria-label="Play" onPointerDown={e => e.stopPropagation()} onClick={() => playFrench(speechText(card, tense), false)}>
                🔊 <span>Listen</span>
              </button>
              <button className="sound slow" aria-label="Play slowly" onPointerDown={e => e.stopPropagation()} onClick={() => playFrench(speechText(card, tense), true)}>
                🐢 <span>Slow</span>
              </button>
            </div>
          </div>

          {card.emoji && (
            <div className="card-art" aria-hidden="true">
              {/^(https?:|\/)/.test(card.emoji) ? <img src={card.emoji} alt="" /> : card.emoji}
            </div>
          )}
        </div>

        {card.forms && (
          <div className="verb-forms">
            <div className="verb-tenses">
              {card.forms.length > 1 && card.forms.map((t, i) => (
                <button key={t.name} className={i === tense ? 'on' : ''} aria-pressed={i === tense} onClick={() => { onTense(i); playFrench(speechText(card, i), false); }}>
                  {t.name}
                </button>
              ))}
            </div>
            <p className="verb-use">{card.forms[tense].use}</p>
            <ul>
              {card.forms[tense].rows.map(r => (
                <li key={r.fr}><b>{r.fr}</b><span>{r.easy}</span></li>
              ))}
            </ul>
          </div>
        )}

        <dl className="details">
          {!card.forms && <dt>Easy pronunciation</dt>}
          {!card.forms && <dd className="easy">{card.easy || '—'}</dd>}
          <dt>When to use</dt>
          <dd>{card.when || '—'}</dd>
        </dl>

        <AskBox card={card} />

        {card.memo && <p className="memo-foot">💡 {card.memo}</p>}
      </div>
      {isTop && onDelete && (
        <button
          className="card-delete"
          aria-label="Delete card"
          title="Delete card for good"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onDelete(); }}
        >
          🗑
        </button>
      )}
    </div>
  );
}
