# Audio Generation Log

Tracks which vocabulary words use ElevenLabs TTS vs browser Web Speech API fallback.

## Summary

| Source | Count | Notes |
|--------|-------|-------|
| ElevenLabs (v3) | 2394 | Pre-generated MP3 via `generate-audio.mjs` |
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

959 / 1171 HSK1 + Extra example sentences have ElevenLabs audio (3 native Mandarin voices: ShanShan, Evan Zhao, Zi Yue).
Sentences are keyed in `manifest.json` under `sentences` by their Chinese text. `speakChinese(ex.zh)`
picks them up automatically via `playPregenAudio`. No TTS fallback — only pre-generated MP3 plays.

**Pending: 198 HSK1 + 14 Extra sentences.** Run from a machine with ElevenLabs API access:
```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --sentences-only --hsk 1
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --sentences-only --hsk 0
```

Note: a bug in `generate-audio.mjs` (fixed) caused sentences keyed by vocab ID (e.g. "行_travel")
to be skipped. The script now looks up by `word.id` directly.
