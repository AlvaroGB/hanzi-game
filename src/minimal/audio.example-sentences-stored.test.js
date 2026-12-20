import { describe, expect, it } from 'vitest';
import { createHash } from 'crypto';
import { readFileSync, existsSync, statSync } from 'fs';
import { voiceForSentence } from '../utils/sentenceVoices.js';

const readJson = (p) => JSON.parse(readFileSync(p, 'utf-8'));
const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex').slice(0, 12);

describe('example sentences (part f, batch 1): stored Grok clips', () => {
  const lines = readJson('public/audio/sentences-manifest.json').lines;
  const zhs = new Set();
  (function walk(o) {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') { if (typeof o.zh === 'string') zhs.add(o.zh); Object.values(o).forEach(walk); }
  })(readJson('src/example-sentences.json'));
  const covered = [...zhs].filter((zh) => lines[zh]);

  it('batch 1 added at least 2,500 example-sentence clips', () => {
    expect(covered.length).toBeGreaterThanOrEqual(2500);
  });

  it('every covered clip exists, is keyed by md5(voice::zh), and stays small', () => {
    for (const zh of covered) {
      const rel = lines[zh];
      expect(rel, zh).toBe(`sentences-grok/${md5(`${voiceForSentence(zh)}::${zh}`)}.mp3`);
      const abs = `public/audio/${rel}`;
      expect(existsSync(abs), abs).toBe(true);
      expect(statSync(abs).size, abs).toBeLessThan(60_000);
    }
  });
});
