# ALF-1 French Cards (web app)

React + Vite + TypeScript. Google login and progress saved in Firestore. Deploy on Vercel.

## Run locally
```
cd web
npm install
npm run dev
```
Without Firebase keys the app still works: it asks for no login and saves progress in this browser only.

## Card behaviour
- Pick a lesson, then study one card at a time (full details shown automatically).
- Swipe or tap **left** or **right** (or the ◀ / ▶ buttons): card goes **red** (done for now).
- Tap **🗑 Delete**: card is removed for good. It stays removed after reload.
- **↻ Reload all cards** brings back the red cards for revision. Deleted cards stay deleted.
- **Restore deleted** brings back deleted cards.
- 🔊 plays the French; 🐢 plays it slower.
- **Test** is a placeholder for now.

## Adding the Excel content again
The cards come from `src/data/alf1.json`, made from `ALF-1_Lesson_Notes.xlsm` (Pronunciation Guide skipped).
Each workbook is a book; each sheet is a lesson.

## Firebase setup (once)
1. Go to https://console.firebase.google.com, create a project.
2. Build > Authentication > Sign-in method > enable **Google**.
3. Build > Firestore Database > Create database.
4. Project settings > Your apps > Web app > copy the config values.
5. Copy `.env.example` to `.env.local` and fill in the values.
6. Put the security rules from `firestore.rules` into Firestore > Rules, then Publish.

## Deploy on Vercel
1. Import this repository in Vercel. Set **Root Directory** to `web`. Framework: Vite.
2. Add the six `VITE_FIREBASE_*` variables from `.env.local` under Environment Variables.
3. Deploy. Then in Firebase > Authentication > Settings > Authorized domains, add your Vercel domain (e.g. `your-app.vercel.app`), otherwise Google login will be blocked.
