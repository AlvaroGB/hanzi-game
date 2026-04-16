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

## How to Repair Missing or Broken Audio

When the audit reports missing or broken recordings, run:

```bash
npm run audio:repair
```

Or target specific words directly:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix "word1,word2"
```

## Example Sentences

Sentence recordings live under `manifest.json` in `sentences`, keyed by their Chinese text. Runtime playback uses recordings only, so missing sentence audio is surfaced as a warning instead of falling back to browser speech.

## Notes

- `audio:repair` regenerates missing/bad files and normalizes repaired outputs with the shared speech post-process.
- `audio:reprocess` re-runs the shared post-process across all bundled word and sentence recordings.
- The bundled speech quality bar is: crisp voice, no audible background noise, preserved consonant onsets, and soft in/out boundaries with short fades.
- Gameplay never falls back to browser speech. Missing recordings warn instead of synthesizing audio.
- Sentence generation is supported through `generate-audio.mjs --sentences-only`, and repairs are handled by `audio:repair`.
- The sentence loader resolves examples by `word.id`, so sentence manifests stay aligned with the vocab source data.
