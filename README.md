# 🇫🇷 My French Study Buddy

**Turn your French lesson notes into swipeable, personal flashcards, with audio, slow playback, and progress saved to your account.**

---

## The problem
Classroom vocabulary sits in spreadsheets and notebooks. Learners re-read long lists, can't hear how words sound, and have no simple way to revise only what they haven't mastered yet.

## The solution
My French Study Buddy turns each lesson into a deck of cards. Learners swipe through one card at a time, hear the word, and move on. Progress follows them across devices.

## Key features
- **Lesson-by-lesson decks**, one card at a time, with everything visible at a glance
- **Swipe or tap** to mark a card red (done for now)
- **Delete** a card for good. It stays deleted after reload
- **Reload all cards** for revision, without bringing back deleted cards
- **Listen 🔊 or Slow 🐢**, so learners hear the word at normal or 60% speed
- **Easy pronunciation, IPA and usage notes** on every card
- **Google sign-in and cloud sync** via Firebase Firestore
- **Dark, mobile-first interface**
- **Test mode** (coming next)

## What makes it different
- **Built from real course material.** Lesson sheets become decks automatically, so teachers and learners keep one source of truth.
- **Pronunciation for learners who are not phonetics experts.** Each word has an easy English-style guide next to the IPA.
- **Each workbook is a book.** Content scales from one course to many.
- **Progress that respects the learner's choices.** Deleting a card is permanent by design, so learners only revise what they want to see.

## Why it helps
- Spend study time on words that are still unfamiliar
- Hear every word at a speed that suits the learner
- Revise a whole lesson in minutes
- Study on any device with the same progress

## Tech stack
React · TypeScript · Vite · Firebase Auth · Cloud Firestore · Vercel

## Quick start
```bash
cd web
npm install
npm run dev
```
Without Firebase keys, the app runs in local mode, saving progress in the browser.
For full setup (Firebase, rules, Vercel deployment), see [`web/README.md`](web/README.md).

## Project structure
```
web/                  React app (Vite + TypeScript)
  src/data/alf1.json  Lesson content from ALF-1
  firestore.rules    Per-user security rules
audio/                Native recordings (optional, e.g. la_france.ogg)
ALF-1_Lesson_Notes.xlsm  Source lesson workbook
```

## Roadmap
- [ ] Test mode with right/wrong feedback
- [ ] Multiple books and levels
- [ ] Native audio recordings for every word
- [ ] Spaced-repetition scheduling

## License
All rights reserved. Contact the author before reuse.
