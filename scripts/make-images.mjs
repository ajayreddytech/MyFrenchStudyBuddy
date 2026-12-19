// Gives every card in src/data/alf1.json a picture (an "emoji" field) that shows what the word is about.
// Run once: node scripts/make-images.mjs   (uses GEMINI_API_KEY from .env.local; safe to re-run, it skips cards that already have one)
// The field can also hold an image URL instead of an emoji; the card shows either.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'src', 'data', 'alf1.json');
const MODEL = 'gemini-3.5-flash-lite';
const BATCH = 40;

const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);
const apiKey = env.GEMINI_API_KEY;
if (!apiKey) throw new Error('GEMINI_API_KEY is missing from .env.local');

const SYSTEM = `You pick a picture for each French flashcard so a beginner can see what the word is about.
For each card, choose ONE single emoji that best shows the meaning of the French word or phrase (the "en" meaning is the key).
Rules:
- Show the thing, action or idea itself. "un bas" (a stocking) is 🧦; "bonjour" (hello) is 👋; "le matin" (morning) is 🌅; "la France" is 🇫🇷; "Paris" is 🗼; "manger" (to eat) is 🍽️.
- For a grammar or abstract word with no picture (for example "le", "et", "non"), pick the emoji that best hints at its use, or ✨ if nothing fits. Never leave it empty.
- Exactly one emoji per card. No words, no letters, no spaces, no skin-tone or other extra characters beyond what the emoji needs.
Reply with one JSON object: {"images": [{"id": "...", "emoji": "..."}]} with one entry per card, using the same id.`;

async function callGemini(text) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { maxOutputTokens: 8192, temperature: 0.4, responseMimeType: 'application/json' },
    }),
  });
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const out = (data?.candidates?.[0]?.content?.parts ?? []).map(p => p.text ?? '').join('').trim();
  return JSON.parse(out);
}

// An emoji is short; anything longer (words, sentences) is rejected and the card is retried.
const isEmoji = s => typeof s === 'string' && s.trim().length > 0 && s.trim().length <= 12 && !/[A-Za-z0-9]/.test(s);

const data = JSON.parse(readFileSync(dataPath, 'utf8'));
const todo = [];
for (const lesson of data.lessons) for (const card of lesson.cards) if (!card.emoji) todo.push({ lesson, card });
console.log(`${todo.length} cards need a picture.`);

for (let i = 0; i < todo.length; i += BATCH) {
  const batch = todo.slice(i, i + BATCH);
  const input = batch.map(({ card }) => ({ id: card.id, fr: card.fr, en: card.en }));
  let images = [];
  for (let attempt = 1; attempt <= 3 && !images.length; attempt++) {
    try {
      const r = await callGemini(`Cards:\n${JSON.stringify(input)}`);
      images = Array.isArray(r?.images) ? r.images : [];
    } catch (err) {
      console.warn(`Batch ${i / BATCH + 1} attempt ${attempt} failed: ${err.message.slice(0, 120)}`);
      // Rate limits clear after a short wait.
      await new Promise(r => setTimeout(r, 20000 * attempt));
    }
  }
  const byId = new Map(images.map(m => [m.id, String(m.emoji ?? '').trim()]));
  let filled = 0;
  for (const { card } of batch) {
    const emoji = byId.get(card.id);
    if (isEmoji(emoji)) { card.emoji = emoji; filled++; }
  }
  console.log(`Batch ${i / BATCH + 1}: ${filled}/${batch.length} filled`);
  // Save after each batch, so a stop part way through keeps the progress.
  writeFileSync(dataPath, JSON.stringify(data));
}
console.log('Done.');
