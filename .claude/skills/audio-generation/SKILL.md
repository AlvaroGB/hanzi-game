---
name: audio-generation
description: "How to generate Chinese TTS pronunciation audio for Hanzi Samurai vocabulary using ElevenLabs. Use this skill whenever adding new vocabulary words that need audio, fixing bad-sounding pronunciations, regenerating audio files, updating the audio manifest, or working with the generate-audio.mjs script. Also use when discussing voice selection, audio quality, or the Web Speech API fallback system."
---

# Audio Generation for Hanzi Samurai

## What this skill covers

The game uses pre-generated MP3 pronunciation audio for every vocabulary word. Audio is generated via the ElevenLabs TTS API and stored as static files served alongside the game. When ElevenLabs audio isn't available for a word, the game falls back to the browser's Web Speech API.

## The generation pipeline

### Script location and usage

The generation script is at `scripts/generate-audio.mjs`. It requires an ElevenLabs API key:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs [options]
```

**Key options:**
- `--incremental` — skip files that already exist (the safe default for adding new words)
- `--fix 你好,谢谢` — regenerate specific words with a rotated voice
- `--words-only` — only generate vocabulary (skip battle cries)
- `--dry-run` — preview what would be generated
- `--test N` — generate only the first N items (for testing)
- `--list-voices` — show available ElevenLabs voices

### API configuration

- **API**: ElevenLabs Text-to-Speech v1 (`/v1/text-to-speech/{voice_id}`)
- **Model**: `eleven_v3` (latest multilingual, strong Mandarin support)
- **Output format**: `mp3_44100_128` (44.1kHz, 128kbps — good quality, reasonable file size)
- **Rate limiting**: 350ms delay between requests. On 429 errors, the script retries after 30 seconds.

### Voice pool for vocabulary

Five native Mandarin voices are rotated for natural variety:

| Voice ID | Name | Character |
|----------|------|-----------|
| `2I36mEahS1u7ZnTKUoaB` | Lao Dao | Beijing standard male, broadcast-quality |
| `9DMBSOAnMDPiFAsz1ZGK` | Xiaoxi | Chinese-American female, friendly and clear |
| `YxbjaPemDJV2xlfvkiIG` | Yun | Elegant Chinese female, sweet and gentle |
| `pTOe8BQRdydOEIgv0wFL` | LiuPing | Native Mandarin female, professional |
| `DowyQ68vDpgFYdWVGjc3` | Jason Chen | Deep magnetic Chinese male |

**Vocabulary voice settings** (tuned for clarity and precision — this is a learning tool):
```json
{ "stability": 1.0, "similarity_boost": 0.8, "style": 0.3, "speed": 0.9 }
```

- `stability: 1.0` — maximum consistency, no random variation between takes
- `similarity_boost: 0.8` — strong voice identity preservation
- `style: 0.3` — minimal expressiveness (we want neutral, textbook pronunciation)
- `speed: 0.9` — slightly slower than natural speech, giving learners time to hear each tone

These settings were deliberately tuned for language learning. Resist the temptation to make them more "natural" or "expressive" — learners need clear, predictable pronunciation above all.

### File naming and storage

Files are named using an MD5 hash of the Chinese text (first 12 characters):

```
public/audio/words/{md5(hanzi).slice(0,12)}.mp3
```

For example, 你好 → `public/audio/words/5765fca15ee1.mp3`

The hash-based naming avoids filesystem issues with Chinese characters and makes cache invalidation straightforward.

### The manifest

After generation, the script updates `public/audio/manifest.json`, which maps hanzi to file paths:

```json
{
  "version": 1,
  "words": {
    "你好": "words/5765fca15ee1.mp3",
    "谢谢": "words/a1b2c3d4e5f6.mp3"
  },
  "cries": { ... }
}
```

The game's `AudioSystem.js` loads this manifest once at startup and uses it to resolve audio paths. The manifest is the source of truth — if a word isn't in the manifest, the game falls back to Web Speech.

### Web Speech API fallback

Six words currently lack ElevenLabs audio and use browser TTS instead: 瘦, 弱, 醒, 聪明, 笨, 浅 (Extra HSK level). These are documented in `public/audio/AUDIO_LOG.md`.

The fallback system in `AudioSystem.js`:
- Randomly selects from a pool of available Chinese voices
- Adds pitch variation (0.8–1.2) for naturalness
- Works cross-browser via both `speechSynthesis` and `webkitSpeechSynthesis`

## When adding new vocabulary

1. Add the word(s) to `src/hsk-vocabulary.json` first
2. Run the generation script in incremental mode:
   ```bash
   ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --words-only
   ```
3. Verify the manifest was updated (check `public/audio/manifest.json`)
4. Test playback in the game

## When fixing bad pronunciations

Use `--fix` to regenerate specific words. The script automatically rotates to a different voice:

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix 你好,再见
```

This overwrites the existing file and updates the manifest. Listen to the result and fix again with `--voice` if the rotated voice isn't good.

## Common issues

- **Rate limiting**: The 350ms delay usually avoids 429s, but large batches (500+) may still hit limits. The script handles this with automatic 30-second retries.
- **Tone accuracy**: ElevenLabs' `eleven_v3` model handles Mandarin tones well, but occasionally produces tone sandhi errors on multi-syllable words. Listen to generated audio for tone 3 + tone 3 combinations (e.g., 你好 should be ní hǎo in practice).
- **Missing manifest entries**: If audio files exist but aren't in the manifest, the game won't find them. Re-run with `--incremental` to rebuild the manifest without regenerating existing files.
