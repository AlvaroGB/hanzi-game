# Audio Generation Log

Tracks which vocabulary words use ElevenLabs TTS vs browser Web Speech API fallback.

## Summary

| Source | Count | Notes |
|--------|-------|-------|
| ElevenLabs (v3) | 2200 | Pre-generated MP3 via `generate-audio.mjs` |
| Web Speech fallback | 0 | All words have MP3 audio |

## How to Generate Missing Audio

When new words are added without audio, run:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --words-only
```

Or target specific words:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix "word1,word2"
```

## Battle Cries

All 300 battle cries have ElevenLabs audio (deep male voices).

## Example Sentences

No pre-generated sentence audio exists. All example sentences use Web Speech API fallback.
