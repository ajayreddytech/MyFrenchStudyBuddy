// Writes a short memory sentence ("memo") for every card in src/data/alf1.json that does not have one yet.
// Run once: node scripts/make-memos.mjs   (uses GEMINI_API_KEY from .env.local; safe to re-run, it skips cards that have a memo)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = join(root, 'src', 'data', 'alf1.json');
const MODEL = 'gemini-3.5-flash-lite';
const BATCH = 30;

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

const SYSTEM = `You write memory aids for an English-speaking beginner learning French (ALF-1 course).
For each card, write ONE short memory sentence in English (at most 25 words) that shows how or when to use the French, so the learner remembers its application.
Rules:
- Make it vivid, funny or a tiny everyday scene if that helps memory, but keep it true and accurate.
- Include the French word or phrase once, exactly as given in "fr".
- If the card is about gender, article, tu/vous or a set phrase, the sentence should show that point.
- No markdown, no quotes around the sentence, no preamble.
Reply with one JSON object: {"memos": [{"id": "...", "memo": "..."}]} with one entry per card, using the same id.`;

async function callGemini(text) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { maxOutputTokens: 8192, temperature: 0.7, responseMimeType: 'application/json' },
    }),
  });
  if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const out = (data?.candidates?.[0]?.content?.parts ?? []).map(p => p.text ?? '').join('').trim();
  return JSON.parse(out);
}

const data = JSON.parse(readFileSync(dataPath, 'utf8'));
const todo = [];
for (const lesson of data.lessons) for (const card of lesson.cards) if (!card.memo) todo.push({ lesson, card });
console.log(`${todo.length} cards need a memo.`);

for (let i = 0; i < todo.length; i += BATCH) {
  const batch = todo.slice(i, i + BATCH);
  const input = batch.map(({ card }) => ({ id: card.id, fr: card.fr, en: card.en, when: card.when }));
  let memos = [];
  for (let attempt = 1; attempt <= 3 && !memos.length; attempt++) {
    try {
      const r = await callGemini(`Cards:\n${JSON.stringify(input)}`);
      memos = Array.isArray(r?.memos) ? r.memos : [];
    } catch (err) {
      console.warn(`Batch ${i / BATCH + 1} attempt ${attempt} failed: ${err.message.slice(0, 120)}`);
      // Rate limits clear after a short wait.
      await new Promise(r => setTimeout(r, 20000 * attempt));
    }
  }
  const byId = new Map(memos.map(m => [m.id, String(m.memo ?? '').trim()]));
  let filled = 0;
  for (const { card } of batch) {
    const memo = byId.get(card.id);
    if (memo) { card.memo = memo; filled++; }
  }
  console.log(`Batch ${i / BATCH + 1}: ${filled}/${batch.length} filled`);
  // Save after each batch, so a stop part way through keeps the progress.
  writeFileSync(dataPath, JSON.stringify(data));
}
console.log('Done.');
