---
name: audio-generation
description: "How to generate Chinese TTS pronunciation audio for Hanzi Samurai vocabulary and sentences using Grok (xAI TTS), the audio manifest, voice selection, and the Web Speech API fallback. Use this skill whenever adding new vocabulary words that need audio, fixing bad-sounding pronunciations, regenerating audio files, updating the audio manifest, or working with the generate-*-audio.mjs scripts. Also use when discussing voice selection, audio quality, or the Web Speech API fallback system."
---

# Audio Generation for Hanzi Samurai

## What this skill covers

The game uses TTS to pronounce Chinese for learners. There are two delivery modes:

- **Pre-generated MP3s** for *stable* content — vocabulary words and Tale lines —
  baked into static files shipped with the app and resolved via a manifest.
- **On-demand synthesis** for *in-flux* content — example sentences and Yun's
  free-form chat lines — synthesized live through `/api/tts` and cached per
  session (see "Sentence & chat audio" below).

When pre-generated audio isn't available for a word, the game falls back to the
browser's Web Speech API. **TTS fallback is acceptable** anywhere there's no
recorded clip — never block a build on missing word/reading audio.

## Provider: Grok (xAI TTS) — primary

All current recording is done with **Grok / xAI TTS**:

- **Endpoint**: `https://api.x.ai/v1/tts` (POST)
- **Auth**: `XAI_API_KEY` (Vercel env in prod; `.env` for local scripts)
- **Request body**: `{ text, voice_id, language: 'zh', speed }`
- **Response**: raw MP3 bytes (`Buffer.from(await resp.arrayBuffer())`)

The serverless synthesis helper is `api/_ai/tts.js` (`synthesizeYun`), behind the
consolidated `api/ai.js` dispatcher (Vercel Hobby's 12-function cap — see the
`api-function-budget` skill). The working build-time pipeline to copy from is
`scripts/generate-tale-audio.mjs` — it shows the canonical Grok call, the
`md5(text)`-keyed file naming, the manifest write, and the rate-limit pattern.

> **ElevenLabs is legacy.** The original word audio in `public/audio/words/` was
> generated with ElevenLabs and still ships. Treat ElevenLabs as a reference/
> alternate provider only — see "Legacy: ElevenLabs" at the end. New and
> re-recorded audio uses Grok.

### Minimal Grok synthesis call

```js
const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
async function synth(text, voiceId, apiKey, speed = 1.0) {
  const resp = await fetch(XAI_TTS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice_id: voiceId, language: 'zh', speed }),
  });
  if (!resp.ok) throw new Error(`xAI TTS ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
  return Buffer.from(await resp.arrayBuffer());
}
```

`speed` is clamped server-side to `0.7–1.5`. Text is capped (~2000 chars) — fine
for words and sentences.

## Voice roster

The allow-list lives in `api/_ai/tts.js` (`VOICES`); the client picks from it in
`src/minimal/audio.js`. A requested voice not in the list silently falls back to
the default rather than erroring the whole synthesis. Discover voices via
`GET https://api.x.ai/v1/tts/voices`.

| Voice ID | Name | Type | Used for |
|----------|------|------|----------|
| `eve` | eve | Multilingual | Yun's chat default historically; multilingual set |
| `ara` | ara | Multilingual | multilingual set |
| `rex` | rex | Multilingual | multilingual set |
| `sal` | sal | Multilingual | multilingual set |
| `leo` | leo | Multilingual | multilingual set |
| `jpi39icg` | **Jian** | Native zh-CN, male (young) | listening-drill sentences |
| `d18jlf6v` | **Hao** | Native zh-CN, female (young) | listening-drill sentences |
| `33g9t0jl` | **Xia** | Native zh-CN, female (mid-age) | **default / Yun voice**, listening-drill sentences |

**Selection rules:**

- **Default / Yun / unknown-request fallback → `33g9t0jl` (Xia).** This is
  `DEFAULT_VOICE` in `api/_ai/tts.js`.
- **Listening / sentence drills → the three native zh-CN voices only**
  (`jpi39icg` Jian, `d18jlf6v` Hao, `33g9t0jl` Xia). Native speakers give the
  best pronunciation model for learners; the multilingual voices speaking
  Chinese are noticeably worse. The client hashes the sentence text to a stable
  index into this trio (`voiceForText` in `src/minimal/audio.js`) so a sentence
  always sounds the same on replay while the drill set as a whole has variety.
- **Multilingual voices (`eve, ara, rex, sal, leo`)** are included in the
  allow-list (the user decided to keep them) for chat/persona and any
  non-pronunciation-critical use — do **not** route pronunciation drills to them.
- **Word pronunciation audio**: prefer a native zh-CN voice for clarity. Rotate
  across the three natives for variety when regenerating a batch.

## Generation pipeline

The scripts live in `scripts/`:

- `generate-tale-audio.mjs` — Tale line audio (the canonical Grok pipeline).
- `generate-audio.mjs` — vocabulary word audio.
- `generate-sentence-audio.mjs` / `sentence-audio.mjs` — sentence audio (note:
  full sentences currently ship as *on-demand* Grok TTS, not prerecorded — see
  below — so only pre-bake when text is final).
- `ensure-audio.mjs` — run at build time (`npm run build`) to fill missing clips;
  must never fail the build on a missing word/reading (fallback is OK).
- `normalize-sentence-audio.mjs`, `audio-postprocess.mjs` — loudness/trim normalization.
- `audio-quality-suite.mjs`, `audit-audio-onsets.mjs`, `audit-audio-boundaries.mjs`
  — quality QA (see "Quality controls").

### Rate limiting & retries

Space requests by a small delay (the tale script uses `DELAY_MS = 250`). On
large batches you may hit 429s — back off and retry (the legacy word script waits
30s on 429). Keep batches modest and incremental.

### File naming and storage

Files are named by an MD5 hash of the key text (first 12 chars), avoiding
filesystem issues with Chinese characters and keeping cache invalidation simple:

```
public/audio/words/{md5(hanzi).slice(0,12)}.mp3        # words
public/audio/tales/{md5("voiceId::text").slice(0,12)}.mp3   # tale lines (keyed by voice+text)
```

For example, 你好 → `public/audio/words/5765fca15ee1.mp3`.

### Manifests

- **Words**: `public/audio/manifest.json` — `{ version, words: { "你好": "words/….mp3" }, … }`.
  The client (`src/minimal/audio.js` `speak()`) loads it once and resolves word
  audio; a word absent from the manifest falls back to Web Speech.
- **Tales**: `public/audio/tales-manifest.json` — `{ version, lines: { "voiceId::text": "tales/….mp3" } }`.

The manifest is the source of truth — if a clip exists on disk but isn't in the
manifest, the client won't find it. Re-running incrementally rebuilds manifest
entries without regenerating existing files.

## Sentence & chat audio (on-demand, NOT prerecorded)

**Full example sentences are synthesized live, not baked.** Sentence *text* is
still in flux (a content loop rewrites sentences for HSK fit), so prerecording
would constantly orphan clips. Instead:

- `src/minimal/audio.js` → `speakSentence(text)` → `speakYun(text)` → `POST /api/tts`
  (Grok), session-cached per `voice::rate::text`. This always works without any
  prerecord and never leaves stale audio behind on a sentence edit.
- This is the path the shipping **minimal UI** (`src/minimal/`, the default;
  `Study.jsx` listening/dictation drills) uses for every sentence. Rewritten or
  never-recorded sentences therefore speak via Grok automatically — they are not
  silent. No prerecord lookup gates sentence playback in the shipping UI.
- The legacy `src/systems/AudioSystem.js` `speakSentence()` (prerecord-only, no
  TTS fallback) is only reachable from the old `HanziSamurai.jsx` monolith
  (`?ui=legacy`). The default app never uses it.

When sentence text is finalized, sentences *can* be pre-baked with Grok (using
the native voice trio) for instant playback — until then, on-demand is correct.

### Pre-baking sentences with Grok (go-forward, incremental)

`scripts/generate-sentence-audio-grok.mjs` (npm: `audio:bake-sentences`) is the
**go-forward pre-bake provider for NEW stored sentence audio.** It is
incremental and non-destructive by design:

- It loads `src/example-sentences.json`, collects the unique `zh` strings, and
  **diffs them against `public/audio/manifest.json`'s `sentences` map.** It
  synthesizes **only** the sentences that are missing — anything already keyed in
  the manifest is skipped. Run it again after content-curator adds sentences and
  it picks up just the new ones. It is idempotent: a `zh` already in the manifest
  is never re-synthesized (use `--fix "zh"` to force one).
- **ElevenLabs is legacy-but-kept.** The original stored sentence clips
  (`scripts/generate-sentence-audio.mjs`, ElevenLabs) still ship and are left
  **byte-for-byte as-is** — their manifest keys are already present, so the Grok
  baker skips them. Do not mass-regenerate; only fill the gap and future adds.
- **Storage + manifest format are identical** to the ElevenLabs pipeline, so
  `ensure-audio.mjs`'s audit and the client lookup keep working unchanged:
  file `public/audio/sentences/<md5(zh).slice(0,12)>.mp3`, manifest
  `sentences["<zh>"] = "sentences/<hash>.mp3"`. The manifest is written back with
  the same 2-space formatting (all top-level keys preserved), so the git diff is
  pure additions.
- **Voice — rotate across the native trio, matching the client.** Each sentence
  is voiced with the exact voice the client's on-demand `voiceForText`
  (`src/minimal/audio.js`) would pick: a stable hash of the text into
  `[jpi39icg Jian, d18jlf6v Hao, 33g9t0jl Xia]`. This gives the stored bank
  per-sentence variety (a learning benefit — see "Selection rules") **and**
  guarantees a stored clip is indistinguishable from the same sentence
  synthesized live. The `voiceForText` hash is copied verbatim into the script;
  if you change it in one place, change it in the other. The Grok request body
  (`voice_id` / `language:'zh'` / clamped `speed`) mirrors `api/_ai/tts.js`
  exactly, so Yun's on-demand voice and the baked voice are the same engine.

```bash
# Report the diff (how many WOULD be baked) — no API calls, writes nothing:
node scripts/generate-sentence-audio-grok.mjs --dry-run

# Bake the whole backlog of missing sentences (and any future new ones):
XAI_API_KEY=xxx npm run audio:bake-sentences

# Smoke-test a handful first (resumable — re-run for the rest):
XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs --limit 20

# Force re-bake specific sentences (the only way to replace an existing clip):
XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs --fix "你好。,再见。"

# Optionally apply the shared speech post-process to the newly baked files:
XAI_API_KEY=xxx node scripts/generate-sentence-audio-grok.mjs --normalize
```

> **Runtime note:** the shipping minimal UI's `speakSentence` currently always
> synthesizes on-demand and does **not** read `manifest.sentences`, so baking
> fills the manifest (consumed by the `ensure-audio.mjs` audit and the legacy
> `?ui=legacy` prerecord path) without changing shipping playback. Wiring the
> client to prefer a stored clip when present is a separate, optional step —
> because the baked voice matches `voiceForText`, that wiring would be
> transparent to learners.

## Web Speech API fallback

Where no recorded clip exists (and for any `/api/tts` failure — offline, missing
endpoint in a local build, billing), playback falls back to the browser's
Web Speech API (`speechSynthesis`, zh-CN).

- For **single words/syllables** this is acceptable per project scope.
- For **connected sentences**, Web Speech mangles Mandarin badly — which is
  exactly why sentences route through Grok `/api/tts` first and only hit Web
  Speech as a last resort (`speakYun`'s `fallback`). Prefer the Grok path.
- The client pre-warms voices on first gesture (Safari populates `voices` async
  via `voiceschanged`).

Words currently on Web-Speech fallback are documented in
`public/audio/AUDIO_LOG.md`. Keep that inventory updated.

## Quality controls (keep these — do not skip)

These editorial/QA standards carry over regardless of provider:

- **Clarity over naturalness.** This is a learning tool: favor neutral, textbook
  pronunciation and a slightly slower delivery so learners hear each tone. Use a
  modest `speed` (e.g. `0.9`) for word audio. Resist making audio more
  "expressive."
- **Consistency.** A given word/sentence should sound the same on replay (the
  client's deterministic voice hash enforces this for sentences).
- **Tone QA.** Listen to generated audio, especially tone-3 + tone-3 sandhi
  combinations (e.g. 你好 should sound like ní hǎo). Re-generate with a different
  native voice if a clip is wrong.
- **Run the audio QA suite** after a batch: `audio-quality-suite.mjs` plus the
  onset/boundary audits (`audit-audio-onsets.mjs`, `audit-audio-boundaries.mjs`)
  to catch clipped starts, silence, and bad trims; normalize with
  `normalize-sentence-audio.mjs` / `audio-postprocess.mjs`.
- **Verify in preview, don't assume.** Confirm new clips actually play in the
  app before calling it done.

## Pre-baking words + readings with Grok (go-forward, incremental)

`scripts/generate-word-audio-grok.mjs` (npm: `audio:bake-words`) is the
**go-forward pre-bake provider for the WORD + READING bank** — the bank the
runtime actually reads from the manifest via `src/minimal/audio.js` `speak()`
(the speaker icon on vocab cards, incl. the multi-reading "New meaning" cards).
It is the word/reading counterpart to `generate-sentence-audio-grok.mjs` and
behaves the same way:

- **Incremental + idempotent.** It loads `src/hsk-vocabulary.json` (unique
  `hanzi`) and the shared collision map, diffs against `manifest.words` /
  `manifest.readings`, and synthesizes **only** entries missing from the
  manifest. Existing ElevenLabs (or previously-baked Grok) clips keep their
  manifest keys, so they are skipped and left byte-for-byte as-is. **No mass
  regen.** A file that exists on disk but is unmapped is re-mapped (not
  re-synthesized).
- **Identical storage + manifest keying** to the ElevenLabs pipeline, so
  `ensure-audio.mjs` and the client lookup are unchanged: word →
  `words/<md5(hanzi).slice(0,12)>.mp3` at `manifest.words["<hanzi>"]`; collision
  reading → `words/<md5(id).slice(0,12)>.mp3` at `manifest.readings["<id>"]`
  (id e.g. `着_touch`). Written back with 2-space formatting (all top-level keys
  preserved) so the git diff is pure additions.
- **CRITICAL — multi-pronunciation collisions.** The disambiguation map lives in
  `scripts/reading-overrides.mjs` (single source of truth, imported by BOTH the
  ElevenLabs and Grok bakers). `collision: true` entries (`着_touch` → zháo,
  `重_again` → chóng, `少_young` → shào, `地_de` → de, `干_dry` → gān, …) are
  synthesized from the **pinyin `ttsText`, not the hanzi**, so Grok produces the
  correct non-default reading. Non-collision overrides (`条` → tiáo, `血` → xiě,
  …) route their `ttsText` for the word clip too, so a newly-added word bakes
  with the right reading on the first pass (no separate fix step needed).
- **Voice — rotate across the native trio, matching the client.** Each entry is
  voiced with the exact voice `voiceForText` (`src/minimal/audio.js`) would pick:
  a stable hash into `[jpi39icg Jian, d18jlf6v Hao, 33g9t0jl Xia]`. Per-word
  variety, stable across re-bakes, consistent with the sentence baker, and all
  three are native zh-CN (the skill's clarity requirement). Xia is the fallback
  default, same as `api/_ai/tts.js`.
- **Normalization.** Words are post-processed (shared denoise/normalize) by
  default, matching the established word pipeline (`--no-normalize` to skip; a
  missing ffmpeg only warns, it doesn't abort the bake).

### When adding new vocabulary

1. Add the word(s) to `src/hsk-vocabulary.json` first (coordinate with
   content-curator on which words need audio).
2. See what would bake, then bake incrementally with Grok:
   ```bash
   node scripts/generate-word-audio-grok.mjs --dry-run   # report the diff
   XAI_API_KEY=xxx npm run audio:bake-words               # bake missing words + readings
   ```
3. Verify the manifest was updated (`public/audio/manifest.json`).
4. Run the QA suite and listen to the new clips (tone-3 pairs especially).
5. Test playback in preview.
6. Update `public/audio/AUDIO_LOG.md` and leave a one-line summary for qa-reviewer.

### When fixing bad pronunciations

Force re-bake specific hanzi or reading ids (the only way to replace an existing
clip), rotating is automatic per the hash; then listen to the result:

```bash
XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --fix "你好,着_touch"
```

This overwrites the existing file and updates the manifest. (The legacy
ElevenLabs equivalents — `generate-audio.mjs --fix` / `--fix-readings` — still
exist for reference but are no longer the go-forward path.)

## Common issues

- **Rate limiting**: space requests (~250ms) and back off/retry on 429.
- **Missing manifest entries**: if files exist on disk but aren't in the manifest,
  the client won't find them — re-run incrementally to rebuild the manifest
  without regenerating existing files.
- **Stale sentence audio**: don't prerecord sentences while their text is in
  flux — use the on-demand `speakSentence` path; baking now just orphans clips.
- **Wrong/blocked voice**: a voice not in the `api/_ai/tts.js` allow-list silently
  falls back to `33g9t0jl` (Xia). Add new voice IDs to that allow-list (and the
  client roster) before requesting them.

## Legacy: ElevenLabs (reference / alternate)

The original word audio shipping in `public/audio/words/` was generated with
ElevenLabs. Kept here for reference; **new audio uses Grok.**

- **API**: ElevenLabs Text-to-Speech v1 (`/v1/text-to-speech/{voice_id}`),
  model `eleven_v3`, output `mp3_44100_128`. Auth: `ELEVENLABS_API_KEY`.
- **Legacy voice pool** (native Mandarin, rotated for variety): Lao Dao
  (`2I36mEahS1u7ZnTKUoaB`), Xiaoxi (`9DMBSOAnMDPiFAsz1ZGK`), Yun
  (`YxbjaPemDJV2xlfvkiIG`), LiuPing (`pTOe8BQRdydOEIgv0wFL`), Jason Chen
  (`DowyQ68vDpgFYdWVGjc3`).
- **Legacy settings** (tuned for clarity, same philosophy as above):
  `{ "stability": 1.0, "similarity_boost": 0.8, "style": 0.3, "speed": 0.9 }`.

If a historical ElevenLabs clip needs replacing, prefer re-recording it with Grok
and a native zh-CN voice rather than re-running the ElevenLabs pipeline.
