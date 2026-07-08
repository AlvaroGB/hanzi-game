# Audio Generation Log

Tracks the recorded audio pipeline for gameplay words and example sentences.

## Summary

| Source | Count | Notes |
|--------|-------|-------|
| Recorded word audio | 2200+ | Generated as MP3 assets via `generate-audio.mjs` |
| Recorded sentence audio | 900+ | Stored in `public/audio/sentences/` and keyed by Chinese text in the manifest |
| Runtime TTS fallback | 0 | Disabled on purpose |

## How to Check Coverage

```bash
npm run audio:check
```

The audit verifies that required recordings exist, that manifest paths resolve, and that suspiciously tiny files are flagged.

## Pre-baking new words + readings (Grok / xAI — go-forward provider)

New stored **word and reading** audio — the bank the runtime reads via `speak()` for the speaker icon on vocab cards — is generated with **Grok / xAI TTS**, not ElevenLabs. The original ElevenLabs word/reading clips still ship and are left untouched. The baker is incremental: it diffs `src/hsk-vocabulary.json` (and the shared reading-overrides collision map) against `manifest.json` and synthesizes only the entries that are missing.

```bash
node scripts/generate-word-audio-grok.mjs --dry-run   # report the diff, no writes
XAI_API_KEY=xxx npm run audio:bake-words               # bake missing words + collision readings
```

Multi-pronunciation collisions (`着_touch` → zháo, `重_again` → chóng, `少_young` → shào, `地_de` → de, `干_dry` → gān, …) are synthesized from their **pinyin**, not the hanzi, so Grok produces the correct non-default reading. That mapping lives in `scripts/reading-overrides.mjs` and is shared by both the ElevenLabs and Grok bakers. Each entry is voiced with the native zh-CN trio via the same per-text hash the client uses, and the request shape matches `api/_ai/tts.js`. As of this pipeline addition the word/reading bank was fully caught up (0 missing) — the baker fills the gap as content-curator adds vocabulary.

## Runtime word fallback: unbaked words play via Grok (not the browser voice)

`speak()` in `src/minimal/audio.js` resolves word audio in three tiers:

1. **Stored MP3** from `manifest.words` (instant, free) — all currently-shipping words.
2. **On-demand Grok TTS** (`/api/tts`, session-cached) — for any word NOT in the manifest. This means a newly-added vocabulary word plays in the Grok voice immediately, without waiting for a pre-bake.
3. **Browser Web Speech** — last resort only, if the Grok endpoint fails (no key / billing / offline).

Callers that render a specific meaning pass its pinyin (`speak(hanzi, { pinyin })`) so multi-reading words hit Grok with the correct syllable (`着_touch` → "zháo", not the default "zhe"); the pinyin is used as the spoken text on the on-demand path. **Cost note:** tier 2 is a billed on-demand Grok call per unbaked word (subject to `AI_DAILY_TTS_CAP`), amortized by the per-session `ttsCache`. Pre-baking with `audio:bake-words` moves a word to tier 1 and removes its per-play cost.

## How to Repair Missing or Broken Audio

When the audit reports missing or broken recordings, run:

```bash
npm run audio:repair
```

Or force-rebake specific words/readings with Grok (go-forward), rotating voice automatically:

```bash
XAI_API_KEY=xxx node scripts/generate-word-audio-grok.mjs --fix "word1,着_touch"
```

The legacy ElevenLabs path (`ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix "word1,word2"`) still exists for reference.

## Example Sentences

Sentence recordings live under `manifest.json` in `sentences`, keyed by their Chinese text. Runtime playback uses recordings only, so missing sentence audio is surfaced as a warning instead of falling back to browser speech.

### Pre-baking new sentences (Grok / xAI — go-forward provider)

New stored sentence audio is generated with **Grok / xAI TTS**, not ElevenLabs. The original ElevenLabs sentence clips still ship and are left untouched. The baker is incremental: it diffs `src/example-sentences.json` against `manifest.json` and synthesizes only the sentences that are missing.

```bash
node scripts/generate-sentence-audio-grok.mjs --dry-run   # report the diff, no writes
XAI_API_KEY=xxx npm run audio:bake-sentences               # bake the backlog + any new sentences
```

Each sentence is voiced with the native zh-CN trio (Jian / Hao / Xia) via the same per-text hash the client's on-demand path uses, and the request shape matches `api/_ai/tts.js`, so a baked clip sounds identical to the live one. As of this pipeline addition there were ~2,320 sentences missing from the manifest that the baker will fill.

## Notes

- `audio:repair` regenerates missing/bad files and normalizes repaired outputs with the shared speech post-process.
- `audio:reprocess` re-runs the shared post-process across all bundled word and sentence recordings.
- The bundled speech quality bar is: crisp voice, no audible background noise, preserved consonant onsets, and soft in/out boundaries with short fades.
- Gameplay never falls back to browser speech. Missing recordings warn instead of synthesizing audio.
- Sentence generation is supported through `generate-audio.mjs --sentences-only`, and repairs are handled by `audio:repair`.
- The sentence loader resolves examples by `word.id`, so sentence manifests stay aligned with the vocab source data.
