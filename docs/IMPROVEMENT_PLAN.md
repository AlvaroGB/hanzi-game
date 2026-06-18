# Hanzi Samurai — Improvement Plan (June 2026)

Scope decisions baked in: target is **HSK 1–3** (the 12 HSK-4 entries are test data),
battle cries are **deprecated and will be removed**, and **high-quality TTS is an
acceptable fallback** wherever no ElevenLabs recording exists.

## Where we are

- 2,659 vocab entries with strong metadata; 5,192 example sentences (92% vocab coverage).
- 17 exercise modes wired into a six-skill SRS — but `production` is only ever
  multiple-choice, listening stops at word level, and there is **no connected text**.
- Best unused assets: example sentences as a corpus (only used one-at-a-time),
  WORD_BREAKDOWN networks, separable verbs (never imported by a drill),
  TOPIC_DEFS, grammar pattern data, ErrorPatternEngine confusion pairs.

## Phase 0 — Cleanup & data hygiene (half a day)

1. **Remove battle-cry remnants.** No MP3s or manifest entries remain; delete the
   `'cries'` vocab tab and audio category in `src/HanziSamurai.jsx` (~lines 237, 418,
   1057) and the Battle Cries section of `public/audio/AUDIO_LOG.md`.
2. **Filter HSK 4 out of the live app.** Either delete the 12 test entries from
   `hsk-vocabulary.json` or filter `hsk <= 3` in `vocabData.js` at load.
3. **TTS fallback audit.** The Web Speech fallback already exists; verify voice
   selection picks the best available `zh-CN` voice per platform and falls back
   gracefully. This makes audio coverage a non-blocker for everything below.

## Phase 1 — Shared sentence infrastructure (the enabler, ~2–3 days)

Everything later (reader, Sentence Forge, dictation) needs the same three pieces:

1. **`segmentSentence(zh)`** — greedy longest-match tokenizer against
   `HANZI_TO_IDS`, returning word tiles with vocab IDs; handles punctuation,
   names, and out-of-vocab characters explicitly. Lives in `src/utils/`.
2. **Computed sentence difficulty.** A build-time script annotates every sentence:
   `level = max(HSK of constituent words)`, plus an out-of-vocab flag. At runtime,
   per-player **readability** = share of the sentence's words with
   `reading.repetitions > 0`. No manual difficulty tagging needed.
3. **Multi-word exposure credit.** When a sentence exercise is answered correctly,
   give a small passive-exposure nudge (not a full review) to every *known* word in
   it. One sentence now reinforces 5–8 words instead of 1.

## Phase 2 — Connected text: “Tales” graded reader (centerpiece, ~1–2 weeks)

### Content model
- New data file (e.g. `src/stories.json`): each story =
  `{ id, title, hsk, topic, sentences: [{ zh, py, en, speaker? }], newWords: [vocabIds], questions: [{ q, options, answerIndex }] }`.
- **Micro-dialogues and micro-stories, 4–10 lines**, composed strictly from HSK 1–3
  vocab plus a tiny whitelist of glue tokens (names like 小明, punctuation).
- **Starter corpus: ~30 stories** — 15× HSK 1, 10× HSK 2, 5× HSK 3 — tagged with
  existing TOPIC_DEFS topics so they slot into thematic browsing.

### Authoring pipeline (this is what keeps quality high)
- A new authoring skill modeled on the existing `example-sentences` skill
  (difficulty rules, pinyin format, translation craft).
- `scripts/validate-stories.mjs`: segments every line with `segmentSentence`,
  **fails the build** if any word is out-of-vocab or above the story's declared
  HSK level, and lint-checks pinyin formatting. Stories are cheap to write with
  AI assistance *because* validation is mechanical.

### Reader UX
- New “Tales” entry on the main menu, separate from the Smart Mix session.
- Story list shows lock state from per-player readability: a story unlocks at
  **≥95% known words**; each story may introduce **1–3 flagged new words**
  (classic i+1 comprehensible input). Locked stories show “Learn 4 more words to
  unlock” — a new retention driver for the core SRS loop.
- Reading view: line-by-line reveal; tap any word for a gloss popup (english +
  pinyin + WORD_BREAKDOWN components); per-line audio (recorded if available,
  else TTS); optional full-story listen-through.
- Finish flow: 2–4 multiple-choice comprehension questions → feed `reading` /
  `production` SRS skills; all known words receive exposure credit (Phase 1.3);
  flagged new words get an “Add to deck” prompt (reuses WordDiscovery pattern).
- **Listen-only replay** of completed stories doubles as sentence-level listening
  practice at zero extra content cost.

### Audio
- Launch with TTS per line. Progressively generate ElevenLabs audio for the
  starter corpus via the existing `generate-sentence-audio.mjs` pipeline
  (30 stories × ~7 lines ≈ 200 clips — small batch).

## Phase 3 — Generative production drills (~1 week, parallelizable)

1. **Sentence Forge (tile scramble).** English prompt → reassemble the shuffled
   word tiles of a sentence. Uses Phase 1 segmentation; trains real word order;
   registers as a `production` bonus batch + focused session. Bonus synergy:
   lines from a just-finished Tale feed Forge for recycling.
2. **Tone Painter.** Show hanzi → player taps the tone (1–4/neutral) per syllable
   → hear the recorded word as confirmation. First *productive* phonetics drill;
   needs zero new data.
3. **Separable Verb Splitter.** `separableVerbs.js` (33 verbs, never used) →
   “where does 了 go?” tile/MC drill, registered as a production bonus batch.
4. **Particle Slot.** Reuse the CollocationCard UI with particle data
   (了/过/的/得/地/吧/吗) — small build, big learner pain point.

## Phase 4 — Sentence-level listening (~3–4 days after Phase 3)

- **Dictation Dojo:** hear a line (recorded or TTS) → assemble the word tiles in
  the order heard. Reuses the Forge board with an audio prompt instead of an
  English one. Eligibility: all words in the sentence known.
- Background task: progressively generate HSK 2–3 sentence audio for the most
  frequently served sentences (script + skill already exist).

## Phase 5 — Personalization & social (later)

- **Nemesis sessions:** a focused session built entirely from the player's own
  ErrorPatternEngine confusion pairs (currently only charDisc uses them).
- **Topic Sprints:** timed themed runs from TOPIC_DEFS (43 topics, unused).
- **Teacher loop:** assign Tales/Sprints to a class; story completion surfaces in
  TeacherDashboard analytics.

## Explicitly out of scope

- Boss/combat modes (battle cries removed; revisit gamification later on its own merits).
- Speaking/speech-recognition skill (interesting, but defer until the production
  drills above prove out).
- HSK 4+ content and Spanish translation completion.

## Sequencing summary

| Order | Item | Why first |
|---|---|---|
| 0 | Cleanup (cries, HSK-4 filter) | Trivial, removes dead weight |
| 1 | Segmentation + computed difficulty + exposure credit | Unblocks every sentence feature |
| 2 | **Tales reader + authoring pipeline + 30 stories** | Biggest differentiator; creates the i+1 loop |
| 3 | Sentence Forge → Tone Painter → Separable/Particle drills | Fixes the “production is never generative” gap |
| 4 | Dictation Dojo | Cheap once Forge exists; fixes listening ceiling |
| 5 | Nemesis / Sprints / Teacher | Polish & retention |
