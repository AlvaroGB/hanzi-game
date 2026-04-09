# 汉字侠 — Hanzi Samurai

A Chinese character learning game for HSK 1–3. Learn vocabulary through a side-scrolling combat adventure, Anki-style flashcards, and sentence building with recorded native audio.

**Live:** [hanzisamurai.com](https://hanzisamurai.com) (or your Vercel deployment)

---

## Features

### ⚔️ Journey
Side-scrolling combat stages that introduce new vocabulary naturally. Collect scrolls to learn words, break enemy shields by tapping the matching skill (or saying it aloud with voice recognition), and collect enemy battle cries as example sentences.

### 🔮 Visions
Spaced-repetition flashcards (SM-2) with a **Smart Mix** of drill types:
- Active Recall, Recognition, Listening
- Measure Word drills, Antonym drills
- Sentence Cloze (fill in the blank)
- Grammar pattern cards

Unlocks after studying 15+ words.

### ⚒️ Forge
Sentence construction practice using words you've already learned. Fill blanks, arrange word tiles, pick correct translations, and study grammar patterns. Unlocks after studying 50+ words.

### 📖 Library
Browse all 2,449 vocabulary entries (HSK 1–3). Tap any word to see pinyin, example sentences, audio pronunciation, word breakdowns, and your SRS mastery level. Separate tab for collected battle cries.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 + Vite + Tailwind CSS v4 |
| PWA | `vite-plugin-pwa` (standalone mode, offline audio cache) |
| Audio | Pre-recorded Mandarin MP3 assets served from `public/audio/` |
| Auth + Sync | Firebase Authentication + Firestore |
| SRS | Custom SM-2 implementation (`src/utils/srs.js`) |
| Vocabulary | 2,449 HSK 1–3 entries (`src/hsk-vocabulary.json`) |

---

## Setup

### Prerequisites
- Node.js 18+
- A [Firebase](https://console.firebase.google.com/) project (Authentication + Firestore)
- An [ElevenLabs](https://elevenlabs.io/) API key (for automated recording generation/repair)

### Local Development

```bash
npm install
npm run dev
```

Create a `.env.local` file with the environment variables listed below.

### Production Deployment (Vercel)

1. Connect the repo to Vercel
2. Add the environment variables in the Vercel dashboard
3. Deploy

---

## Environment Variables

### Client-side (Vite — prefix with `VITE_`)

Required for Firebase auth and cloud save sync:

| Variable | Description |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase project API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | e.g. `your-project.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | e.g. `your-project.appspot.com` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |

### Server-side (Vercel Functions — no prefix)

| Variable | Required | Description |
|---|---|---|
| `ELEVENLABS_API_KEY` | No | ElevenLabs API key used by `audio:repair` / `generate-audio` to create missing recordings. |
| `GAME_PASSWORD` | No | If set, all API requests must include `x-game-password: <value>` header. Protects against unauthorized API usage. |

---

## Project Structure

```
src/
  HanziSamurai.jsx      # Main component (~14k lines) — all game logic + UI
  App.jsx               # Root wrapper
  ErrorBoundary.jsx     # Error boundary with recovery
  firebase.js           # Firebase auth + Firestore setup
  hsk-vocabulary.json   # 2,449 HSK 1–3 vocabulary entries
  example-sentences.json
  constants/
    vocabData.js        # Lookup maps built from vocabulary
    gameConfig.js       # Stage/enemy balance
    sentenceForge.js    # Sentence exercise generation
    wordBreakdown.js    # Character decomposition (radicals, strokes)
    measureWords.js     # Measure word (量词) database
    hskGrammar.js       # Grammar pattern definitions
    ...
  utils/
    srs.js              # SM-2 spaced repetition (3-skill per word)
    saveLoad.js         # localStorage + Firebase sync, save versioning
    stageGeneration.js  # Procedural stage/enemy generation
api/
scripts/
  ensure-audio.mjs      # Verifies audio coverage, repairs/normalizes when requested
  generate-audio.mjs    # Generates hashed MP3 files for all vocabulary
  _verify.mjs           # Validates vocabulary JSON consistency
  _check_dupes.mjs      # Checks for duplicate translations
```

## Audio Safety

```bash
npm run audio:check
npm run audio:repair
```

`audio:check` verifies that every gameplay word and battle cry resolves to a real recording and flags suspiciously tiny clips. `audio:repair` regenerates missing/bad files through ElevenLabs and normalizes the repaired outputs with `ffmpeg`.

---

## Scripts

```bash
npm run dev            # Start dev server (Vite, port 5173)
npm run build          # Production build
npm run lint           # ESLint
npm run generate-audio # Generate audio files from vocabulary (needs ElevenLabs key)
npm run convert-vocab  # Convert raw HSK vocab to game format
```

---

## Save System

Progress is saved to `localStorage` automatically and synced to Firestore when signed in. Save format is versioned (currently v7) with migration layers for backward compatibility. Guest users keep progress in `localStorage` only.
