#!/usr/bin/env node
/**
 * generate-grammar-saying-audio.mjs — bake the Grammar-rule example lines and
 * the 14 daily sayings as stored Grok clips (part e of the stored-audio switch).
 *
 * Same conventions as generate-sentence-audio-xai.mjs / PRs #78–#79:
 *  - voice = voiceForSentence(text) (the runtime pick), file =
 *    public/audio/sentences-grok/<md5(voice::zh)>.mp3, manifest
 *    public/audio/sentences-manifest.json `lines[zh] = "sentences-grok/<md5>.mp3"`
 *  - silence-trimmed mono 24 kHz 32 kbps MP3
 * Skipped: anything already recorded (any manifest, or the file on disk) and
 * anything in src/example-sentences.json (part f owns those).
 * An existing clip is NEVER regenerated (no --force). XAI_API_KEY comes from the
 * environment and is never printed.
 *
 *   XAI_API_KEY=… node scripts/generate-grammar-saying-audio.mjs [--dry-run] [--concurrency 4]
 */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { voiceForSentence } from '../src/utils/sentenceVoices.js';
import { grammarSayingTexts } from '../src/constants/grammarAudioTexts.js';
import { looksTruncatedFile, minSentenceDurationSec, TTS_TRUNCATION_ATTEMPTS, voicesWithFallback } from './sentence-audio-truncation.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = resolve(ROOT, 'public/audio');
const OUT_DIR = resolve(AUDIO, 'sentences-grok');
const MANIFEST = resolve(AUDIO, 'sentences-manifest.json');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const ci = args.indexOf('--concurrency');
const concurrency = Math.min(ci >= 0 ? Number(args[ci + 1]) || 4 : 4, 6);
const API_KEY = process.env.XAI_API_KEY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex').slice(0, 12);
const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };

async function synth(text, voice) {
  for (let attempt = 0; attempt < 6; attempt++) {
    let status = 0;
    try {
      const resp = await fetch('https://api.x.ai/v1/tts', {
        method: 'POST',
        headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice_id: voice, language: 'zh', speed: 1.0 }),
      });
      if (resp.ok) return Buffer.from(await resp.arrayBuffer());
      status = resp.status;
      if (status !== 429 && status < 500) throw new Error(`xAI TTS ${status}`);
    } catch (e) {
      if (status && status !== 429 && status < 500) throw e;
    }
    await sleep(Math.min(60_000, 2000 * 2 ** attempt) + Math.random() * 500);
  }
  throw new Error('xAI TTS: retries exhausted');
}

function trim(inPath, outPath) {
  const sr = 'silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.01';
  const af = `${sr},areverse,${sr},areverse,afade=t=in:d=0.003,areverse,afade=t=in:d=0.006,areverse`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', inPath, '-af', af, '-ac', '1', '-ar', '24000', '-b:a', '32k', '-f', 'mp3', outPath], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').slice(0, 200)}`);
}

function collectExampleSentences() {
  const set = new Set();
  (function walk(o) {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      if (typeof o.zh === 'string') set.add(o.zh);
      Object.values(o).forEach(walk);
    }
  })(readJson(resolve(ROOT, 'src/example-sentences.json'), {}));
  return set;
}

async function main() {
  const partF = collectExampleSentences();
  const main = readJson(resolve(AUDIO, 'manifest.json'), {}).sentences || {};
  const tts = readJson(resolve(AUDIO, 'tts/manifest.json'), {}).clips || {};
  const manifest = readJson(MANIFEST, { version: 1, provider: 'xai', lines: {} });
  manifest.lines = manifest.lines || {};

  const texts = grammarSayingTexts(partF);
  const todo = [];
  for (const zh of texts) {
    const rel = `sentences-grok/${md5(`${voiceForSentence(zh)}::${zh}`)}.mp3`;
    if (existsSync(resolve(AUDIO, rel))) { manifest.lines[zh] = rel; continue; }
    if (tts[zh] && existsSync(resolve(AUDIO, 'tts', tts[zh]))) continue; // whole-phrase clip (#78)
    if (main[zh] && existsSync(resolve(AUDIO, main[zh]))) continue; // legacy clip actually on disk
    todo.push({ zh, rel, voice: voiceForSentence(zh) });
  }
  console.log(`${texts.length} lines (excl. example-sentences.json), ${todo.length} to generate`);
  if (dryRun) { todo.forEach((t) => console.log(t.voice, t.zh)); return; }
  if (!API_KEY) { console.error('XAI_API_KEY required'); process.exit(1); }
  mkdirSync(OUT_DIR, { recursive: true });

  let made = 0, failed = 0;
  const save = () => writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const queue = [...todo];
  const worker = async () => {
    while (queue.length) {
      const { zh, rel, voice } = queue.shift();
      const abs = resolve(AUDIO, rel);
      const raw = `${abs}.raw`;
      try {
        let accepted = false;
        // Retry the assigned voice, then the other native zh-CN voices.
        for (const tryVoice of voicesWithFallback(voice)) {
          for (let attempt = 1; attempt <= TTS_TRUNCATION_ATTEMPTS; attempt++) {
            writeFileSync(raw, await synth(zh, tryVoice));
            trim(raw, `${abs}.tmp`);
            if (!looksTruncatedFile(`${abs}.tmp`, zh)) { accepted = true; break; }
            console.warn(`  truncated ${zh} [${tryVoice}] (attempt ${attempt}/${TTS_TRUNCATION_ATTEMPTS}, need >= ${minSentenceDurationSec(zh).toFixed(2)}s)`);
          }
          if (accepted) break;
        }
        if (!accepted) throw new Error('truncated after retries; not written');
        renameSync(`${abs}.tmp`, abs);
        manifest.lines[zh] = rel;
        if (++made % 25 === 0) { console.log(`… ${made}/${todo.length}`); save(); }
      } catch (e) { failed++; console.error(`✗ ${zh}: ${e.message}`); }
      finally { rmSync(raw, { force: true }); rmSync(`${abs}.tmp`, { force: true }); }
      await sleep(250);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  save();
  console.log(`Done. ${made} generated, ${failed} failed.`);
}
main().catch((e) => { console.error(e); process.exit(1); });
