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

963 example sentences have ElevenLabs audio (3 native Mandarin voices: ShanShan, Evan Zhao, Zi Yue).
Sentences are keyed in `manifest.json` under `sentences` by their Chinese text. `speakChinese(ex.zh)`
picks them up automatically via `playPregenAudio`. No TTS fallback — only pre-generated MP3 plays.
Total sentence coverage: 963 / ~5139 unique sentences have ElevenLabs MP3.

**~4176 sentences pending generation.** Run from a machine with ElevenLabs API access:
```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --sentences-only
```

Note: a bug in `generate-audio.mjs` (fixed) caused sentences keyed by vocab ID (e.g. "行_travel")
to be skipped. The fix looks up both `allSentences[word.id]` and `allSentences[word.hanzi]`.
