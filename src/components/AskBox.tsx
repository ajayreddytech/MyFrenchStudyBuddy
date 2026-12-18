import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { Card } from '../data';
import { askGemini } from '../gemini';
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
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Stop the mic and any pending request if the card leaves the screen.
  useEffect(() => () => {
    recRef.current?.stop();
    abortRef.current?.abort();
  }, []);

  const toggleMic = () => {
    if (!SpeechRecognitionAPI) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new SpeechRecognitionAPI();
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    const base = question.trim() ? `${question.trim()} ` : '';
    rec.onresult = e => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      setQuestion(base + text.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    recRef.current = rec;
    setError('');
    setListening(true);
    rec.start();
  };

  const ask = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = question.trim();
    if (!q || loading) return;
    recRef.current?.stop();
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

  // Keep presses inside the box from starting a swipe on the card.
  const stop = (e: PointerEvent) => e.stopPropagation();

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
            placeholder={listening ? 'Listening…' : 'e.g. Why is it la France?'}
            onChange={e => setQuestion(e.target.value)}
            aria-label="Ask about this card"
          />
          {SpeechRecognitionAPI && (
            <button
              type="button"
              className={`ask-mic${listening ? ' on' : ''}`}
              onClick={toggleMic}
              aria-label={listening ? 'Stop listening' : 'Speak your question'}
              title={listening ? 'Stop listening' : 'Speak your question'}
            >
              {listening ? <StopIcon size={14} /> : <MicIcon size={18} />}
            </button>
          )}
        </div>
        <button type="submit" className="ask-send" disabled={loading || !question.trim()}>
          <SendIcon size={16} />
          <span>{loading ? 'Asking…' : 'Ask'}</span>
        </button>
      </form>

      {error && <p className="ask-error">{error}</p>}
      {loading && <div className="ask-answer loading">Thinking…</div>}
      {answer && <div className="ask-answer">{answer}</div>}
    </section>
  );
}
