# Audio Generation Log

Tracks which vocabulary words use ElevenLabs TTS vs browser Web Speech API fallback.

## Summary

| Source | Count | Notes |
|--------|-------|-------|
| ElevenLabs (v3) | 2194 | Pre-generated MP3 via `generate-audio.mjs` |
| Web Speech fallback | 6 | Browser TTS, no MP3 file |

## Words Using Web Speech Fallback (no ElevenLabs credit)

| Hanzi | Pinyin | English | HSK | Date Added |
|-------|--------|---------|-----|------------|
| 瘦 | shòu | thin | Extra | 2026-02-27 |
| 弱 | ruò | weak | Extra | 2026-02-27 |
| 醒 | xǐng | to wake up | Extra | 2026-02-27 |
| 聪明 | cōngming | smart | Extra | 2026-02-27 |
| 笨 | bèn | stupid | Extra | 2026-02-27 |
| 浅 | qiǎn | shallow / light (color) | Extra | 2026-02-27 |

## How to Generate Missing Audio

When ElevenLabs credits are available:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --words-only
```

Or target specific words:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix "瘦,弱,醒,聪明,笨,浅"
```

## Battle Cries

All 300 battle cries have ElevenLabs audio (deep male voices).

## Example Sentences

No pre-generated sentence audio exists. All example sentences use Web Speech API fallback.
