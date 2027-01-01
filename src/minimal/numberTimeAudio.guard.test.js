// Guard: every Numbers & time item is voiced from its HANZI text (never Arabic
// digits, which TTS reads digit by digit) by a real, non-trivial audio asset —
// a whole clip in public/audio/tts, or the composer's stored single-character
// pieces in public/audio/numbers. Background: 八十三 once shipped a poor clip.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { numberPhraseTiers, NUMBER_PHRASE_VOICE } from '../constants/numberPhrases.js';
import { NUMBER_PIECE_VOICE, NUMBER_PIECE_IDS } from '../constants/numberPieces.js';
import { generateNumberTimeItem, NUMBER_TIME_CATEGORY } from '../utils/numberDictation.js';
import { piecesForText } from './numberAudio.js';

const ROOT = path.resolve(__dirname, '../..');
const TTS = path.join(ROOT, 'public/audio/tts');
const NUMS = path.join(ROOT, 'public/audio/numbers');
const manifest = JSON.parse(fs.readFileSync(path.join(TTS, 'manifest.json'), 'utf8'));
const HANZI = /^[一-鿿]+$/;

// Clips are mono 24 kHz 32 kbps CBR MP3 (scripts/generate-number-phrases-audio.mjs):
// duration ≈ bytes * 8 / 32000. Good clips run ~0.17–0.6 s per character (byte estimate overshoots short clips).
const secs = (file) => fs.statSync(file).size / 4000;

describe('Numbers & time audio', () => {
  it('uses one voice for phrases and pieces', () => {
    expect(manifest.voice).toBe(NUMBER_PHRASE_VOICE);
    expect(NUMBER_PIECE_VOICE).toBe(NUMBER_PHRASE_VOICE);
  });

  it('every phrase in the inventory is hanzi, never Arabic digits', () => {
    for (const { phrases } of numberPhraseTiers()) for (const p of phrases) expect(p, p).toMatch(HANZI);
  });

  it('every stored whole clip is hanzi-named, exists, and has a non-trivial duration', () => {
    const bad = [];
    for (const [text, file] of Object.entries(manifest.clips)) {
      const f = path.join(TTS, file);
      if (!HANZI.test(text) || !fs.existsSync(f)) { bad.push(`${text}: missing/non-hanzi`); continue; }
      const d = secs(f), per = d / [...text].length;
      if (d < 0.2 || d > 3 || per < 0.12 || per > 0.8) bad.push(`${text}: ${d.toFixed(2)}s (${per.toFixed(2)}s/char)`);
    }
    expect(bad).toEqual([]);
  });

  it('every stored number piece exists and is non-trivial', () => {
    const bad = NUMBER_PIECE_IDS.filter((id) => {
      const f = path.join(NUMS, `${id}.mp3`);
      return !fs.existsSync(f) || secs(f) < 0.15;
    });
    expect(bad).toEqual([]);
  });

  it('every generated item is voiced by a whole clip or by composable pieces (from its hanzi text)', () => {
    const all = new Set([...Object.keys(NUMBER_TIME_CATEGORY), '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '零', '百', '千', '万']);
    const anchors = Object.keys(NUMBER_TIME_CATEGORY);
    let seed = 1;
    const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const uncovered = new Set();
    let n = 0;
    for (const id of anchors) for (let tier = 0; tier <= 3; tier++) for (let i = 0; i < 150; i++) {
      const item = generateNumberTimeItem({ id }, all, rng, { tier });
      if (!item?.chineseText) continue;
      n++;
      const t = item.chineseText;
      expect(t, 'spoken text must be hanzi').toMatch(HANZI);
      const whole = manifest.clips[t] && fs.existsSync(path.join(TTS, manifest.clips[t]));
      const pieces = piecesForText(t);
      if (!whole && !(pieces && pieces.every((p) => fs.existsSync(path.join(NUMS, `${p}.mp3`))))) uncovered.add(t);
    }
    expect(n).toBeGreaterThan(1000);
    expect([...uncovered]).toEqual([]);
  });

  it('the drill speaks item.chineseText (not the digit display)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/minimal/drillCards.jsx'), 'utf8');
    expect(src).toMatch(/speakSentence\(item\.chineseText/);
  });

  it('re-rolled clips stay healthy: 八十三, 二十一, 两点半', () => {
    for (const t of ['八十三', '二十一', '两点半']) {
      const d = secs(path.join(TTS, manifest.clips[t]));
      expect(d, t).toBeGreaterThan(0.5);
      expect(d, t).toBeLessThan(1.0);
    }
  });
});
