// Server route for the Ask box. The Gemini key stays here (GEMINI_API_KEY on Vercel or in .env.local).
// Two tasks:
//   task 'ask'   → answer the learner's question about one flashcard (short, accurate).
//   task 'clean' → turn a spoken transcript (English + French, letters spelled out) into the question meant.

declare const process: { env: Record<string, string | undefined> };

const MODEL = 'gemini-3.5-flash-lite';
const MAX_QUESTION = 500;

const ASK_SYSTEM = `You are a French tutor for an English speaker preparing for an exam. Accuracy matters more than anything.
Use the card data you are given, plus well-established French grammar. If you are not certain, say so instead of guessing.
Answer the learner's exact question directly, in at most 3 short sentences (or up to 4 short bullet points when listing).
Give French with correct accents and articles. No preamble, no repeating the whole card, no long explanations.
Think carefully before you answer, but output only the final short answer.`;

const CLEAN_SYSTEM = `A French learner spoke a question into a microphone. Their speech recognition may mix English and French,
may write French words as English sounds, or may write words letter by letter (for example "W E W H E E L" means "wheel").
Using the card as context, rewrite exactly what the learner meant as ONE short question in English.
Keep any French word in correct French spelling with accents. Do not answer the question. Output only the rewritten question.
If the transcript is unclear, output it unchanged.`;

interface CardInput {
  fr?: string;
  en?: string;
  easy?: string;
  ipa?: string;
  when?: string;
  lessonLabel?: string;
}

const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : '');

// Everything the card holds, so the answer has the full context.
function cardContext(c: CardInput): string {
  return [
    `French: ${str(c.fr)}`,
    `English: ${str(c.en)}`,
    c.easy ? `Easy pronunciation: ${str(c.easy)}` : '',
    c.ipa ? `IPA pronunciation: ${str(c.ipa)}` : '',
    c.when ? `Usage note: ${str(c.when)}` : '',
    c.lessonLabel ? `Lesson: ${str(c.lessonLabel, 120)}` : '',
  ].filter(Boolean).join('\n');
}

type GeminiResult = { text: string } | { error: string };

// Task 'create': the learner types just a French word or phrase; Gemini writes the whole card.
const CREATE_SYSTEM = `You make flashcards for an English-speaking learner of French (ALF-1 course). Accuracy matters more than anything.
Given a French word or phrase, reply with one JSON object with these keys.
The learner often types French in plain letters: no accents, no cedilla, no apostrophes, all lower case, sometimes no article. Restore everything properly.
- "fr": the French exactly as it should be written: accents (é, è, ê, à, ù, ç, ô, î, œ), apostrophes, capital letters for names, and the article for nouns (le, la, l', les). Examples: "ca va" becomes "ça va"; "a bientot" becomes "à bientôt"; "chat" becomes "le chat"; "hexagone" becomes "l'hexagone"; "paris" becomes "Paris". Fix small spelling mistakes. Keep phrases as phrases.
- "en": the short English meaning. If the French is only used in some context (formal or informal, one person or several, a time of day, going to bed, leaving in the evening, and so on), add that context in brackets after the meaning, for example "see you soon (in the near future, not a set time)" or "How are you? (informal, to a friend)".
- "when": one to three short sentences on when and how to use it, including the gender or article reason when relevant, for example "Use la (feminine). Why: country ending in -e is feminine." Say which of tu or vous it goes with, if relevant.
- "easy": a simple pronunciation using English letters, with the stressed syllable in capitals, for example "lah FRAHNS" or "ah bee-ahn-TOH". It must match the "fr" you wrote.
- "ipa": the standard IPA pronunciation of the "fr" you wrote, in slashes, for example "/la fʁɑ̃s/" or "/a bjɛ̃tó/".
If you are not certain of something, say so in "when" instead of guessing. Output only the JSON object.`;

// Task 'book': one part of an uploaded PDF becomes lessons and cards. Same card rules as the built-in book.
const BOOK_SYSTEM = `You turn pages from a French textbook into flashcards for an English-speaking beginner. Accuracy matters more than anything.
Reply with one JSON object: {"lessons": [{"name": "...", "title": "...", "cards": [{"fr": "...", "en": "...", "when": "...", "easy": "...", "ipa": "..."}]}]}
Rules:
- "name" and "title" come from the lesson headings in the text: name like "Lesson 3", title the heading text. If the pages continue a lesson that was already started, use the given current lesson name. If there is no heading at all, use the current lesson name, or "Part 1" when none is given.
- Make cards only from French words and phrases a learner should know. Skip instructions, page numbers, exercise numbers and English-only text.
- "fr": the French exactly as it should be written, with accents, apostrophes and the article for nouns (le, la, l', les). Fix plain-typed text.
- "en": the short English meaning. If the French is only used in some context (formal or informal, one or several people, a time of day, going to bed, leaving in the evening), add that context in brackets after the meaning, for example "see you soon (in the near future, not a set time)".
- "when": one to three short sentences on when and how to use it, including the gender or article reason when relevant, and whether it goes with tu or vous.
- "easy": a simple pronunciation using English letters, with the stressed syllable in capitals. "ipa": the standard IPA in slashes.
- Order the cards for a beginner: the simplest and most useful words and greetings first, then the words that build on them, and the harder or less common words last. Keep related words together.
- Do not repeat a card within the reply.
If you are not certain of something, say so in "when" instead of guessing. Output only the JSON object.`;

async function callGemini(apiKey: string, system: string, text: string, maxOutputTokens: number, temperature: number, json = false): Promise<GeminiResult> {
  const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { maxOutputTokens, temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
    }),
  });
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => '');
    return { error: `Gemini error ${upstream.status}${detail ? `: ${detail.slice(0, 200)}` : ''}` };
  }
  const data: any = await upstream.json();
  const out: string = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? '')
    .join('')
    .trim();
  return out ? { text: out } : { error: 'Gemini returned no answer. Try rephrasing.' };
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

  if (body.task === 'create') {
    const word = str(body.word, 120).trim();
    if (!word) {
      res.status(400).json({ error: 'Type a French word first.' });
      return;
    }
    const topic = str(body.lessonTitle, 120).trim();
    try {
      const r = await callGemini(apiKey, CREATE_SYSTEM, `French word or phrase: ${word}${topic ? `\nLesson topic: ${topic}` : ''}`, 700, 0.2, true);
      if ('error' in r) { res.status(502).json({ error: r.error }); return; }
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(r.text);
      } catch {
        res.status(502).json({ error: 'The card did not come back in the right form. Try again.' });
        return;
      }
      const en = str(parsed.en, 200).trim();
      if (!en) {
        res.status(502).json({ error: 'No meaning came back for that word. Check the spelling and try again.' });
        return;
      }
      res.status(200).json({
        card: {
          fr: str(parsed.fr, 200).trim() || word,
          en,
          when: str(parsed.when, 600).trim(),
          easy: str(parsed.easy, 80).trim(),
          ipa: str(parsed.ipa, 120).trim(),
        },
      });
    } catch {
      res.status(502).json({ error: 'Could not reach Gemini. Check your connection and try again.' });
    }
    return;
  }

  if (body.task === 'book') {
    const text = str(body.text, 12000).trim();
    if (!text) {
      res.status(400).json({ error: 'These pages had no text to read.' });
      return;
    }
    const bookTitle = str(body.bookTitle, 120).trim();
    const currentLesson = str(body.currentLesson, 120).trim();
    try {
      const r = await callGemini(apiKey, BOOK_SYSTEM, `Book: ${bookTitle || 'unnamed'}\nCurrent lesson name: ${currentLesson || 'none yet'}\n\nPages:\n${text}`, 8192, 0.2, true);
      if ('error' in r) { res.status(502).json({ error: r.error }); return; }
      let parsed: any;
      try {
        parsed = JSON.parse(r.text);
      } catch {
        res.status(502).json({ error: 'These pages did not come back in the right form. Try again.' });
        return;
      }
      const lessons = Array.isArray(parsed?.lessons) ? parsed.lessons.slice(0, 20) : [];
      res.status(200).json({
        lessons: lessons.map((l: any) => ({
          name: str(l?.name, 80).trim(),
          title: str(l?.title, 160).trim(),
          cards: (Array.isArray(l?.cards) ? l.cards.slice(0, 200) : [])
            .map((c: any) => ({
              fr: str(c?.fr, 200).trim(),
              en: str(c?.en, 300).trim(),
              when: str(c?.when, 600).trim(),
              easy: str(c?.easy, 120).trim(),
              ipa: str(c?.ipa, 160).trim(),
            }))
            .filter((c: { fr: string; en: string }) => c.fr && c.en),
        })),
      });
    } catch {
      res.status(502).json({ error: 'Could not reach Gemini. Check your connection and try again.' });
    }
    return;
  }

  const card = (body.card ?? {}) as CardInput;
  if (!str(card.fr)) {
    res.status(400).json({ error: 'A card is required.' });
    return;
  }

  try {
    if (body.task === 'clean') {
      const transcript = str(body.transcript, MAX_QUESTION).trim();
      if (!transcript) {
        res.status(400).json({ error: 'Nothing was heard.' });
        return;
      }
      const r = await callGemini(apiKey, CLEAN_SYSTEM, `Card:\n${cardContext(card)}\n\nTranscript: ${transcript}`, 120, 0);
      if ('error' in r) { res.status(502).json({ error: r.error }); return; }
      res.status(200).json({ question: r.text });
      return;
    }

    const question = str(body.question, MAX_QUESTION).trim();
    if (!question) {
      res.status(400).json({ error: 'A question is required.' });
      return;
    }
    const r = await callGemini(apiKey, ASK_SYSTEM, `Card:\n${cardContext(card)}\n\nLearner's question: ${question}`, 400, 0.2);
    if ('error' in r) { res.status(502).json({ error: r.error }); return; }
    res.status(200).json({ answer: r.text });
  } catch {
    res.status(502).json({ error: 'Could not reach Gemini. Check your connection and try again.' });
  }
}
