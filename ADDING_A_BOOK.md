# Adding a book (the same steps every time)

Use these steps for any new book: a built-in data file, an uploaded PDF, or an Excel workbook (.xlsx / .xlsm).
The rules behind them are in `docs/NOTES.md`. Follow both.

## 1. Check the books already in the app
- List every book, lesson and card count: `src/data/alf1.json` (ALF-1), `src/data/rules.json` (Rules), and any other `src/data/*.json`.
- Note the editing done to ALF-1 so far: bracketed usage notes, accents and articles fixed, beginner order, no repeats in a lesson, stable card ids, Alphabet and Numbers as their own lessons, a picture (`emoji`) and a memory sentence (`memo`) on each card, and grammar tables kept in the Rules book.

## 2. Read the source
- Excel: each sheet is a lesson. Vocabulary sheets have the columns English | French | When to use | Easy pronunciation | IPA.
  Grammar sheets (articles, pronouns, verbs, interrogations) go to the Rules book, one lesson per sheet, not into the vocabulary book.
  Skip sheets that only explain how to use the workbook (Pronunciation Guide, ALT Codes).
- PDF: read the pages and split them into lessons, as the PDF import does.

## 3. Make the cards
- Each card has: `fr` (correct accents, apostrophes and articles), `en`, `when`, `easy`, `ipa`. Use `id` for a stable unique id (a book prefix plus the row number).

## 4. Remove the cards already in the app
- Compare every new card with every card in every existing book. Two cards are the same when the French matches after removing accents, capitals and punctuation.
- Remove the matches. Keep only the cards that are not already in the app.
- Keep one copy of a card inside a lesson. Cards that repeat in another lesson are kept.
- Drop any lesson left with no cards.

## 5. Alphabet and Numbers
- Put the alphabet (letters, letter names, accents, "épeler") in its own Alphabet lesson.
- Put number-only cards (zéro … cent, "le nombre", "un chiffre") in their own Numbers lesson.

## 6. Order the lessons and cards
- Lessons: in learning order (Alphabet, then Numbers, then the everyday words, then the topics).
- Cards: simplest and most useful first, as the source gives them. Keep related words together.

## 7. Pictures and memory sentences
- Pictures: `node scripts/make-images.mjs` fills the `emoji` field (needs Gemini quota). It skips cards that already have one.
- Memory sentences: `node scripts/make-memos.mjs` fills the `memo` field (needs Gemini quota).

## 8. Check and show it
- `npm run build` must pass.
- Open the app (`npm run dev`, then http://localhost:5173). The new book must appear on the home screen next to the others, and its lessons must open with the card stack in order.

## 9. Record it
- Add a line to the change log in `docs/NOTES.md`: the book, the number of cards kept, and the number removed as duplicates.
