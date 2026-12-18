import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Card } from '../data';
import { askGemini } from '../gemini';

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

const SpeechRecognitionAPI: SpeechCtor | null =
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

  // Keep pointer presses inside the box from starting a swipe on the card.
  const stop = (e: React.PointerEvent) => e.stopPropagation();

  return (
    <div className="ask-box" onPointerDown={stop}>
      <form className="ask-form" onSubmit={ask}>
        <input
          className="ask-input"
          type="text"
          value={question}
          placeholder={listening ? 'Listening…' : 'Ask about this card…'}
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
            {listening ? '⏹' : '🎤'}
          </button>
        )}
        <button type="submit" className="ask-send" disabled={loading || !question.trim()}>
          {loading ? 'Asking…' : 'Ask'}
        </button>
      </form>

      {error && <p className="ask-error">{error}</p>}
      {answer && <div className="ask-answer">{answer}</div>}
    </div>
  );
}
