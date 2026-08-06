#!/usr/bin/env node
/**
 * generate-sfx.mjs — Generate game sound effects via ElevenLabs Sound Effects API.
 *
 * Usage:
 *   ELEVENLABS_API_KEY=xxx node scripts/generate-sfx.mjs [sfx-name|--all]
 *
 * Available effects:
 *   jump, collect, hit, victory, damage, gameover,
 *   skill_fire, skill_ice, skill_lightning, skill_stone,
 *   shield_break, shield_deflect, enemy_attack, kunai_throw,
 *   heal
 *
 * Options:
 *   --all            Generate ALL sound effects sequentially
 *   --skip-existing  Skip effects that already have an MP3 file
 *   --duration N     Override duration in seconds (max: 30)
 *   --prompt "…"     Override the default prompt for the effect
 */

import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUTPUT_DIR = resolve(ROOT, 'src/assets/sfx');

const API_BASE = 'https://api.elevenlabs.io';
const API_KEY = process.env.ELEVENLABS_API_KEY;

if (!API_KEY) {
  console.error('Error: ELEVENLABS_API_KEY environment variable is required.');
  process.exit(1);
}

// ── Sound Effect Definitions ─────────────────────────────────
const SFX = {
  jump: {
    filename: 'jump.mp3', duration: 0.5,
    prompt: `Short quick whoosh jump sound effect. A light upward swoosh like a nimble samurai leaping into the air. Airy and fast. Single burst. Clean. No reverb. Video game style.`,
  },
  collect: {
    filename: 'collect.mp3', duration: 0.8,
    prompt: `Bright chiming collect pickup sound effect. Ascending crystalline tones like picking up a glowing item in a game. Magical sparkle. Short melodic arpeggio upward. Clean, satisfying. Video game style.`,
  },
  hit: {
    filename: 'hit.mp3', duration: 0.5,
    prompt: `Sharp sword slash impact sound effect. A quick katana strike hitting a target. Metal cutting through air with a meaty thud on impact. Short and punchy. Samurai combat style. Video game.`,
  },
  victory: {
    filename: 'victory.mp3', duration: 1.5,
    prompt: `Triumphant short victory fanfare sound effect. Ascending bright tones like completing a challenge. Heroic and satisfying with a final resolving chime. Japanese game style. Short celebratory jingle.`,
  },
  damage: {
    filename: 'damage.mp3', duration: 0.6,
    prompt: `Player taking damage hurt sound effect. A dull heavy impact with slight distortion. Painful thud like getting struck. Low frequency punch. Short and visceral. Dark. Video game combat.`,
  },
  gameover: {
    filename: 'gameover.mp3', duration: 2.0,
    prompt: `Game over defeat sound effect. Descending dark tones fading to silence. Melancholic and final. Low rumbling failure. A somber short musical phrase that conveys loss and ending. Video game style.`,
  },
  skill_fire: {
    filename: 'skill_fire.mp3', duration: 0.7,
    prompt: `Fire spell whoosh sound effect. A burst of flames shooting outward. Crackling ignition followed by a rushing fireball. Hot and intense. Short magical fire attack. Fantasy video game.`,
  },
  skill_ice: {
    filename: 'skill_ice.mp3', duration: 0.7,
    prompt: `Ice spell freeze sound effect. Crystalline shattering frost blast. Sharp cracking ice forming rapidly. Cold glittering frozen burst. Short and crisp. Magical ice attack. Fantasy video game.`,
  },
  skill_lightning: {
    filename: 'skill_lightning.mp3', duration: 0.6,
    prompt: `Lightning bolt electric shock sound effect. A sharp crackling zap of electricity. Quick electric discharge with sizzle. Bright and shocking. Short thunder strike. Magical lightning attack. Video game.`,
  },
  skill_stone: {
    filename: 'skill_stone.mp3', duration: 0.8,
    prompt: `Earth rock slam sound effect. Heavy stone impact crashing down. Deep rumbling thud with crumbling rock debris. Powerful and grounded. Short earth spell attack. Fantasy video game.`,
  },
  shield_break: {
    filename: 'shield_break.mp3', duration: 0.8,
    prompt: `Shield breaking shatter sound effect. A wooden and metal shield cracking apart under heavy impact. Splintering crack with metallic ring. Dramatic and forceful. Short. Video game combat.`,
  },
  shield_deflect: {
    filename: 'shield_deflect.mp3', duration: 0.5,
    prompt: `Metallic shield deflection parry sound effect. A sharp sword clang bouncing off a metal surface. Quick bright ring of steel on steel. Clean deflection. Short and precise. Samurai combat video game.`,
  },
  enemy_attack: {
    filename: 'enemy_attack.mp3', duration: 0.5,
    prompt: `Enemy sword swing attack swoosh sound effect. A menacing blade cutting through air. Quick aggressive slash. Slightly heavier and darker than a player attack. Short and threatening. Video game combat.`,
  },
  kunai_throw: {
    filename: 'kunai_throw.mp3', duration: 0.5,
    prompt: `Kunai throwing knife whoosh sound effect. A sharp metal blade spinning through the air at high speed. Quick metallic whistle. Ninja throwing weapon. Short and precise. Video game.`,
  },
  heal: {
    filename: 'heal.mp3', duration: 1.0,
    prompt: `Healing restoration sound effect. Warm gentle magical shimmer with ascending soft tones. Soothing sparkle like health being restored. Positive and comforting glow. Short. Fantasy video game.`,
  },
  // Soft study UI (minimal Study stage) — paper/air/wood/guzheng, NOT combat.
  card_leave: {
    filename: 'card_leave.mp3', duration: 0.35,
    prompt: `Very short soft paper whoosh sound effect sliding left. Light airy page turn, quiet and clean. Subtle. No metal, no drums, no voice. UI transition for a language study app.`,
  },
  card_enter: {
    filename: 'card_enter.mp3', duration: 0.35,
    prompt: `Very short soft paper whoosh settling from the right. Gentle airy settle, quieter than a page turn. Clean. No metal, no drums, no voice. UI transition for a language study app.`,
  },
  reveal: {
    filename: 'reveal.mp3', duration: 0.3,
    prompt: `Very short soft unfold reveal sound. Gentle paper slip with a tiny high soft chime. Quiet and pleasant. No metal clang, no drums, no voice. Flashcard reveal UI.`,
  },
  grade_good: {
    filename: 'grade_good.mp3', duration: 0.45,
    prompt: `Very short quiet ascending soft chime. Three gentle crystalline tones rising, like a soft guzheng pluck arpeggio. Warm and satisfying, low volume. No drums, no voice, no harsh bells. Correct answer UI feedback.`,
  },
  grade_miss: {
    filename: 'grade_miss.mp3', duration: 0.3,
    prompt: `Very short soft low wood tap. Muted wooden knock, gentle and dry. Not painful, not a damage hit. Quiet. No metal, no distortion, no voice. Missed answer UI feedback.`,
  },
  curtain: {
    filename: 'curtain.mp3', duration: 0.4,
    prompt: `Very short soft shimmer pulse. Two gentle warm tones like a soft guzheng confirmation. Quiet magical settle. No drums, no voice, no harsh bells. Study session start UI.`,
  },
  finale: {
    filename: 'finale.mp3', duration: 1.4,
    prompt: `Ominous short dark UI sting. Low drone swelling then fading with a descending minor phrase on soft muted strings or guqin. Tense, cinematic, quiet. Like a final trial beginning. No drums, no voice, no sword, no cheerful chimes. Language study app bonus round.`,
  },
};

// ── CLI Args ─────────────────────────────────────────────────
const args = process.argv.slice(2);
const flagVal = (flag) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const generateAll = args.includes('--all');
const skipExisting = args.includes('--skip-existing');
const sfxName = args.find(a => !a.startsWith('--')) || (generateAll ? null : null);
const durationOverride = flagVal('--duration') ? parseFloat(flagVal('--duration')) : null;
const promptOverride = flagVal('--prompt');

if (!generateAll && !sfxName) {
  console.log(`Available sound effects: ${Object.keys(SFX).join(', ')}`);
  console.log(`Usage: node scripts/generate-sfx.mjs [sfx-name|--all] [--skip-existing]`);
  process.exit(0);
}

if (!generateAll && sfxName && !SFX[sfxName]) {
  console.error(`Unknown SFX: "${sfxName}". Available: ${Object.keys(SFX).join(', ')}`);
  process.exit(1);
}

// ── Generate a single effect ─────────────────────────────────
async function generateSfx(name, sfx) {
  const duration = Math.min(30, durationOverride || sfx.duration);
  const prompt = promptOverride || sfx.prompt;
  const outputPath = resolve(OUTPUT_DIR, sfx.filename);

  if (skipExisting && existsSync(outputPath)) {
    console.log(`\n⏭  Skipping ${name} (already exists)`);
    return;
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log(`\n🔊 Generating SFX: ${name}`);
  console.log(`   Duration: ${duration}s`);
  console.log(`   Prompt: "${prompt.slice(0, 80)}..."`);
  console.log(`   Output: ${outputPath}\n`);

  const startTime = Date.now();

  const resp = await fetch(`${API_BASE}/v1/sound-generation?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: {
      'xi-api-key': API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: prompt,
      duration_seconds: duration,
      prompt_influence: 0.5,
    }),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    console.error(`API error ${resp.status}: ${body.slice(0, 500)}`);
    throw new Error(`API error ${resp.status}`);
  }

  // Stream response to file
  const chunks = [];
  const reader = resp.body.getReader();
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    process.stdout.write(`\r   Downloading... ${(received / 1024).toFixed(0)} KB`);
  }

  const buffer = Buffer.concat(chunks);
  writeFileSync(outputPath, buffer);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n\n✓ Done! ${(buffer.length / 1024).toFixed(1)} KB written in ${elapsed}s`);
  console.log(`   File: ${outputPath}`);
}

// ── Main ─────────────────────────────────────────────────────
async function main() {
  if (generateAll) {
    const names = Object.keys(SFX);
    console.log(`Generating ALL ${names.length} sound effects...\n`);
    let succeeded = 0, failed = 0;
    for (const [name, sfx] of Object.entries(SFX)) {
      try {
        await generateSfx(name, sfx);
        succeeded++;
      } catch (err) {
        console.error(`\n✗ Failed: ${name} — ${err.message}`);
        failed++;
      }
    }
    console.log(`\n🔊 Complete! ${succeeded} succeeded, ${failed} failed out of ${names.length} total.`);
  } else {
    await generateSfx(sfxName, SFX[sfxName]);
  }
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
