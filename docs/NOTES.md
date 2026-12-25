# Project notes: rules and changes

These are the rules the app follows, so that every book (built-in or uploaded) is treated the same way.

## Rules that apply to every book

1. **Card fields:** every card has `fr` (French), `en` (English), `when` (usage note), `easy` (simple pronunciation with the stressed syllable in capitals), `ipa` (IPA in slashes).
2. **Context in brackets:** when a French word or phrase is only used in some context (formal or informal, one or several people, a time of day, going to bed, leaving in the evening), the English line adds that context in brackets. Example: `see you soon (in the near future, not a set time)`.
3. **Accents and articles:** French is written correctly with accents, apostrophes and articles for nouns. Plain-typed text is corrected (`ca va` → `ça va`, `chat` → `le chat`).
4. **Beginner order:** cards in a lesson go from the simplest and most useful (greetings, basic sentences) to harder or less common words. Related words stay together.
5. **No repeats in a lesson:** the same French in one lesson is shown once. Matching ignores capitals, punctuation and accents. The first copy is kept.
6. **Stable card ids:** every card has a fixed `id`. Progress is saved against that id, so reordering or removing hidden repeats never moves anyone's progress.
7. **Deleting is permanent:** a card marked deleted stays deleted through Reload read, Reset lesson, Reset book and Reset everything. Nothing in the app brings a deleted card back except "Undo delete", right after a delete in the same session, and "Restore" in a lesson's deleted-cards list.
8. **Added words:** a word the learner adds is written by Gemini, shown for checking (every field editable), and not saved twice in the same lesson.

## Features

- **Lessons and cards:** Home lists books, a book lists lessons, a lesson is studied one card at a time. Lessons unlock in order inside a book.
- **Card controls:** swipe or arrow keys. Left = undo last read card, Right or Enter = read, Up or Space = play the French word, Down = play slowly, Delete = delete for good. Undo and Undo delete are in the lesson header.
- **Ask AI:** type or speak a question about the card. The answer appears under the card. Esc or ✕ closes it.
- **Add word:** in a lesson, type a French word or phrase, Gemini writes the full card, you check it and save.
- **Extra lesson:** "Forms of Address · Monsieur, madame, mademoiselle" in ALF-1, placed after Lesson 10. Its words also appear in the original lessons.
- **Duplicate removal:** repeats inside a lesson are hidden at load time (the data file is not edited, to keep progress).
- **Spaced repetition:** Home → profile menu → Revise → Spaced Repetition (between Day and Week). A card comes back on the day it is learned, then 1 day later, then 2, 4, 8, 16, 32 ... days after that (each gap double the one before), with no end. Cards due today, and missed ones not yet reviewed, are listed in this order: most overdue first, then the shorter gap (same day, 2, 4, 8 ...), then the card learned earlier. It opens as the same card deck as a lesson (`src/components/SpacedDeck.tsx`): swipe, arrow keys, the French plays on each new top card, Undo, Delete and Got It all work the same way. Got It completes the oldest due review only; later due ones stay on the list. It records the review (`learnLog` kind `review`). Undo takes the last Got It of the session back (it removes that review from the log). Learning a card again restarts its cycle. Schedule in `src/spaced.ts` (`spacedDue`, `SPACED_START`).
- **New content joins Spaced Repetition by default:** every JSON file in `src/data/` is a book, and uploaded PDF books and added words are included too. Nothing needs registering. Spaced Repetition uses the full list (hidden books included).
- **Upload PDF book:** Home → "＋ Upload PDF book". The PDF is read in the browser, split into small parts, each part goes to Gemini, and the results are joined into lessons and cards with the same rules above. Stored per Google account in Firestore, or in the browser when Firebase is off.

## Storage

- Progress: `users/{uid}/progress/{cardId}` (Firestore) or `alf-progress:{uid}` (browser).
- Added words: `users/{uid}/customCards/{cardId}` or `alf-custom:{uid}`.
- Uploaded books: `users/{uid}/books/{bookId}` or `alf-books:{uid}`. One Firestore document holds a whole book, which must stay under Firestore's 1 MB limit.
- `firestore.rules` must be published for the Firebase project after any change to it.

## Change log

- Built-in ALF-1 book: lessons and cards in beginner order; stable card ids added to the data file.
- Extra lesson added (30 cards).
- Bracketed usage notes added to ambiguous French phrases.
- Duplicates hidden at load time; Add word refuses a word already in the lesson.
- Header holds Undo and Undo delete; footer control row removed.
- Ask AI answer closes with ✕ or Esc and sits above the card text.
- Space bar plays the French word, same as the up arrow.
- PDF book upload: reader, AI part-by-part extraction, storage, Home button (in progress when this file was written).
- Spaced repetition added to the Revise menu (same day, then 1, 2, 4, 8, 16 ... days after a card is learned). Reviews are logged in the learn log.
- Spaced repetition now uses the lesson card deck (swipe, Listen on each new card, Undo, Delete, Got It). Replaces the Show Answer / Again / Got It panel for that screen.

## Open items

- Uploaded books show on Home and in their book page. Deleting an uploaded book is not built yet.
- Added words appear only in their lesson; the book and home counts do not include them yet.
- Long PDFs take many requests. If a part times out on the server, make the parts smaller (see `MAX_CHUNK_CHARS` and `MAX_PAGES_PER_CHUNK` in `src/pdfBook.ts`).
- Uploaded PDF books must also be put in learning order (simplest and most useful first, related words together, words that depend on earlier ones after them). The book prompt in `api/ask.ts` asks for this, but check the order of each new upload when it arrives. Built-in book order was reviewed by hand; the 1,459 cards are in order in `src/data/alf1.json`.
- New memory sentences (`memo`) are not made for uploaded PDF cards or added words yet. Run `scripts/make-memos.mjs` for the built-in book; the create and book tasks in `api/ask.ts` need the same change.
- Alphabet cards moved out of Lesson 2 into their own "Alphabet" lesson (57 cards).
- Number cards from all lessons moved into their own "Numbers" lesson (107 cards). Sentences that contain a number stay in their lesson.
- Each card can show a picture beside the word: an emoji or an image URL in the card's `emoji` field (scripts/make-images.mjs fills them in, with Gemini).
- A1 First Half book (from the TEF workbook): 633 cards kept; 245 duplicates of ALF-1 or repeated in a lesson were removed. Weekdays and Months were fully duplicates and are gone. Process: ADDING_A_BOOK.md.
