import type { Card } from './data';

// The Gemini key stays on the server (api/ask.ts). The browser only sends the card and the text.

// The card's full details, so the answer has complete context.
function cardPayload(card: Card) {
  return {
    fr: card.fr,
    en: card.en,
    easy: card.easy,
    ipa: card.ipa,
    when: card.when,
    lessonLabel: card.lessonLabel,
  };
}

async function post<T>(body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);
  return data as T;
}

// Answers the learner's exact question about this card.
export async function askGemini(card: Card, question: string, signal?: AbortSignal): Promise<string> {
  const data = await post<{ answer?: string }>({ task: 'ask', question, card: cardPayload(card) }, signal);
  if (!data.answer) throw new Error('No answer came back. Try again.');
  return data.answer;
}

// The fields Gemini fills in for a word the learner adds.
export interface NewCardFields {
  fr: string;
  en: string;
  when: string;
  easy: string;
  ipa: string;
}

// Builds a full card from just a French word or phrase.
export async function createCard(word: string, lessonTitle: string, signal?: AbortSignal): Promise<NewCardFields> {
  const data = await post<{ card?: NewCardFields }>({ task: 'create', word, lessonTitle }, signal);
  if (!data.card?.en) throw new Error('No card came back. Try again.');
  return data.card;
}

// Turns a spoken transcript (English and French mixed, letters spelled out) into the question the learner meant.
export async function cleanSpeech(card: Card, transcript: string, signal?: AbortSignal): Promise<string> {
  const data = await post<{ question?: string }>({ task: 'clean', transcript, card: cardPayload(card) }, signal);
  return (data.question ?? '').trim() || transcript;
}
