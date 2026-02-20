#!/usr/bin/env node
/**
 * generate-music.mjs — Generate background music tracks via ElevenLabs Music API.
 *
 * Usage:
 *   ELEVENLABS_API_KEY=xxx node scripts/generate-music.mjs [track-name]
 *
 * Available tracks:
 *   menu-study    Gentle Chinese ambient for menus & study screens (default)
 *
 * Options:
 *   --duration N  Duration in seconds (default: 180, max: 300)
 *   --prompt "…"  Override the default prompt for the track
 */

import { writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUTPUT_DIR = resolve(ROOT, 'public/audio/music');

const API_BASE = 'https://api.elevenlabs.io';
const API_KEY = process.env.ELEVENLABS_API_KEY;

if (!API_KEY) {
  console.error('Error: ELEVENLABS_API_KEY environment variable is required.');
  process.exit(1);
}

// ── Track Definitions ────────────────────────────────────────
const TRACKS = {
  'menu-study': {
    filename: 'menu-study.mp3',
    duration: 180,
    prompt: `Gentle traditional Chinese ambient instrumental. Soft guzheng arpeggios and bamboo flute (dizi) melody over a warm pad. Pentatonic scale, slow contemplative tempo, meditative and peaceful like a moonlit garden. Sparse arrangement with space between notes. Subtle reverb. No drums, no percussion, no vocals, no electronic sounds. Background music for quiet study and reflection.`,
  },
};

// ── CLI Args ─────────────────────────────────────────────────
const args = process.argv.slice(2);
const flagVal = (flag) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const trackName = args.find(a => !a.startsWith('--')) || 'menu-study';
const durationOverride = flagVal('--duration') ? parseInt(flagVal('--duration'), 10) : null;
const promptOverride = flagVal('--prompt');

const track = TRACKS[trackName];
if (!track) {
  console.error(`Unknown track: "${trackName}". Available: ${Object.keys(TRACKS).join(', ')}`);
  process.exit(1);
}

const duration = Math.min(300, durationOverride || track.duration);
const prompt = promptOverride || track.prompt;
const outputPath = resolve(OUTPUT_DIR, track.filename);

// ── Generate ─────────────────────────────────────────────────
async function generate() {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log(`\n🎵 Generating track: ${trackName}`);
  console.log(`   Duration: ${duration}s (${(duration / 60).toFixed(1)} min)`);
  console.log(`   Prompt: "${prompt.slice(0, 100)}..."`);
  console.log(`   Output: ${outputPath}\n`);

  const startTime = Date.now();

  const resp = await fetch(`${API_BASE}/v1/music?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: {
      'xi-api-key': API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      music_length_ms: duration * 1000,
      force_instrumental: true,
      model_id: 'music_v1',
    }),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    console.error(`API error ${resp.status}: ${body.slice(0, 500)}`);
    process.exit(1);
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
  console.log(`\n\n✓ Done! ${(buffer.length / 1024 / 1024).toFixed(1)} MB written in ${elapsed}s`);
  console.log(`   File: ${outputPath}`);
}

generate().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
