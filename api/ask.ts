// Server route: receives a card and a question from the app, asks Gemini, returns the answer.
// The key lives in GEMINI_API_KEY on the server (Vercel env var or .env.local), never in the browser bundle.

declare const process: { env: Record<string, string | undefined> };

const MODEL = 'gemini-2.5-flash';
const MAX_QUESTION = 500;

const SYSTEM = `You are a patient French tutor helping an English-speaking learner.
The learner is studying one flashcard at a time. Answer their question about the card they are viewing.
Reply in plain English, briefly (about 120 words at most). Put French examples in italics and keep their accents correct.`;

interface CardInput {
  fr: string;
  en: string;
  easy?: string;
  when?: string;
  lessonLabel?: string;
}

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');

function cardContext(c: CardInput): string {
  return [
    `Card French: ${str(c.fr)}`,
    `Card English: ${str(c.en)}`,
    c.easy ? `Easy pronunciation: ${str(c.easy)}` : '',
    c.when ? `When to use: ${str(c.when)}` : '',
    c.lessonLabel ? `Lesson: ${str(c.lessonLabel)}` : '',
  ].filter(Boolean).join('\n');
}

// Vercel parses JSON bodies into req.body and provides res.status().json(); the local dev shim does the same.
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'The server has no GEMINI_API_KEY set.' });
    return;
  }

  const body = req.body ?? {};
  const card = (body.card ?? {}) as CardInput;
  const question = str(body.question, MAX_QUESTION).trim();
  if (!question || !str(card.fr)) {
    res.status(400).json({ error: 'A card and a question are required.' });
    return;
  }

  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: `${cardContext(card)}\n\nLearner's question: ${question}` }] }],
        generationConfig: { maxOutputTokens: 600, temperature: 0.4, thinkingConfig: { thinkingBudget: 0 } },
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      res.status(502).json({ error: `Gemini error ${upstream.status}${detail ? `: ${detail.slice(0, 200)}` : ''}` });
      return;
    }

    const data: any = await upstream.json();
    const answer: string = (data?.candidates?.[0]?.content?.parts ?? [])
      .map((p: { text?: string }) => p.text ?? '')
      .join('')
      .trim();
    if (!answer) {
      res.status(502).json({ error: 'Gemini returned no answer. Try rephrasing the question.' });
      return;
    }
    res.status(200).json({ answer });
  } catch {
    res.status(502).json({ error: 'Could not reach Gemini. Check your connection and try again.' });
  }
}
