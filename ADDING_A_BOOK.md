# Adding a book: the exact steps (follow every one, in order)

Use this for any new book: an Excel workbook (.xlsx / .xlsm), a PDF, or a built-in data file.
The app rules are in `docs/NOTES.md`. Follow both.

## READ FIRST (every new session, before doing anything)
Read this whole file and `docs/NOTES.md`. Then, before changing any code, check the points below.

**A. Where the book file is.** The user may give a source file anywhere on their laptop (for example `D:\...\Something.xlsm`), or it may sit in the repo root (`ALF_TEF_First_Half.xlsm` and `ALF-1_Lesson_Notes.xlsm` are there now). Read it from the path it is in, wherever that is. Never assume a fixed folder. Only the finished JSON goes into the repo, in `src/data/`.

**B. Where the finished book goes.** One JSON file in `src/data/` with a `lessons` list (same shape as `alf1.json`). Every JSON file in `src/data/` is loaded automatically by `builtInLessons` in `src/data.ts` (it uses `import.meta.glob`). So a new book needs no code change and no registration. Order on the shelf: ALF-1, Rules, A1 First Half, then any other book by file name. Do not rename the three existing files.

**C. Everything is in Spaced Repetition by default.** New books, lessons, cards, uploaded PDF books and words the learner adds by hand are all scheduled once they are read. Hidden books are scheduled too (the Settings switch only hides them from the shelf). See section 12.

**D. Check after every new book.**
1. Each new lesson id is unique across all books. Two lessons with the same id share progress and schedule. The app logs an error in the console if that happens.
2. `npx tsc -b` passes, and `npm run build` passes.
3. Open the app and check the book shows on the shelf with the right lesson and card counts. The test is safe to run on a local copy with `VITE_FIREBASE_API_KEY=` and `VITE_FIREBASE_PROJECT_ID=` empty, so the real account is not touched.

## 12. Spaced Repetition: how new content is treated (read before changing the scheduler)
Code: `src/spaced.ts` (schedule), `src/learnLog.ts` (the log and `openCycles`), `src/components/Home.tsx` (the menu buttons and Got It), `src/components/LessonView.tsx` (reads, Undo, Reload, Reset).

- **Start date:** `SPACED_START` = 24 Dec 2026 (local midnight). Cards read before this date are not scheduled. This is the user's choice. Ask before changing it.
- **Schedule (the standard rule):** a card read on day N is reviewed on day N (same day). The next review is 1 day after the last review, then 2, 4, 8, 16 days after that, doubling each time, with no end. Each step counts from the last review. A late review moves all later steps to start from the late day.
- **Log entries:** `card` = a read that starts a learning cycle. `review` = a Got It, with the step (`stage`). `reset` = the cycle ends (Reset Everything, Reset Lesson, Reset Book, or Undo of a read that started the cycle). Only one review per card per calendar day counts, so a double tap cannot skip a step.
- **Reload Read does not touch the schedule.** Re-reading a card that is already on the schedule does not start a new cycle. Undo of a read that did not start the cycle leaves the schedule alone.
- **Deleted cards** leave the schedule. Reset keeps them deleted.
- **Menu:** today's cards are under "Spaced Repetition". Each earlier day that still has cards not yet done gets its own button, labelled "overdue". The button goes away when those cards are done. Day Revision is hidden (`SHOW_DAY_REVISION` in `ProfileMenu.tsx`).
- **Same French, one card:** a word that appears twice in the schedule (two lessons, or an added copy) is shown once, the copy first in the stack.
- **Stack order:** most overdue first; on the same day, the shorter step first; then the card read earlier. No random order.
- **Loading:** the list says "Loading" until the saved data has loaded, so it never shows an empty list by mistake.
- **Failed save:** if a review cannot be saved, the card comes back as due and a message says so.

Tests used so far (they were scratch scripts, not in the repo): a 500-day simulation with a model of the rule (0 mismatches at 0%, 75% and 100% reviews done), and browser checks on a local copy (missed-day buttons, Got It, Reload, Undo).

The learner's goal: a book where every French word from the source is one card, no card is repeated inside a lesson, lessons and cards go from easiest / most needed to harder, and every card reads correctly in the app.

## 0. Get the source file
- The user gives the file path on their laptop (for example `D:\...\ALF_TEF_First_Half.xlsm`).
- Read it from that path. Do not copy it into the repo unless the user asks.
- Name the book in the app from the file (for example "A1 First Half" from `ALF_TEF_First_Half.xlsm`).

## 1. Check what is already in the app
- Count every book, lesson and card: `src/data/alf1.json` (ALF-1), `src/data/a1-first-half.json` (A1 First Half), `src/data/rules.json` (Rules), and any other `src/data/*.json`.
- Do not change the other books unless the user asks.
- Keep the existing card `id`s. Progress is saved against them.

## 2. Inventory every sheet (write this list down before changing anything)
For each sheet, decide one of:
- **Vocabulary**: English | French rows (with When to use, Easy pronunciation, IPA). Goes into the book, one lesson per sheet.
- **Grammar table**: conjugations, articles, rules. Words in it still become cards if they are English | French pairs (for example `je parle | I speak`). Rule text, headers and explanations do not become cards.
- **Skip**: how-to sheets (Pronunciation Guide, ALT Codes, Instructions), with no words to learn.
- **Lexicon / glossary**: if the sheet repeats words from other sheets, it is a lesson too (Lexique is in ALF-1). Put it last.

Check the column order on every sheet. Some sheets have French first and English second (`Nous allons à la banque. | We are going to the bank.`). Some put the pair in other columns (`Do you like Paris? | … | Aimez-vous Paris ?` where the French sits in column 5). Read each sheet's layout before extracting.

## 3. Extract the cards (script, then check by eye)
- Use the `xlsx` package already in `node_modules` (`require('…/node_modules/xlsx')`). Read each sheet with `sheet_to_json(…, {header:1, defval:'', raw:false, blankrows:false})`.
- Each card: `id` (stable and unique, book prefix + sheet + row, e.g. `a1-verbs-r12`), `fr` (correct accents, apostrophes, articles), `en`, `when` (the usage note from the sheet), `easy`, `ipa`. Leave `easy` and `ipa` empty when the sheet has none.
- Verb tables: one card per verb, not one card per form. Put every form in `forms` (a list of tenses, each `{name, use, rows:[{fr, en, easy}]}`), stacked je to ils / elles. Name the card `être (présent)` or `être (tous les temps)`, so it is not taken for a repeat of the infinitive card. The card shows, plays and tests these forms (`src/verbForms.ts`).
- Strip boilerplate from usage notes such as "Use it in the spelling of the word…" and double full stops (`..`).
- Look for and fix:
  - header rows read as cards ("English meaning | French word…", "Letters | As in English…"): remove them;
  - `easy` and `ipa` swapped (`easy` starts with `/`): swap them;
  - garbled characters in the source (for example Telugu letters in place of French vowels): do NOT guess; list them for the user.

## 4. Coverage: every row is accounted for
Make a table of every English | French row of every kept sheet. Each row must be one of:
- a card in the book;
- a repeat of a card already in the app (step 5);
- a header, explanation or skipped sheet (write the reason).
Nothing may be silently dropped. "Missing words" is the most important check: do this before any cleanup.

## 5. Remove what is already in the app
- Compare with every card in every existing book. Same card = same French after removing accents, capitals and punctuation.
- Drop the new card if its French is already in another book (the first book keeps it). Example: `je | I` is already in ALF-1, so the A1 `je / j’` row is dropped.
- Inside the same lesson: a repeat (same French, same accents, only capitals or punctuation different) is removed; keep the first copy.
- Different accents are NOT repeats: `ou` (or) and `où` (where), `E` (letter) and `é` (acute accent), `C` and `ç` are separate cards.
- Cards repeated in a different lesson of the same book stay (per `docs/NOTES.md`). Report them to the user.
- Drop any lesson with no cards.

## 6. Lessons and their order
- Keep the source's sheet order inside each book, but put the lessons in learning order:
  1. Alphabet (letters, accents, sound patterns)
  2. Numbers
  3. Everyday expressions and greetings
  4. Basic verbs (infinitives, then conjugations)
  5. Questions
  6. Time, then the topics (family, colours, clothes, body, house, jobs, countries, food, school, nature, places)
  7. Prepositions and grammar examples (contracted articles, possessives)
  8. Animals, then word lists and abbreviations last.
- Alphabet and Numbers are their own lessons (ALF-1 and A1 already do this).
- Lesson `name` = sheet name; `title` = "Name · Name" (or the book's own title, if it has one).
- A new lesson must be placed in the array in learning order. The app unlocks lessons in array order, so only reorder before the learner has progress.

## 7. Card order inside a lesson
- Simplest and most useful first, as the source gives them. Keep related words together (`parler`, then the verbs next to it).
- Do not reorder a lesson the user already accepted unless asked.

## 7b. Adding a new card by hand (the user types a word, or asks for one)
- Write the French exactly as it is spoken and written: every accent (é, è, ê, à, â, ç, ù, ô, î, ï, œ), the cedilla, apostrophes (l’, d’, qu’), capitals, punctuation (? ! , ’), and correct grammar. Do not drop an accent to make it easier to type. If the user types it plainly ("ca va"), write the correct form ("ça va").
- Fill every field: `fr`, `en`, `when` (a short usage note in the same style as the lesson), `easy` (the pronunciation in simple English-style spelling, as the other cards do), `ipa` (IPA in slashes, as the other cards do). Check the neighbouring cards and copy their style.
- Give it a stable, unique `id` (book prefix + lesson + a new number, like `a1-verbs-r150`). Never reuse an id.
- Check the word is not already in the lesson, or in another book (step 5 rules).
- Place it in learning order, not at the end by default:
  - a beginner's first word goes near the start of the lesson (or the lesson start, if it is a basic word);
  - a word that builds on earlier cards goes right after the card it builds on (`parler` before `je parle`);
  - a word that needs a later card (for example a plural before its singular rule) goes just before it;
  - an advanced or rarely needed word goes at the end.
  Pick the spot by reading the lesson's cards around it, and tell the user where you put it and why.
- Put it in the right lesson's array in the right JSON file (`src/data/*.json`). Do not touch other books.
- After adding, check the JSON still parses and `npm run build` passes.

## 8. Pictures and memory sentences (optional, needs Gemini)
- Pictures: `node scripts/make-images.mjs` fills `emoji`; it skips cards that have one.
- Memory sentences: `node scripts/make-memos.mjs` fills `memo`.
- New books: ask the user first; these cost Gemini quota.

## 9. Verify (all must pass)
- Ids: every `id` unique across the whole file; no `null` lesson or card entries.
- No empty `fr` or `en`.
- No in-lesson repeats by the app's rule (`cardKey` in `src/data.ts`). The only allowed hits are different-accent pairs (`ou`/`où`, `é`/`e`), which the app currently hides; report them.
- Re-run the coverage table from step 4: nothing missing except the items explained there.
- Spot-check every new lesson: print all of its cards and read them as a learner.
- `npm run build` must pass (it runs `tsc -b` and `vite build`).
- Open the app (`npm run dev`, http://localhost:5173): the new book shows on Home, each lesson opens, and the card stack is in order.

## 10. Report to the user
- Per lesson: cards kept, cards added, cards removed as repeats or already in another book.
- Things the user must decide: garbled characters, accent pairs the app hides, cross-lesson repeats, any grammar rows left out.
- Do not commit unless asked. Do not touch other books, `src/data.ts`, or the change log unless asked.

## 11. Change log (only when the user agrees to it)
- Add a line to `docs/NOTES.md`: the book, the cards kept, and the repeats removed.

---

## Worked example: A1 First Half (from `ALF_TEF_First_Half.xlsm`), 2026-12-22
- Before: 633 cards, 19 lessons. After: 930 cards, 25 lessons.
- Removed the header row read as a card (Alphabet).
- Fixed swapped easy/IPA on 5 cards (wa, sh, gn, eh, oiseaux).
- Added: Verbs & Verb Forms (149 verbs), Regular Verbs (80 conjugations), Interrogations (11), Contracted Articles (27), Possessive Adjectives (23), France & Culture (3), Alphabet accents (5).
- Lessons were put in learning order (see step 6).
- Skipped as already in another book: 43 rows (e.g. `parler`, `être`, `avoir`, `je`).
- Left for the user: garbled characters on 5 Alphabet cards (Telugu glyphs in the source for the vowel sounds eu / oeu / ou / ier); the accent pairs `é`/`E`, `ç`/`C`, `où`/`ou` hidden by the app's accent-blind duplicate check (`cardKey` in `src/data.ts`).

## Worked example: ALF-1 (from `ALF-1_Lesson_Notes.xlsm`)
- 15 repeats removed from Lesson 1, Numbers and Lesson 4 (same French, only punctuation or capitals differed).
- Kept the three accent-different pairs (see above).
- Coverage: every ALF-1 workbook row is in the book.
