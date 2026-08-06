---
name: music-sfx-prompts
description: "How to write effective prompts for generating background music and sound effects for Hanzi Samurai using ElevenLabs. Use this skill whenever creating new music tracks, adding sound effects, adjusting existing audio prompts, or working with generate-music.mjs or generate-sfx.mjs. Also use when discussing the game's audio aesthetic, instrument choices, or how music maps to game states."
---

# Music & SFX Prompt Engineering for Hanzi Samurai

## What this skill covers

The game uses ElevenLabs' Music and Sound Generation APIs to create background music and sound effects. The quality depends entirely on the prompts — there's no post-processing or manual editing. This skill documents the aesthetic principles and prompt patterns that produce results consistent with the game's identity.

## The game's audio identity

Hanzi Samurai is a samurai-themed Chinese learning game with pixel art aesthetics. The audio needs to bridge two worlds:

- **Traditional Chinese instruments** (guzheng, erhu, dizi, xiao, pipa, guqin) for cultural authenticity
- **Action game energy** for combat and platforming sequences

The overall feel is "indie samurai adventure" — think cinematic but not Hollywood, traditional but not museum piece. The music should feel like it belongs in a game, not in a concert hall.

## Music generation

### Script and API

Script: `scripts/generate-music.mjs`

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-music.mjs [track-name|--all]
ELEVENLABS_API_KEY=xxx node scripts/generate-music.mjs gameplay --duration 120
```

- **API**: ElevenLabs Music v1 (`/v1/music`)
- **Model**: `music_v1`
- **Output**: `mp3_44100_128`
- **Max duration**: 300 seconds (clamped per track)

### Track categories and their constraints

**Menu/Study tracks** (180s each, loopable):
- Purpose: Background for menus, vocabulary review, study screens
- Mood: Calm, contemplative, meditative
- Tempo: Slow
- Instruments: Soft guzheng, bamboo flute (dizi), xiao, guqin
- Hard constraints: NO drums, NO percussion, NO vocals, NO electronic sounds
- These play during the learning part of the game — they must not distract

**Gameplay tracks** (240s each, loopable):
- Purpose: Combat and platforming
- Mood: Epic, heroic, tense, exciting
- Tempo: Fast to medium-fast
- Instruments: Driving erhu, intense guzheng, taiko drums, pipa, cymbals
- Hard constraints: NO vocals, NO electronic sounds, NO guitar
- These need to be exciting without being overwhelming

**Special tracks** (30–60s, not looped):
- `gameover` (30s): Melancholic, descending, fading to silence
- `victory` (30s): Triumphant, ascending, bright
- `master` (60s): Mysterious, ancient, deep — for the sage/master character

### Prompt writing patterns for music

The prompts that work follow a consistent structure:

```
[Mood/atmosphere] traditional Chinese [instrumental/ambient]. [Primary instrument]
[playing style] with [secondary instrument] [playing style]. [Scale description],
[tempo description], [scene/emotion evocation]. [Additional texture].
[Hard negatives]. [Use case].
```

**Example (menu track):**
> Gentle traditional Chinese ambient instrumental. Soft guzheng arpeggios and bamboo flute (dizi) melody over a warm pad. Pentatonic scale, slow contemplative tempo, meditative and peaceful like a moonlit garden. Sparse arrangement with space between notes. Subtle reverb. No drums, no percussion, no vocals, no electronic sounds. Background music for quiet study and reflection.

**What makes this work:**
1. Leads with mood/style, not instructions
2. Names specific instruments and describes how they should be played
3. Uses evocative imagery ("moonlit garden") to guide the AI's interpretation
4. Specifies scale (pentatonic) and tempo
5. Explicitly excludes unwanted elements
6. Ends with the intended use case

### Prompt patterns that DON'T work

- **Too vague**: "Chinese music for a game" — gives generic results
- **Too specific**: "Guzheng playing G pentatonic arpeggio at 72 BPM in 4/4 time" — the API doesn't follow precise musical notation
- **Contradictory**: "Calm and peaceful with driving drums" — pick a lane
- **Missing negatives**: Without "no vocals", you often get humming or chanting
- **Missing "no electronic sounds"**: Results frequently include synth pads or electronic effects without this exclusion

### Variety across tracks in a pool

The game randomly selects from track pools (4 menu tracks, 5 gameplay tracks) to avoid monotony. When writing variants:

- Change the **primary instrument** (erhu → dizi → pipa → xiao)
- Change the **scene evocation** (moonlit garden → rainy water town → misty mountain → nighttime temple)
- Change the **energy level** within the category (menu tracks range from "sparse erhu" to "gentle guzheng arpeggios")
- Keep the **hard constraints** identical across all tracks in a pool (they all need to loop and fit the same game state)

## Sound effects generation

### Script and API

Script: `scripts/generate-sfx.mjs`

```bash
ELEVENLABS_API_KEY=xxx node scripts/generate-sfx.mjs [name|--all]
ELEVENLABS_API_KEY=xxx node scripts/generate-sfx.mjs --skip-existing
```

- **API**: ElevenLabs Sound Generation v1 (`/v1/sound-generation`)
- **Output**: `mp3_44100_128`
- **Prompt influence**: `0.5` (balanced creativity vs. prompt adherence)
- **Durations**: 0.5–2.0 seconds

### SFX inventory

**Combat / game** (bundled MP3s in `src/assets/sfx/`):

| Name | Duration | Description |
|------|----------|-------------|
| `jump` | 0.5s | Light upward swoosh |
| `collect` | 0.8s | Bright chiming pickup, crystalline tones |
| `hit` | 0.5s | Sharp sword slash, metal cutting air |
| `victory` | 1.5s | Triumphant fanfare, ascending tones |
| `damage` | 0.6s | Dull heavy impact, painful thud |
| `gameover` | 2.0s | Descending dark tones fading |
| `skill_fire` | 0.7s | Burst of flames, crackling fireball |
| `skill_ice` | 0.7s | Crystalline frost blast, cracking ice |
| `skill_lightning` | 0.6s | Sharp crackling electric zap |
| `skill_stone` | 0.8s | Heavy stone impact, deep rumble |
| `shield_break` | 0.8s | Wood/metal cracking, splintering |
| `shield_deflect` | 0.5s | Metallic sword clang |
| `enemy_attack` | 0.5s | Menacing blade cutting air |
| `kunai_throw` | 0.5s | Spinning metal whistle |
| `heal` | 1.0s | Warm magical shimmer, ascending |

**Study UI** (soft paper/air/wood — prompts in `generate-sfx.mjs`; runtime uses Web Audio in `src/minimal/uiSfx.js` until MP3s are generated): `card_leave`, `card_enter`, `reveal`, `grade_good`, `grade_miss`, `curtain`, `finale` (ominous Final trial curtain sting). Quiet, no metal/drums/voice.

### Prompt writing patterns for SFX

SFX prompts are simpler than music but need to be precise about:

1. **Duration feel**: "Quick" and "short" for sub-second effects, "brief" for 1-2 second effects
2. **Attack/decay**: Game SFX need sharp attacks (instant onset) — describe as "sharp", "sudden", "burst"
3. **Thematic consistency**: All combat SFX should feel like they belong in a samurai/martial arts game (blades, not lasers; stone, not sci-fi)
4. **No ambiguity**: "Sword slash" is better than "weapon sound" — more specific prompts give more consistent results

**Example (good):**
> Sharp sword slash impact with metallic ring. Quick metal cutting through air followed by a brief resonant clang. Clean and crisp.

**Example (too vague):**
> Attack sound for a game

### Adding new SFX

1. Define the effect in the `SFX_DEFS` object in `generate-sfx.mjs` with name, duration, and prompt
2. Generate it: `ELEVENLABS_API_KEY=xxx node scripts/generate-sfx.mjs new-effect-name`
3. Add the import in `HanziSamurai.jsx` (ES6 import from `./assets/sfx/`)
4. Add it to the `SFX_URLS` map
5. Call `playSound('new-effect-name')` at the appropriate game event

## Build integration

- **Music**: Menu-study, gameplay, and gameover tracks are bundled as Vite assets. Additional variants are served from `/audio/music/` (static server route, not bundled).
- **SFX**: All 15 effects are bundled (imported via ES6).
- **Ambient**: Wind, birds, and night loops are bundled from `src/assets/ambient/`.

Bundled assets get Vite's content-hash filenames for cache busting. Server-served assets don't — consider this for deployment caching strategies.
