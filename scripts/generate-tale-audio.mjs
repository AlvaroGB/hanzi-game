#!/usr/bin/env node
/**
 * generate-tale-audio.mjs — Pre-generate the Tales reader's line audio.
 *
 * Tale dialogues are stable content, so rather than synthesize each line on
 * every play (an API call + wait, repeated forever), we bake them once into
 * static MP3s shipped with the app. The client (src/minimal/audio.js
 * `speakTale`) plays the saved file (slow mode = playbackRate 0.75 on the same
 * file) and only falls back to live Grok TTS for any line missing here.
 * New clips are silence-trimmed, mono 24 kHz 32 kbps MP3 (same as the number
 * phrases, PR #78).
 *
 * Each line is voiced by its speaker's assigned xAI voice — the SAME assignment
 * the client computes (shared logic in src/utils/taleVoices.js), so the manifest
 * key `voiceId::text` always matches what the client looks up.
 *
 * Output:
 *   public/audio/tales/<md5>.mp3
 *   public/audio/tales-manifest.json   { version, lines: { "voice::zh": "tales/<md5>.mp3" } }
 *
 * Usage:
 *   node scripts/generate-tale-audio.mjs            # generate missing only
 *   (no --force on purpose: an existing clip is NEVER regenerated)
 *   node scripts/generate-tale-audio.mjs --dry-run  # list what would be made
 *
 * Needs XAI_API_KEY (read from env or the repo .env).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { assignStoryVoices } from '../src/utils/taleVoices.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const XAI_TTS_URL = 'https://api.x.ai/v1/tts';
const OUT_DIR = resolve(ROOT, 'public/audio/tales');
const MANIFEST_PATH = resolve(ROOT, 'public/audio/tales-manifest.json');
const DELAY_MS = 250;

const args = process.argv.slice(2);
const force = false;
const dryRun = args.includes('--dry-run');

// XAI_API_KEY from env, else parse it out of .env.
function apiKey() {
  if (process.env.XAI_API_KEY) return process.env.XAI_API_KEY;
  try {
    const env = readFileSync(resolve(ROOT, '.env'), 'utf-8');
    const m = env.match(/^\s*XAI_API_KEY\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  } catch { /* no .env */ }
  return null;
}

const md5 = (text) => createHash('md5').update(text).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function synth(text, voiceId, apiK) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let status = 0;
    try {
      const resp = await fetch(XAI_TTS_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiK}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice_id: voiceId, language: 'zh', speed: 1.0 }),
      });
      if (resp.ok) return Buffer.from(await resp.arrayBuffer());
      status = resp.status;
      if (status !== 429 && status < 500) throw new Error(`xAI TTS ${status}`);
    } catch (e) {
      if (status && status !== 429 && status < 500) throw e; // non-retryable
    }
    await sleep(Math.min(60_000, 2000 * 2 ** attempt) + Math.random() * 500);
  }
  throw new Error('xAI TTS: retries exhausted');
}

// Trim leading/trailing silence and compress: mono 24 kHz 32 kbps (as PR #78).
function trim(inPath, outPath) {
  const sr = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.01';
  const af = `${sr},areverse,${sr},areverse,afade=t=in:d=0.003,areverse,afade=t=in:d=0.006,areverse`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', inPath, '-af', af, '-ac', '1', '-ar', '24000', '-b:a', '32k', '-f', 'mp3', outPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').slice(0, 200)}`);
}

function loadManifest() {
  if (!existsSync(MANIFEST_PATH)) return { version: 1, lines: {} };
  try {
    const j = JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8'));
    return { version: 1, lines: j.lines || {} };
  } catch { return { version: 1, lines: {} }; }
}

async function main() {
  const stories = JSON.parse(readFileSync(resolve(ROOT, 'src/stories.json'), 'utf-8'));

  // Build the work list: one entry per (voice, text), deduped — the same line in
  // two stories with the same voice is one file.
  const work = new Map(); // key `voice::text` -> { text, voice }
  for (const story of stories) {
    const voices = assignStoryVoices(story.sentences || []);
    for (const line of story.sentences || []) {
      const voice = voices[line.speaker] || '33g9t0jl'; // narrator default = Xia
      work.set(`${voice}::${line.zh}`, { text: line.zh, voice });
    }
  }

  const manifest = loadManifest();
  const entries = [...work.entries()];
  console.log(`${entries.length} distinct (voice, line) clips across ${stories.length} stories.`);

  if (dryRun) {
    for (const [key, { voice, text }] of entries) {
      const file = `tales/${md5(key)}.mp3`;
      const have = !force && existsSync(resolve(OUT_DIR, `${md5(key)}.mp3`));
      console.log(`${have ? 'skip' : 'gen '} ${voice.padEnd(9)} ${file}  ${text}`);
    }
    return;
  }

  const apiK = apiKey();
  if (!apiK) { console.error('XAI_API_KEY not set (env or .env).'); process.exit(1); }
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

  let made = 0, skipped = 0, failed = 0;
  const todo = [];
  for (const [key, e] of entries) {
    const base = `${md5(key)}.mp3`;
    if (existsSync(resolve(OUT_DIR, base))) { manifest.lines[key] = `tales/${base}`; skipped++; }
    else todo.push([key, e]);
  }
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const [key, { text, voice }] = queue.shift();
      const base = `${md5(key)}.mp3`;
      const abs = resolve(OUT_DIR, base);
      const raw = resolve(OUT_DIR, `.${base}.raw`);
      try {
        writeFileSync(raw, await synth(text, voice, apiK));
        trim(raw, `${abs}.tmp`);
        renameSync(`${abs}.tmp`, abs);
        manifest.lines[key] = `tales/${base}`;
        made++;
        if (made % 25 === 0) console.log(`… ${made}/${todo.length}`);
      } catch (e) {
        failed++;
        console.error(`  ✗ ${voice} "${text}": ${e.message}`);
      } finally { rmSync(raw, { force: true }); rmSync(`${abs}.tmp`, { force: true }); }
      await sleep(DELAY_MS);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));

  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0) + '\n');
  console.log(`\nDone. generated ${made}, skipped ${skipped}, failed ${failed}.`);
  console.log(`Manifest: ${MANIFEST_PATH} (${Object.keys(manifest.lines).length} lines)`);
}

main().catch(e => { console.error(e); process.exit(1); });
