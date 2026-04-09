# Audio Generation Log

Tracks the recorded audio pipeline for gameplay words and battle cries.

## Summary

| Source | Count | Notes |
|--------|-------|-------|
| Recorded word audio | 2200+ | Generated as MP3 assets via `generate-audio.mjs` |
| Recorded battle cries | 300 | Stored in `public/audio/cries/` |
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

## Battle Cries

All 300 battle cries have ElevenLabs audio (deep male voices).

## Notes

- `audio:repair` regenerates missing/bad files and normalizes repaired outputs with `ffmpeg`.
- Gameplay never falls back to browser speech. Missing recordings warn instead of synthesizing audio.
