import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Card } from '../data';
import { playFrench } from '../speech';
import { SpeakerIcon, MicIcon, StopIcon } from './Icons';
import { SpeechRecognitionAPI } from './AskBox';

type Skill = 'listen' | 'speak' | 'read' | 'write';
const SKILLS: { id: Skill; icon: string; title: string; hint: string }[] = [
  { id: 'listen', icon: '🎧', title: 'Listen', hint: 'Hear the French, pick the phrase' },
  { id: 'speak', icon: '🗣️', title: 'Speak', hint: 'See the English, say the French' },
  { id: 'read', icon: '👀', title: 'Read', hint: 'Read the French, pick the meaning' },
  { id: 'write', icon: '✍️', title: 'Write', hint: 'Type the spelling and the pronunciation' },
];
const PER_SKILL = 10;

interface Question {
  skill: Skill;
  card: Card;
  // For Write: 'spelling' (English → French) or 'pronunciation' (French → easy sound).
  writeKind?: 'spelling' | 'pronunciation';
  options?: string[];
}
interface Outcome { question: Question; correct: boolean; given: string }

// Accent-, case- and punctuation-insensitive comparison for typed French.
const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// Pronunciation: letters only, so "lah FRAHNS" and "lah-frahns" match.
const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Builds the questions for the chosen skills, using the cards in scope.
function buildQuestions(cards: Card[], skills: Skill[]): Question[] {
  const out: Question[] = [];
  for (const skill of skills) {
    const picked = shuffle(cards).slice(0, PER_SKILL);
    picked.forEach((card, i) => {
      if (skill === 'listen') {
        const wrong = shuffle(cards.filter(c => c.fr !== card.fr && c.fr !== '')).slice(0, 3).map(c => c.fr);
        out.push({ skill, card, options: shuffle([card.fr, ...wrong]) });
      } else if (skill === 'read') {
        const wrong = shuffle(cards.filter(c => c.en !== card.en)).slice(0, 3).map(c => c.en);
        out.push({ skill, card, options: shuffle([card.en, ...wrong]) });
      } else if (skill === 'speak') {
        out.push({ skill, card });
      } else {
        out.push({ skill, card, writeKind: i % 2 === 0 ? 'spelling' : 'pronunciation' });
      }
    });
  }
  return out;
}

interface Props {
  title: string;
  cards: Card[];
  onClose: () => void;
}

export function TestPanel({ title, cards, onClose }: Props) {
  const [phase, setPhase] = useState<'setup' | 'run' | 'result'>('setup');
  const [chosen, setChosen] = useState<Skill[]>(['listen', 'speak', 'read', 'write']);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [spoken, setSpoken] = useState('');
  const [listening, setListening] = useState(false);
  const recRef = useRef<{ stop(): void } | null>(null);

  const q = questions[index];
  const total = questions.length;
  const score = outcomes.filter(o => o.correct).length;

  const start = () => {
    const qs = buildQuestions(cards, chosen.length ? chosen : SKILLS.map(s => s.id));
    setQuestions(qs);
    setOutcomes([]);
    setIndex(0);
    setPhase(qs.length ? 'run' : 'setup');
  };

  // Reset the answer box for each new question, and play the audio where the question needs it.
  useEffect(() => {
    if (phase !== 'run' || !q) return;
    setTyped('');
    setPicked(null);
    setSpoken('');
    if (q.skill === 'listen') playFrench(q.card.fr, false);
  }, [index, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop the mic when leaving a question or the screen.
  useEffect(() => () => recRef.current?.stop(), []);
  useEffect(() => { recRef.current?.stop(); setListening(false); }, [index]);

  const answered = (o: Outcome) => {
    setOutcomes(prev => [...prev, o]);
  };
  const next = () => {
    if (index + 1 >= total) setPhase('result');
    else setIndex(index + 1);
  };

  // Current question is answered once outcomes has an entry for it.
  const done = outcomes.length > index;
  const last = outcomes[index];

  // A correct answer moves on by itself after a moment. A wrong answer waits, so the right answer can be read.
  useEffect(() => {
    if (phase !== 'run' || !done || !last?.correct) return;
    const t = setTimeout(next, 700);
    return () => clearTimeout(t);
  }, [phase, done, last?.correct, index]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickOption = (opt: string) => {
    if (!q || done) return;
    const correct = q.skill === 'listen' ? opt === q.card.fr : opt === q.card.en;
    setPicked(opt);
    answered({ question: q, correct, given: opt });
  };

  const submitTyped = (e?: FormEvent) => {
    e?.preventDefault();
    if (!q || done || !typed.trim()) return;
    const correct = q.writeKind === 'pronunciation'
      ? letters(typed) === letters(q.card.easy)
      : norm(typed) === norm(q.card.fr);
    answered({ question: q, correct, given: typed.trim() });
  };

  const selfGrade = (correct: boolean) => {
    if (!q || done) return;
    answered({ question: q, correct, given: spoken || (correct ? 'said it' : 'not quite') });
  };

  // Speak: listen for the French and compare it with the card.
  const toggleMic = () => {
    if (!SpeechRecognitionAPI || !q) return;
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SpeechRecognitionAPI();
    rec.lang = 'fr-FR';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = e => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      setSpoken(text.trim());
      const correct = norm(text) === norm(q.card.fr) || norm(text).endsWith(norm(q.card.fr.replace(/^(le|la|les|l|un|une|des|du|de)\s*/i, '')));
      answered({ question: q, correct, given: text.trim() });
    };
    rec.onend = () => { setListening(false); recRef.current = null; };
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  // Keyboard: 1–4 choose an option, Enter goes on.
  useEffect(() => {
    if (phase !== 'run') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea')) return;
      if (/^[1-4]$/.test(e.key) && q?.options) {
        const opt = q.options[Number(e.key) - 1];
        if (opt) pickOption(opt);
      }
      if (e.key === 'Enter' && done) next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ----- Setup -----
  if (phase === 'setup') {
    return (
      <div className="test-screen">
        <header className="test-head">
          <div>
            <span className="eyebrow">Test</span>
            <h2>{title}</h2>
            <p className="muted">{cards.length} cards · up to {PER_SKILL} questions per skill</p>
          </div>
          <button className="btn close-btn" onClick={onClose}>✕ Close</button>
        </header>
        <div className="test-body">
          <div className="skill-grid">
            {SKILLS.map(s => {
              const on = chosen.includes(s.id);
              return (
                <button
                  key={s.id}
                  className={`skill-card${on ? ' on' : ''}`}
                  onClick={() => setChosen(c => (on ? c.filter(x => x !== s.id) : [...c, s.id]))}
                  aria-pressed={on}
                >
                  <span className="skill-check" aria-hidden="true">{on ? '✓' : ''}</span>
                  <span className="skill-icon">{s.icon}</span>
                  <span className="skill-title">{s.title}</span>
                  <span className="skill-hint">{s.hint}</span>
                </button>
              );
            })}
          </div>
          <div className="test-actions">
            <button className="btn test-btn big" onClick={start} disabled={!chosen.length || !cards.length}>
              Start test
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ----- Result -----
  if (phase === 'result') {
    const misses = outcomes.filter(o => !o.correct);
    const pct = total ? Math.round((score / total) * 100) : 0;
    return (
      <div className="test-screen">
        <header className="test-head">
          <div>
            <span className="eyebrow">Result</span>
            <h2>{title}</h2>
          </div>
          <button className="btn close-btn" onClick={onClose}>✕ Close</button>
        </header>
        <div className="test-body">
          <div className="score-card">
            <div className="score-big">{pct}%</div>
            <p className="muted">{score} of {total} correct</p>
          </div>
          <div className="skill-scores">
            {SKILLS.filter(s => chosen.includes(s.id)).map(s => {
              const mine = outcomes.filter(o => o.question.skill === s.id);
              const ok = mine.filter(o => o.correct).length;
              return (
                <div key={s.id} className="skill-score">
                  <span>{s.icon} {s.title}</span>
                  <strong>{ok}/{mine.length}</strong>
                </div>
              );
            })}
          </div>
          {misses.length > 0 && (
            <>
              <h3 className="misses-title">Review</h3>
              <ul className="misses">
                {misses.map((o, i) => (
                  <li key={i}>
                    <span className="miss-skill">{SKILLS.find(s => s.id === o.question.skill)?.title}</span>
                    <span className="miss-fr">{o.question.card.fr}</span>
                    <span className="miss-en">{o.question.card.en}</span>
                    <span className="miss-given">Your answer: {o.given || '—'}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="test-actions">
            <button className="btn ghost" onClick={() => setPhase('setup')}>Change skills</button>
            <button className="btn test-btn" onClick={start}>Try again</button>
          </div>
        </div>
      </div>
    );
  }

  // ----- Run -----
  const progressPct = total ? Math.round((index / total) * 100) : 0;
  const skillMeta = SKILLS.find(s => s.id === q.skill)!;
  const writeLabel = q.writeKind === 'pronunciation' ? 'Write the pronunciation' : 'Write the French spelling';

  return (
    <div className="test-screen">
      <header className="test-head">
        <div className="test-progress">
          <span className="eyebrow">{skillMeta.icon} {skillMeta.title}{q.skill === 'write' ? ` · ${writeLabel.toLowerCase()}` : ''}</span>
          <div className="test-track"><div style={{ width: `${progressPct}%` }} /></div>
          <span className="muted">Question {index + 1} of {total}</span>
        </div>
        <button className="btn close-btn" onClick={onClose}>✕ Stop test</button>
      </header>

      <div className="test-body">
        <div className="question">
          {q.skill === 'listen' && (
            <>
              <p className="q-label">Which French phrase did you hear?</p>
              <button className="play-big" onClick={() => playFrench(q.card.fr, false)} aria-label="Play again">
                <SpeakerIcon size={26} /> <span>Play again</span>
              </button>
            </>
          )}
          {q.skill === 'read' && (
            <>
              <p className="q-label">What does this mean?</p>
              <div className="q-fr">{q.card.fr}</div>
            </>
          )}
          {q.skill === 'speak' && (
            <>
              <p className="q-label">Say this in French</p>
              <div className="q-en">{q.card.en}</div>
              <button className="play-big small" onClick={() => playFrench(q.card.fr, false)}>
                <SpeakerIcon size={18} /> <span>Hear it</span>
              </button>
            </>
          )}
          {q.skill === 'write' && (
            <>
              <p className="q-label">{writeLabel}</p>
              <div className={q.writeKind === 'pronunciation' ? 'q-fr' : 'q-en'}>
                {q.writeKind === 'pronunciation' ? q.card.fr : q.card.en}
              </div>
            </>
          )}
        </div>

        {/* Choice questions */}
        {q.options && (
          <div className="options">
            {q.options.map((opt, i) => {
              const isAnswer = q.skill === 'listen' ? opt === q.card.fr : opt === q.card.en;
              const cls = !done ? '' : isAnswer ? ' right' : opt === picked ? ' wrong' : ' dim';
              return (
                <button key={opt} className={`option${cls}`} onClick={() => pickOption(opt)} disabled={done}>
                  <span className="opt-num">{i + 1}</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Typed answers */}
        {q.skill === 'write' && !done && (
          <form className="typed" onSubmit={submitTyped}>
            <input
              autoFocus
              value={typed}
              onChange={e => setTyped(e.target.value)}
              placeholder={q.writeKind === 'pronunciation' ? 'e.g. lah FRAHNS' : 'Type the French'}
              aria-label={writeLabel}
            />
            <button className="btn test-btn" type="submit" disabled={!typed.trim()}>Check</button>
          </form>
        )}

        {/* Speaking */}
        {q.skill === 'speak' && !done && (
          <div className="speak">
            {SpeechRecognitionAPI ? (
              <button className={`mic-big${listening ? ' on' : ''}`} onClick={toggleMic} aria-label={listening ? 'Stop' : 'Start speaking'}>
                {listening ? <StopIcon size={22} /> : <MicIcon size={26} />}
                <span>{listening ? 'Listening… tap to stop' : 'Tap and say it'}</span>
              </button>
            ) : (
              <p className="muted">Speech recognition is not available in this browser. Say it out loud, then grade yourself.</p>
            )}
            <div className="self-grade">
              <button className="btn ghost" onClick={() => selfGrade(false)}>✗ Not quite</button>
              <button className="btn success" onClick={() => selfGrade(true)}>✓ I said it</button>
            </div>
          </div>
        )}

        {/* Feedback */}
        {done && last && (
          <div className={`feedback ${last.correct ? 'ok' : 'bad'}`}>
            <strong>{last.correct ? '✓ Correct' : '✗ Not quite'}</strong>
            {!last.correct && (
              <span>
                Answer: <b>{q.skill === 'listen' ? q.card.fr : q.skill === 'read' ? q.card.en : q.skill === 'speak' ? q.card.fr : q.writeKind === 'pronunciation' ? q.card.easy : q.card.fr}</b>
              </span>
            )}
            {spoken && q.skill === 'speak' && <span className="muted">You said: {spoken}</span>}
          </div>
        )}
      </div>

      <footer className="test-foot">
        {done ? (
          <button className="btn primary big" onClick={next}>{index + 1 >= total ? 'See result' : 'Next →'}</button>
        ) : (
          <span className="muted">{q.options ? 'Tap an answer or press 1–4' : q.skill === 'speak' ? 'Say it, or grade yourself' : 'Type your answer and press Check'}</span>
        )}
      </footer>
    </div>
  );
}
