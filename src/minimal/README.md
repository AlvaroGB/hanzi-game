# Minimal UI — Apple-style prototype

A parallel reimagining of DuōMiàn's surface in a calm, Apple-system
aesthetic. Lives entirely in `src/minimal/`; the live app at `/` is
untouched.

**Branch:** `ui-minimal-apple` (off `dev`)
**Mount:** open `/?ui=minimal` while the dev server is running.
Anything else still renders the existing legacy tree.

The prototype reads and writes the **same** localStorage / Firestore save
that the live app uses — `srsMap`, daily progress, streak — so progress
is shared either direction. It does not migrate or wipe anything.

## Surfaces (nav)

Knowledge order in the sidebar: **Sounds · Characters · Meanings · Grammar rules**.

| Tab | What |
| --- | --- |
| **Today** | Daily progress ring, due-cards count, streak, six-skill mastery list, **Notifications** (a persistent, clickable log of drill/tale unlocks and streak milestones — tap one to jump to the unlocked item, wherever it lives), Practice menu (Smart Mix · **Weak words** when any are struggling · Listening / Reading / Phonetics drills · Library), Overall-mastery footer. Path can surface **Character map** and **Sounds** when relevant. |
| **Sounds** | First-class ear lab. Sound Map of tones, initials, finals, tone-pair contours + mastery colours; Train opens focused Tone Gym; Start Tone Gym for curriculum mix; reinforce suggestions rail. Pure sound — no vocab required. Full syllable chart opt-in. |
| **Characters** | Frequency-ordered grid of all ~923 unique HSK 1–3 glyphs (pinyin on each tile). **Click opens detail; right-click (hold on mobile) reviews** a glyph between exposed (yellow) and learning (blue). **Learned (green)** is earned only when a standalone character meaning reaches SRS mastery. **Interconnected with drills:** writing-track modes (stroke order, radicals, pick character, component build) and char-focused modes (look-alikes, char meaning) promote glyphs to Learning via `creditCharsFromGrade` in `rateWord`. Single-char word SRS derives the green state. Manual review marks never write SRS. Detail sheet: compact structural **Parts** (IDS, capped); **Study this meaning** only when the glyph is a standalone bank entry (`singleIds`) — otherwise study a related compound from the list. Ledger: `charLedger.js` / `hanzi_char_ledger`. |
| **Meanings** | Searchable list of every HSK 1–3 word (2,482 entries). HSK-level filter pills **plus a status filter**, mastery dot per row. Desktop master/detail; mobile bottom sheet. Detail shows per-skill SRS and **"Study this word"**. |
| **Grammar rules** | Progressive HSK 1–3 pattern inventory (`hskGrammar.js`). Unlocks by meanings studied; list + detail with pattern, tip, and spoken examples. |
| **Tales** | 15 short Chinese dialogues. HSK filter, responsive grid of story cards. Reader has speaker labels per line, tappable hanzi (audio), pinyin toggle, **Unknown chars** toggle (underlines glyphs not yet Learned on the Characters map — opt-in, does not gate unlocks), tap-to-reveal English, and an optional "new words" footer. **Read-progress** is tracked locally — a Mark-as-read toggle, a green check on finished cards, and an "N of 15 read" header. |
| **Tea House** | Chat with Yun (云) via the live app's `/api/chat` endpoint, posting a `vocabContext` built from the learner's SRS map. iMessage-style bubbles with hanzi/pinyin/english toggles and `newWords` chips. Falls back gracefully when the backend is unreachable. |
| **Progress** | Four headline tiles, character-map snapshot (learned / learning / % of text), a 12-week heatmap, **HSK 1/2/3 breakdown cards**, and per-skill mastery bars. Desktop renders the top row as a two-column grid. |

Plus modal surfaces: **Onboarding** (a spoken first word → Start with a word
or Start with tones; HSK 1 is silent),
**Settings** (Account / Google sign-in · HSK toggles · daily goal ·
**session length** · theme · clear progress), and a desktop-only
**⌘K command palette** (quick actions + vocab search, with the matched
substring **highlighted** in results).

## Study (drill engine)

All six skills have card prototypes. Pool is **due-first** then fresh,
70/30, with the most-overdue cards leading after a light shuffle.

| Mode | What the user does | UI |
| --- | --- | --- |
| **Recall** | Sees a hanzi, recalls the meaning. Tap to play audio. | Large hanzi → reveal pinyin + meaning + sample. |
| **Reading** | Sees a sentence with the target word tinted. | Sentence card → reveal pinyin + meaning + full translation. |
| **Listening** | Hears the audio (auto-plays) before seeing anything. | Big speaker → optional ½× slow → reveal hanzi + meaning. |
| **Phonetics** | Hears the audio, picks the correct pinyin from two tone variants. | Speaker + two-option tile UI; auto-grades on tap, no separate Show-answer. |
| **Writing** | Watches stroke-order animation, optionally traces (touch). | hanzi-writer canvas (220×220) in writing-skill pink. |
| **Production** | Sees the English meaning, **speaks** the Chinese. | Mic button + Web SpeechRecognition (zh-CN); loose-match auto-grades. |

After the show-answer reveal, the standard **Again / Hard / Good / Easy**
row writes through `updateSrsSkill` and bumps daily progress + heatmap.
Phonetics and Production grade themselves.

**Smart Mix** (default) interleaves the six modes ~30/20/16/14/10/10
over a session whose length is configurable in Settings (8 / 12 / 20
cards, default 12). Three focused variants narrow the pool instead:
**single-skill drills** (Practice menu) lock every card to one mode;
**Weak meanings** restricts to struggling meanings (`isStruggling`); and
**Study this word** (from a Library word) runs one word across its
renderable skills. Each drops words a mode can't render.

A **Results** screen at the end shows ✓, first-try %, and a per-skill
tally of what just ran.

Keyboard (desktop only): **Space** reveals, **1–4** rates,
**R** replays audio, **Esc** exits.

## Files

```
minimal/
├── README.md                — this file
├── tokens.css               — design system: palette, typography, layout,
│                              all keyframes (mn-fade-up, mn-page-in,
│                              mn-pulse, mn-typing), sidebar / split / grid
├── MinimalApp.jsx           — shell: routing, sidebar (desktop) / tab bar
│                              (mobile), keyed page-transition wrapper,
│                              ⌘K listener, Settings modal mount
├── useViewport.js           — matchMedia hook, breakpoint 900px
├── data.js                  — SKILLS list (incl. hanzi glyphs),
│                              loadSnapshot(), dueCount(), weakIds()/
│                              weakCount(), session-length + daily-goal
│                              getters, rateWord() (writes through to the
│                              live save store)
├── audio.js                 — speak() — tries /audio/manifest.json, falls
│                              back to Web Speech (zh-CN)
├── pinyinTone.js            — tone parser + swap util (Phonetics card)
├── Home.jsx                 — Today screen
├── Library.jsx              — list + master/detail or bottom sheet
├── Tales.jsx                — list + reader
├── TeaHouse.jsx             — chat UI + /api/chat client
├── Stats.jsx                — Progress dashboard
├── Study.jsx                — orchestrator + Recall / Reading / Listening /
│                              Phonetics cards + Results screen; pool
│                              selection incl. focus-skill, weak-only, and
│                              single-word modes
├── WritingCard.jsx          — hanzi-writer-backed Writing card
├── ProductionCard.jsx       — Web Speech-backed Production card
├── CommandPalette.jsx       — ⌘K spotlight (actions + vocab search + match
│                              highlight)
├── Settings.jsx             — account · HSK · daily goal · session length ·
│                              theme · clear progress
└── Onboarding.jsx           — 3-step first-run flow
```

## Mobile vs Desktop

The viewport hook flips at `(min-width: 900px)`. The layout pieces that
diverge:

- **Nav**: bottom tab bar (mobile) ↔ left sidebar with `字 Hanzi` brand and
  pinned Settings (desktop, with a ⌘K Quick-find row up top).
- **Home**: stacked sections (mobile) ↔ two-column grid with hero +
  notifications log on the left, skills + practice on the right.
- **Library**: list → bottom sheet on tap (mobile) ↔ master/detail
  split-pane, first row default-selected (desktop).
- **Stats**: stacked (mobile) ↔ headline tiles + heatmap side-by-side
  (desktop), HSK breakdown as a 3-column grid.
- **Settings**: iOS bottom sheet (mobile) ↔ centered modal card (desktop).
- **Onboarding**: edge-to-edge (mobile) ↔ centered card column (desktop).
- **Study**: card capped at ~720px wide, footer shows `<kbd>` shortcut
  hints (desktop only).
- **Hover affordances**: lift on CTA, lighter pill, row tint — desktop
  only.

## Design tokens

Light is the default; `@media (prefers-color-scheme: dark)` flips the
palette. All colours go through `color-mix(in oklab, …)` so tints stay
perceptually flat across modes.

- **Surfaces**: `--mn-bg`, `--mn-surface`, `--mn-surface-2`
- **Text**: `--mn-text`, `--mn-text-2`, `--mn-text-3` (descending contrast)
- **Tint** (system blue equivalent): `--mn-tint`
- **State**: `--mn-success`, `--mn-warn`, `--mn-danger`
- **Skill accents**: `--mn-skill-{recall,reading,listening,production,phonetics,writing}`
- **Radii**: 8 / 12 / 18 / 28
- **Shadows**: 1 / 2 / 3 (soft, no glow)

Typography stack: `-apple-system` for UI, `PingFang SC` for hanzi,
`ui-monospace` (`SF Mono`) for pinyin.

## Data model

Reads `src/hsk-vocabulary.json` (2,659 entries total → 2,482 after the
HSK 1–3 scope filter) and `src/example-sentences.json`. Stories live in
`src/stories.json`.

State comes from:

- `localStorage.hanziSamurai_save` — the live app's save (`srsMap`,
  `stats`, `hskLevels`). We round-trip via `loadGame()` / `saveGame()`.
- `localStorage.hanziSamurai_streak` — streak counter (`utils/streak.js`).
- `localStorage.hanziSamurai_daily_words` — today's word count.
- `localStorage.hanziSamurai_studyActivity` — heatmap (date → count).
- `localStorage.hanziSamurai_daily` — today's studied minutes.
- `localStorage.hanzi_daily_word_goal` — added by Settings (5–100).
- `localStorage.hanzi_session_length` — cards per session (8/12/20).
- `localStorage.hanzi_theme` — auto / light / dark override.
- `localStorage.hanzi_tales_read` — set of finished story ids.

SRS updates use the live app's `updateSrsSkill` from `utils/srs.js`, so
ratings here advance the same SM-2 schedule the live UI sees.

## Accessibility

- All interactive elements get a `:focus-visible` ring (2 px tint, 2 px
  offset; rounded variants for circular buttons).
- Nav items have `role="tab"` + `aria-selected` + `aria-label`; the hanzi
  glyph icons are `aria-hidden`.
- Mobile tab bar has `aria-label="Primary navigation"`.
- `@media (prefers-reduced-motion: reduce)` disables the entrance/page
  animations and collapses transitions to near-instant; the typing-dots
  loader degrades to a movement-free opacity pulse.

## Known limits

- **Tea House** depends on the deployment's `DEEPSEEK_API_KEY` env var;
  locally it surfaces a friendly error banner.
- **Production** requires a browser with Web SpeechRecognition + zh-CN
  voice — works in Chrome, partial in Edge / Safari. Fallback path lets
  the user self-rate.
- **Cloud sync** needs Firebase configured (`VITE_FIREBASE_*` env). Sign in
  with Google from Settings → Account; on sign-in the cloud save is pulled
  and the newer of cloud/local wins (cloud blob is dropped into localStorage
  and `loadGame()` migrates it on reload). Signed out, everything still works
  fully local.
- Vocab is filtered to **HSK 1–3** at import time; HSK 0/4+ entries are
  hidden from Library, ⌘K and study pools.
