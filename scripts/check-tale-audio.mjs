#!/usr/bin/env node
// Regression check for baked Tales audio: every story line must have a manifest
// entry, an existing file, speech not truncated relative to its text, and the
// head/tail padding that keeps phones from clipping the last syllable.
// Fix failures with: node scripts/generate-tale-audio.mjs --repair
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { assignStoryVoices } from '../src/utils/taleVoices.js';
import { taleClipProblems } from './tale-audio-check.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const stories = JSON.parse(readFileSync(resolve(ROOT, 'src/stories.json'), 'utf-8'));
const manifest = JSON.parse(readFileSync(resolve(ROOT, 'public/audio/tales-manifest.json'), 'utf-8')).lines || {};

const seen = new Set();
const failures = [];
for (const story of stories) {
  const voices = assignStoryVoices(story.sentences || []);
  for (const line of story.sentences || []) {
    const voice = voices[line.speaker] || '33g9t0jl';
    const key = `${voice}::${line.zh}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rel = manifest[key];
    if (!rel) { failures.push(`${key}: missing from manifest`); continue; }
    if (!/\?v=[0-9a-f]{8}$/.test(rel)) failures.push(`${key}: manifest path lacks ?v= cache-bust`);
    const abs = resolve(ROOT, 'public/audio', rel.split('?')[0]);
    if (!existsSync(abs)) { failures.push(`${key}: file ${rel} missing`); continue; }
    const problems = taleClipProblems(abs, line.zh);
    if (problems.length) failures.push(`${key} (${rel}): ${problems.join(', ')}`);
  }
}
if (failures.length) {
  console.error(`✗ ${failures.length} tale clip problem(s):\n  ${failures.join('\n  ')}\nRun: node scripts/generate-tale-audio.mjs --repair`);
  process.exit(1);
}
console.log(`✓ ${seen.size} tale clips OK (present, not truncated, padded).`);
