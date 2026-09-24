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
- **Request body**: `{ text, voice_id, language: 'zh', speed, output_format, optimize_streaming_latency: 0 }`
- **Sentence quality**: live `/api/tts` (`api/_ai/tts.js`) always requests the
  maximum MP3 — `output_format: { codec: 'mp3', sample_rate: 48000, bit_rate: 192000 }`.
  Omitting `output_format` drops to the API default of 24 kHz / 128 kbps.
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
    body: JSON.stringify({
    text,
    voice_id: voiceId,
    language: 'zh',
    speed,
    output_format: { codec: 'mp3', sample_rate: 48000, bit_rate: 192000 },
    optimize_streaming_latency: 0,
  }),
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

## Sentence audio quality checklist (xAI only)

Sentence prebake is **xAI / Grok only**. ElevenLabs sentence MP3s under
`public/audio/sentences/` are **legacy — retire, do not ship as the baked path**.
Live `/api/tts` remains the fallback until a clip passes every gate below.

Run the inventory anytime:

```bash
node scripts/audit-sentence-audio-survival.mjs
```

### A. Identity (must — automated)

| # | Gate | Pass when |
|---|------|-----------|
| A1 | Exact text key | Manifest key === current `example-sentences.json` `zh` (no fuzzy match) |
| A2 | File present | `public/audio/<rel>` exists and size ≥ 1.5 KB |
| A3 | Hash path | `rel === sentences/<md5(zh).slice(0,12)>.mp3` |
| A4 | Not orphan | Key still in the sentence bank; disk file referenced by manifest |

Failing A → **retire / delete / omit from manifest**. Never play a mismatched clip.

### B. Signal (must — automated)

| # | Gate | Pass when |
|---|------|-----------|
| B1 | Readable | `ffprobe` duration OK |
| B2 | Pace | ~90–950 ms/syllable; absolute duration ≥ 350 ms |
| B3 | Onset/boundary | `audio-quality-suite.mjs` / onset+boundary audits clean (no clipped start, no dead silence pad) |
| B4 | Postprocess | New xAI clips run through `postprocessSpeechFile` (same as words) |

### C. Provider & voice (must — policy)

| # | Gate | Pass when |
|---|------|-----------|
| C1 | Provider | Generated with Grok (`api.x.ai/v1/tts`), not ElevenLabs |
| C2 | Voice roster | One of `src/utils/sentenceVoices.js` → Jian / Hao / Xia |
| C3 | Determinism | Bake voice === `voiceForSentence(zh)` (same hash as runtime TTS) |
| C4 | Speed | Normal-speed bake at 1.0; slow mode stays live TTS (or `playbackRate` only if ear-checked) |

### D. Pedagogy (must — human ear sample)

| # | Gate | Pass when |
|---|------|-----------|
| D1 | Text match | Heard words === on-screen `zh` (no dropped/extra syllables) |
| D2 | Tones | Correct citation tones; 3+3 sandhi sounds natural (e.g. 你好 → ní hǎo) |
| D3 | Clarity | Neutral textbook delivery; no music/noise; consonants crisp |
| D4 | Consistency | Same sentence always same voice on replay |

**Ship baked only if A+B+C all pass; spot-check D on every batch** (sandhi + measure words + polyphones first).

### Survival policy

- **Survive:** clips that pass A+B+C (xAI-baked). Today: **0** — all on-disk sentence MP3s are ElevenLabs-era.
- **Tech-pass but retire:** pass A+B only (~2.6k). Useful as a regeneration priority list (text is stable; just re-voice with xAI), not for shipping.
- **Hard fail / gap:** missing file, orphan key, bad duration, or never recorded → bake with xAI or keep live `/api/tts`.

### Runtime plan

1. `speakSentence(zh)` plays `public/audio/sentences-manifest.json` `lines[zh]`
   (files under `public/audio/sentences-grok/`, baked by
   `scripts/generate-sentence-audio-xai.mjs`). Slow replay uses `playbackRate`
   on that file.
2. Legacy ElevenLabs files in `public/audio/sentences/` are not played.
3. A missing recording (Sentence Bloom, a generated line) falls back to live
   `speakYun` with `voiceForSentence(zh)`.
4. Yun chat stays live TTS.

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

## When adding new vocabulary

1. Add the word(s) to `src/hsk-vocabulary.json` first (coordinate with
   content-curator on which words need audio).
2. Generate incrementally with Grok:
   ```bash
   XAI_API_KEY=xxx node scripts/generate-audio.mjs --incremental --words-only
   ```
3. Verify the manifest was updated (`public/audio/manifest.json`).
4. Run the QA suite and listen to the new clips (tone-3 pairs especially).
5. Test playback in preview.
6. Update `public/audio/AUDIO_LOG.md` and leave a one-line summary for qa-reviewer.

## When fixing bad pronunciations

Regenerate the specific word(s), rotating to a different native zh-CN voice, then
listen to the result:

```bash
XAI_API_KEY=xxx node scripts/generate-audio.mjs --fix 你好,再见
```

This overwrites the existing file and updates the manifest.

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
