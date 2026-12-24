# 🇫🇷 My French Study Buddy

**Turn French lesson notes into swipeable flashcards, then bring each word back just before you forget it.**

---

## The problem
Classroom vocabulary sits in spreadsheets and notebooks. Learners re-read long lists, can't hear how words sound, and have no simple way to revise only what they haven't mastered yet.

## The solution
My French Study Buddy turns each lesson into a deck of cards. Learners swipe through one card at a time, hear the word, and move on. Finished lessons and books step aside, and progress follows them across devices.

## Key features
- **Bookshelf → lessons → cards.** Each workbook is a book, each sheet is a lesson
- **One card at a time** with easy pronunciation and usage notes shown together
- **Spaced Repetition 🧠.** Every word you learn comes back on a smart schedule: the same day, then 1 day later, then 2, 4, 8 days and so on, each gap counted from your last review. Words you are about to forget come first. Missed days get their own button, marked overdue, so nothing slips away
- **Revise on demand.** Reload read cards per lesson, or reset a lesson or everything
- **Read or delete.** Swipe, tap, or use ← / → / Enter to mark a card read. Delete removes it for good
- **Listen 🔊 or Slow 🐢** at normal or 60% speed
- **Lesson and book completion.** Finished items move to a Completed view and can be reopened
- **Google sign-in and cloud sync** via Firebase
- **Dark, keyboard-friendly interface** that fits a laptop screen
- **Test mode** (coming next)

## What makes it different
- **Built from real course material.** Lesson sheets become decks automatically.
- **Pronunciation for non-specialists.** Every word has an easy English-style guide and native audio.
- **Remembers for you.** Spaced Repetition plans every review automatically, so learners never have to decide what to revise next.
- **Grows with your material.** Drop in a new book, lesson or card and it joins the schedule by default. No setup needed.
- **Learner-controlled focus.** Deleting a card is permanent, so learners only revise what they choose to keep.

## Tech stack
React · TypeScript · Vite · Firebase Auth · Cloud Firestore · Vercel

## Project structure
```
src/                 App code (components, progress, speech, data)
src/data/            Book content: one JSON file per book (each is picked up automatically)
src/spaced.ts        Spaced Repetition schedule
ADDING_A_BOOK.md     Step-by-step guide for adding a book
public/              Static files served by the app
firestore.rules      Per-user database security rules
ALF-1_Lesson_Notes.xlsm  Source workbook
```

## Run locally
```bash
npm install
npm run dev
```
Without Firebase keys, the app runs in local mode and saves progress in the browser only.

## Firebase setup (once)
1. Create a project at https://console.firebase.google.com.
2. **Authentication → Sign-in method:** enable **Google**.
3. **Firestore Database:** create a database, then paste the contents of `firestore.rules` into **Rules** and publish.
4. **Project settings → Your apps → Web app:** copy the config values.
5. Copy `.env.example` to `.env` and fill in the six `VITE_FIREBASE_*` values.

## Deploy on Vercel
1. Import this repository. Leave **Root Directory** as the default (the repository root). Framework: **Vite**.
2. Add the six `VITE_FIREBASE_*` variables under **Settings → Environment Variables**.
3. Deploy.
4. In Firebase, **Authentication → Settings → Authorized domains**, add your Vercel domain. Without it, Google sign-in is blocked.

## Roadmap
- [ ] Test mode with right/wrong feedback
- [ ] More books and levels
- [ ] Native audio recordings for every word
- [x] Spaced-repetition scheduling

## License
All rights reserved. Contact the author before reuse.
