# 汉字侠 — Hanzi Samurai

A Chinese vocabulary trainer for HSK 1–3. Learn through guided word introduction, spaced repetition, pronunciation practice, and sentence work with recorded native audio.

**Live:** [hanzisamurai.com](https://hanzisamurai.com) (or your Vercel deployment)

---

## Features

### 🔮 Study
Spaced-repetition sessions (SM-2) with a **Smart Mix** of drill types:
- Recall, Read, Listen, Use, Pronounce, Write
- Measure Word drills, Antonym drills
- Sentence Cloze (fill in the blank)
- Grammar pattern cards
- Guided new-word introductions woven into the study flow

### 📝 Sentence Builder
Sentence-level practice using words you've already learned. Fill blanks, arrange word tiles, pick correct translations, and study grammar patterns in context.

### 🧠 Mind Map
Browse all 2,449 vocabulary entries (HSK 1–3). Tap any word to see pinyin, example sentences, audio pronunciation, word breakdowns, grammar links, and your SRS mastery level.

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
    wordBreakdown.js    # Character decomposition (radicals, strokes)
    measureWords.js     # Measure word (量词) database
    hskGrammar.js       # Grammar pattern definitions
    particleGrammar.js  # Particle explanations and examples
    prepositionGrammar.js # Preposition explanations and examples
    ...
  utils/
    srs.js              # SM-2 spaced repetition (6-skill per word)
    saveLoad.js         # localStorage + Firebase sync, save versioning
    phoneticPairs.js    # Tone/sandhi/confusion drill helpers
    streak.js           # Daily streak and goal tracking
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

`audio:check` verifies that every vocabulary item and supporting audio clip resolves to a real recording and flags suspiciously tiny clips. `audio:repair` regenerates missing/bad files through ElevenLabs and normalizes the repaired outputs with `ffmpeg`.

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
