import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { Card } from '../data';
import { askGemini, cleanSpeech } from '../gemini';
import { MicIcon, SendIcon, SparkIcon, StopIcon } from './Icons';

// Minimal typing for the browser's speech recognition (not in the default TS DOM lib).
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

export const SpeechRecognitionAPI: SpeechCtor | null =
  typeof window !== 'undefined'
    ? ((window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: SpeechCtor }).webkitSpeechRecognition ??
      null)
    : null;

// Ask the AI about one card: type or speak a question, Gemini answers under the card.
export function AskBox({ card }: { card: Card }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // What was in the box before the mic started, and what the mic heard.
  const beforeMic = useRef('');
  const heard = useRef('');

  // Esc closes the answer or error message, so it never blocks the card.
  useEffect(() => {
    if (!answer && !error) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setAnswer(''); setError(''); }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [answer, error]);

  // Stop the mic and any pending request if the card leaves the screen.
  useEffect(() => () => {
    recRef.current?.stop();
    abortRef.current?.abort();
  }, []);

  // Sends a question to Gemini for this card.
  const runAsk = async (text: string) => {
    const q = text.trim();
    if (!q) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    setAnswer('');
    try {
      setAnswer(await askGemini(card, q, controller.signal));
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  };

  // Mic: the learner may mix English and French, and spell words out. When they stop, the
  // transcript is cleaned up into the question they meant, shown in the box, and asked.
  const finishSpeech = async () => {
    const spoken = heard.current.trim();
    recRef.current = null;
    setListening(false);
    if (!spoken) return;
    const raw = `${beforeMic.current}${beforeMic.current && !beforeMic.current.endsWith(' ') ? ' ' : ''}${spoken}`.trim();
    setQuestion(raw);
    setCleaning(true);
    setError('');
    try {
      const cleaned = await cleanSpeech(card, raw);
      setQuestion(cleaned);
      await runAsk(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not understand the speech.');
    } finally {
      setCleaning(false);
    }
  };

  const toggleMic = () => {
    if (!SpeechRecognitionAPI || cleaning) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new SpeechRecognitionAPI();
    // English is the base language; French words are cleaned up after listening.
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    beforeMic.current = question.trim();
    heard.current = '';
    rec.onresult = e => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      heard.current = text;
      const base = beforeMic.current ? `${beforeMic.current} ` : '';
      setQuestion(base + text.trim());
    };
    rec.onerror = () => { setListening(false); recRef.current = null; };
    rec.onend = () => { void finishSpeech(); };
    recRef.current = rec;
    setError('');
    setAnswer('');
    setListening(true);
    rec.start();
  };

  const ask = (e?: FormEvent) => {
    e?.preventDefault();
    if (loading || cleaning) return;
    recRef.current?.stop();
    void runAsk(question);
  };

  // Keep presses inside the box from starting a swipe on the card.
  const stop = (e: PointerEvent) => e.stopPropagation();
  const busy = loading || cleaning;

  return (
    <section className="ask" onPointerDown={stop} aria-label="Ask AI about this card">
      <header className="ask-head">
        <span className="ask-badge"><SparkIcon size={14} /> Ask AI</span>
        <span className="ask-sub">Questions about this card</span>
      </header>

      <form className="ask-form" onSubmit={ask}>
        <div className={`ask-field${listening ? ' listening' : ''}`}>
          <input
            type="text"
            value={question}
            placeholder={listening ? 'Listening…' : cleaning ? 'Understanding your question…' : 'e.g. Why is it la France?'}
            onChange={e => setQuestion(e.target.value)}
            aria-label="Ask about this card"
          />
          {SpeechRecognitionAPI && (
            <button
              type="button"
              className={`ask-mic${listening ? ' on' : ''}`}
              onClick={toggleMic}
              disabled={cleaning}
              aria-label={listening ? 'Stop listening' : 'Speak your question'}
              title={listening ? 'Stop listening' : 'Speak your question'}
            >
              {listening ? <StopIcon size={14} /> : <MicIcon size={18} />}
            </button>
          )}
        </div>
        <button type="submit" className="ask-send" disabled={busy || !question.trim()}>
          <SendIcon size={16} />
          <span>{cleaning ? 'Checking…' : loading ? 'Asking…' : 'Ask'}</span>
        </button>
      </form>

      {error && (
        <div className="ask-error">
          <span>{error}</span>
          <button className="ask-close" onClick={() => setError('')} aria-label="Close message">✕</button>
        </div>
      )}
      {loading && <div className="ask-answer loading">Thinking…</div>}
      {answer && (
        <div className="ask-answer">
          <div className="ask-answer-head">
            <span>Answer</span>
            <button className="ask-close" onClick={() => setAnswer('')} aria-label="Close answer">✕</button>
          </div>
          <p>{answer}</p>
        </div>
      )}
    </section>
  );
}
