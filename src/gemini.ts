import type { Card } from './data';

// The Gemini key stays on the server (api/ask.ts). The browser only sends the card and the question.
export async function askGemini(card: Card, question: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      question,
      card: {
        fr: card.fr,
        en: card.en,
        easy: card.easy,
        when: card.when,
        lessonLabel: card.lessonLabel,
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);
  if (!data?.answer) throw new Error('No answer came back. Try again.');
  return data.answer as string;
}
