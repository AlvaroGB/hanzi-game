import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { tmpdir } from 'os';
import { join } from 'path';
import { assignStoryVoices } from '../utils/taleVoices.js';
import { minSentenceDurationSec } from '../../scripts/sentence-audio-truncation.mjs';
import { taleClipProblems, TALE_HEAD_PAD_MS, TALE_TAIL_PAD_MS } from '../../scripts/tale-audio-check.mjs';

const stories = JSON.parse(readFileSync('src/stories.json', 'utf-8'));
const manifest = JSON.parse(readFileSync('public/audio/tales-manifest.json', 'utf-8')).lines;

describe('baked tale audio (fast checks; full decode check: npm run audio:tales:check)', () => {
  it('every story line has a cache-busted manifest entry whose file is not obviously truncated', () => {
    const bad = [];
    for (const story of stories) {
      const voices = assignStoryVoices(story.sentences || []);
      for (const line of story.sentences || []) {
        const key = `${voices[line.speaker] || '33g9t0jl'}::${line.zh}`;
        const rel = manifest[key];
        if (!rel) { bad.push(`${key}: not in manifest`); continue; }
        if (!/\?v=[0-9a-f]{8}$/.test(rel)) bad.push(`${key}: no ?v= stamp`);
        const abs = `public/audio/${rel.split('?')[0]}`;
        if (!existsSync(abs)) { bad.push(`${key}: file missing`); continue; }
        // ~32 kbps mono = 4000 B/s; speech floor + pads, minus 15% slack for the tag/frames.
        const floor = (minSentenceDurationSec(line.zh) + (TALE_HEAD_PAD_MS + TALE_TAIL_PAD_MS) / 1000) * 4000 * 0.85;
        if (statSync(abs).size < floor) bad.push(`${key}: ${statSync(abs).size} B < ${Math.round(floor)} B`);
      }
    }
    expect(bad).toEqual([]);
  });

  const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
  it.skipIf(!hasFfmpeg)('taleClipProblems flags unpadded and truncated clips and accepts a padded one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tale-'));
    const make = (name, af, dur) => {
      const f = join(dir, name);
      spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=300:duration=${dur}`, '-af', af, '-ac', '1', '-ar', '24000', '-b:a', '32k', f]);
      return f;
    };
    try {
      const text = '我记得在饭馆里还用过。'; // 11 hanzi -> speech floor 1.32 s
      const padded = make('ok.mp3', 'adelay=80:all=1,apad=pad_dur=0.25', 1.6);
      const bare = make('bare.mp3', 'anull', 1.6);
      const burst = make('burst.mp3', 'adelay=80:all=1,apad=pad_dur=0.25', 0.3);
      expect(taleClipProblems(padded, text)).toEqual([]);
      expect(taleClipProblems(bare, text).join()).toMatch(/tail pad/);
      expect(taleClipProblems(burst, text).join()).toMatch(/truncated/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
