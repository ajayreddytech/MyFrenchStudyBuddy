import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Card } from '../data';
import { playFrench } from '../speech';
import { testCard } from '../verbForms';
import { SpeakerIcon, MicIcon, StopIcon } from './Icons';
import { SpeechRecognitionAPI } from './AskBox';

export type Skill = 'listen' | 'read';
const SKILLS: { id: Skill; icon: string; title: string; hint: string }[] = [
  { id: 'listen', icon: '🎧', title: 'Listen & Write', hint: 'Hear the French, then pick it or type it' },
  { id: 'read', icon: '🗣️', title: 'Read & Speak', hint: 'Read the French aloud, and it is checked' },
];
const PER_SKILL = 10;

interface Question {
  skill: Skill;
  card: Card;
  // Listen & Write: true when the learner types what they heard, instead of picking it.
  typed?: boolean;
  options?: string[];
}
interface Outcome { question: Question; correct: boolean; given: string }

// Accents count: é, è, à, ç, ô and so on must match exactly. Case, extra spaces, curly apostrophes and
// punctuation do not count.
const norm = (s: string) =>
  s.normalize('NFC').replace(/[’‘]/g, "'").toLowerCase().replace(/[.!?,;:«»"]/g, '').replace(/\s+/g, ' ').trim();

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Builds the questions for the chosen skills, using the cards in scope.
function buildQuestions(allCards: Card[], skills: Skill[]): Question[] {
  const cards = allCards.map(testCard);
  const out: Question[] = [];
  for (const skill of skills) {
    const picked = shuffle(cards).slice(0, PER_SKILL);
    picked.forEach((card, i) => {
      if (skill === 'listen') {
        if (i % 2 === 1) { out.push({ skill, card, typed: true }); return; }
        const wrong = shuffle(cards.filter(c => c.fr !== card.fr && c.fr !== '')).slice(0, 3).map(c => c.fr);
        out.push({ skill, card, options: shuffle([card.fr, ...wrong]) });
      } else {
        out.push({ skill, card });
      }
    });
  }
  return out;
}

interface Props {
  title: string;
  cards: Card[];
  onClose: () => void;
  skills: Skill[]; // kept by the app, so the choice survives closing the test
  onSkillsChange: (s: Skill[]) => void;
}

export function TestPanel({ title, cards, onClose, skills, onSkillsChange }: Props) {
  const [phase, setPhase] = useState<'setup' | 'run' | 'result'>('setup');
  const chosen = skills; // starts with both skills on (set in App); the learner can untick either
  const setChosen = (update: (c: Skill[]) => Skill[]) => onSkillsChange(update(chosen));
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [spoken, setSpoken] = useState('');
  const [listening, setListening] = useState(false);
  const [missed, setMissed] = useState(false); // first spoken try was wrong; one retry is left
  const attemptsRef = useRef(0); // wrong tries on the current question (spoken or typed)
  const typedRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<{ stop(): void } | null>(null);

  const q = questions[index];
  const total = questions.length;
  const score = outcomes.filter(o => o.correct).length;

  const start = () => {
    const qs = buildQuestions(cards, chosen);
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
    setMissed(false);
    attemptsRef.current = 0;
    if (q.skill === 'listen') playFrench(q.card.fr, false);
  }, [index, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop the mic when leaving a question or the screen.
  // Closing or finishing a run returns to the skill setup screen, keeping the choices.
  const backToSetup = () => { recRef.current?.stop(); setListening(false); setPhase('setup'); };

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
    const correct = norm(typed) === norm(q.card.fr);
    // One retry after a wrong first try. The answer is shown after the second wrong try.
    if (correct || attemptsRef.current >= 1) {
      answered({ question: q, correct, given: typed.trim() });
      return;
    }
    attemptsRef.current = 1;
    setMissed(true);
    setTyped('');
    setTimeout(() => typedRef.current?.focus(), 0);
  };

  // Speak: listen for the French and compare it with the card. The mic starts by itself on each speaking
  // question. A wrong first try gives one retry; the second wrong try counts as wrong.
  const startMic = () => {
    if (!SpeechRecognitionAPI || !q || q.skill !== 'read') return;
    recRef.current?.stop();
    const rec = new SpeechRecognitionAPI();
    rec.lang = 'fr-FR';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = e => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      setSpoken(text.trim());
      // The article is optional when speaking (la France or France), but the accents must match.
      const correct = norm(text) === norm(q.card.fr) || norm(text).endsWith(norm(q.card.fr.replace(/^(le|la|les|l'|l|un|une|des|du|de)\s*/i, '')));
      if (correct || attemptsRef.current >= 1) {
        answered({ question: q, correct, given: text.trim() });
        return;
      }
      attemptsRef.current = 1;
      setMissed(true);
    };
    rec.onend = () => { if (recRef.current === rec) recRef.current = null; setListening(false); };
    rec.onerror = () => { if (recRef.current === rec) recRef.current = null; setListening(false); };
    recRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };
  const toggleMic = () => {
    if (listening) { recRef.current?.stop(); return; }
    setMissed(false);
    startMic();
  };

  // Start the mic by itself when a speaking question appears.
  useEffect(() => {
    if (phase !== 'run' || !q || q.skill !== 'read' || done) return;
    const t = setTimeout(() => startMic(), 400);
    return () => clearTimeout(t);
  }, [index, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard: 1–4 choose an option, Enter or → goes on to the next question once this one is answered.
  useEffect(() => {
    if (phase !== 'run') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input, textarea')) return;
      if (/^[1-4]$/.test(e.key) && q?.options) {
        const opt = q.options[Number(e.key) - 1];
        if (opt) pickOption(opt);
      }
      if ((e.key === 'Enter' || e.key === 'ArrowRight') && done) next();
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
              Start Test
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
          <button className="btn close-btn" onClick={backToSetup}>✕ Close</button>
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
            <button className="btn ghost" onClick={() => setPhase('setup')}>Change Skills</button>
            <button className="btn test-btn" onClick={start}>Try Again</button>
          </div>
        </div>
      </div>
    );
  }

  // ----- Run -----
  const progressPct = total ? Math.round((index / total) * 100) : 0;
  const skillMeta = SKILLS.find(s => s.id === q.skill)!;

  return (
    <div className="test-screen">
      <header className="test-head">
        <div className="test-progress">
          <span className="eyebrow">{skillMeta.icon} {skillMeta.title}{q.typed ? ' · type what you hear' : ''}</span>
          <div className="test-track"><div style={{ width: `${progressPct}%` }} /></div>
          <span className="muted">Question {index + 1} of {total}</span>
        </div>
        <button className="btn close-btn" onClick={backToSetup}>✕ Stop Test</button>
      </header>

      <div className="test-body">
        <div className="question">
          {q.skill === 'listen' && (
            <>
              <p className="q-label">{q.typed ? 'Type what you heard' : 'Which French phrase did you hear?'}</p>
              <button className="play-big" onClick={() => playFrench(q.card.fr, false)} aria-label="Play again">
                <SpeakerIcon size={26} /> <span>Play Again</span>
              </button>
            </>
          )}
          {q.skill === 'read' && (
            <>
              <p className="q-label">Read it aloud</p>
              <div className="q-fr">{q.card.fr}</div>
              <button className="play-big small" onClick={() => playFrench(q.card.fr, false)}>
                <SpeakerIcon size={18} /> <span>Hear It</span>
              </button>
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
        {q.typed && !done && (
          <>
          {missed && <p className="muted" style={{ textAlign: 'center' }}>Not quite. You have one more try.</p>}
          <form className="typed" onSubmit={submitTyped}>
            <input
              ref={typedRef}
              autoFocus
              value={typed}
              onChange={e => setTyped(e.target.value)}
              placeholder="Type the French"
              aria-label="Type the French you heard"
            />
            <button className="btn test-btn" type="submit" disabled={!typed.trim()}>{missed ? 'Try Again' : 'Check'}</button>
          </form>
          </>
        )}

        {/* Speaking */}
        {q.skill === 'read' && !done && (
          <div className="speak">
            {missed && !listening && <p className="muted">Not quite. You said: {spoken}. You have one more try.</p>}
            {SpeechRecognitionAPI ? (
              <button className={`mic-big${listening ? ' on' : ''}`} onClick={toggleMic} aria-label={listening ? 'Stop' : missed ? 'Try once more' : 'Start speaking'}>
                {listening ? <StopIcon size={22} /> : <MicIcon size={26} />}
                <span>{listening ? 'Listening… Tap To Stop' : missed ? 'Try Once More' : 'Tap And Say It'}</span>
              </button>
            ) : (
              <p className="muted">Speech recognition is not available in this browser. Open this page in Chrome or Edge to test speaking.</p>
            )}
          </div>
        )}

        {/* Feedback */}
        {done && last && (
          <div className={`feedback ${last.correct ? 'ok' : 'bad'}`}>
            <strong>{last.correct ? '✓ Correct' : '✗ Not quite'}</strong>
            {!last.correct && (
              <span>
                Answer: <b>{q.card.fr}</b>
              </span>
            )}
            {spoken && q.skill === 'read' && <span className="muted">You said: {spoken}</span>}
          </div>
        )}
      </div>

      <footer className="test-foot">
        {done ? (
          <button className="btn primary big" onClick={next}>{index + 1 >= total ? 'See Result' : 'Next →'}</button>
        ) : (
          <span className="muted">{q.options ? 'Tap an answer or press 1–4' : q.skill === 'read' ? 'Tap the mic and read it aloud' : 'Type your answer and press Check'}</span>
        )}
      </footer>
    </div>
  );
}
