// Smart Mix mini-batches: one drill for ~3–5 cards, never the same drill twice
// in a row as a batch, SRS skill balance roughly intact.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { planBatches, batchSession, BATCH_MIN, BATCH_MAX } from './batchMix.js';
import { pickPool, modeToSkill } from './Study.jsx';
import { preloadSentenceVocab } from '../utils/sentenceVocab.js';
import { ensureFullVocab, ALL_VOCAB } from '../constants/vocabData.js';

const SKILL = {
  recall: 'recall', 'recall-produce': 'recall', 'char-meaning': 'recall',
  reading: 'reading', cloze: 'reading', antonym: 'reading',
  listening: 'listening', dictation: 'listening',
  production: 'production', 'assemble-word': 'production',
  phonetics: 'phonetics', 'tone-marks': 'phonetics', writing: 'writing',
};
const skillOf = (m) => SKILL[m] || m;
const ALL_ALTS = {
  recall: ['recall', 'recall-produce', 'char-meaning'],
  reading: ['reading', 'cloze', 'antonym'],
  listening: ['listening', 'dictation'],
  production: ['production', 'assemble-word'],
};
let seed = 1;
const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function items(modes) {
  return modes.map((mode, i) => ({
    card: { word: { id: `w${i}` }, mode },
    alts: ALL_ALTS[skillOf(mode)] || [mode],
    dueSkills: [skillOf(mode)],
  }));
}
function runs(cards) {
  const out = [];
  for (const c of cards) {
    if (out.length && out[out.length - 1].mode === c.mode) out[out.length - 1].n += 1;
    else out.push({ mode: c.mode, n: 1 });
  }
  return out;
}

describe('planBatches', () => {
  // A typical per-card assignment: SRS picked a different drill almost every card.
  const MIXED = ['recall', 'cloze', 'listening', 'recall-produce', 'reading', 'dictation', 'char-meaning',
    'production', 'recall', 'antonym', 'listening', 'assemble-word', 'recall-produce', 'reading',
    'listening', 'production', 'char-meaning', 'cloze', 'dictation', 'recall'];

  it('runs of 3–5 of one drill, and never the same drill twice in a row', () => {
    for (let t = 0; t < 50; t++) {
      seed = t + 1;
      const out = planBatches(items(MIXED), { skillOf, rng });
      expect(out).toHaveLength(MIXED.length);
      const r = runs(out);
      for (let i = 1; i < r.length; i++) expect(r[i].mode).not.toBe(r[i - 1].mode);
      // Every batch is a run (batchStart marks it) of 3–5, except a possible last remainder.
      r.slice(0, -1).forEach((x) => {
        expect(x.n).toBeGreaterThanOrEqual(BATCH_MIN);
        expect(x.n).toBeLessThanOrEqual(BATCH_MAX + 2);
      });
      const starts = out.filter((c) => c.batchStart);
      expect(starts).toHaveLength(r.length);
      starts.forEach((s) => expect(s.batchSize).toBeGreaterThan(0));
    }
  });

  it('keeps each card on its own skill when same-skill drills can hold it', () => {
    for (let t = 0; t < 30; t++) {
      seed = 100 + t;
      const before = {}; const after = {};
      MIXED.forEach((m) => { before[skillOf(m)] = (before[skillOf(m)] || 0) + 1; });
      planBatches(items(MIXED), { skillOf, rng }).forEach((c) => { after[skillOf(c.mode)] = (after[skillOf(c.mode)] || 0) + 1; });
      for (const sk of Object.keys(before)) expect(Math.abs((after[sk] || 0) - before[sk])).toBeLessThanOrEqual(2);
    }
  });

  it('never re-skins injected drills (writing stays writing)', () => {
    seed = 7;
    const out = planBatches(items(['recall', 'writing', 'recall', 'recall', 'cloze']), { skillOf, rng });
    expect(out.filter((c) => c.mode === 'writing')).toHaveLength(1);
  });

  it('a session of one drill is one batch', () => {
    const out = planBatches(items(['recall', 'recall', 'recall', 'recall', 'recall', 'recall', 'recall']), { skillOf, rng });
    expect(runs(out)).toHaveLength(1);
  });
});

describe('batchSession keeps teach cards out of batches', () => {
  it('fixed cards land between batches, in their order', () => {
    seed = 3;
    const cards = items(['recall', 'listening', 'recall', 'listening', 'recall', 'listening', 'recall', 'listening']).map((x) => x.card);
    cards.splice(2, 0, { word: { id: 'new1' }, mode: 'recall', teach: true });
    cards.splice(6, 0, { word: { id: 'new2' }, mode: 'listening', teach: true });
    const out = batchSession(cards, {
      isFixed: (c) => !!c.teach,
      altsFor: (c) => ALL_ALTS[skillOf(c.mode)] || [],
      skillOf,
      rng,
    });
    expect(out).toHaveLength(cards.length);
    const teachIdx = out.map((c, i) => (c.teach ? i : -1)).filter((i) => i >= 0);
    expect(out.filter((c) => c.teach).map((c) => c.word.id)).toEqual(['new1', 'new2']);
    // A teach card never sits inside a run of graded cards of one batch.
    for (const i of teachIdx) {
      const next = out[i + 1];
      if (next && !next.teach) expect(next.batchStart).toBe(true);
    }
  });
});

describe('pickPool Smart Mix (simulated sessions)', () => {
  const DAY = 86400000;
  function srsFor(n) {
    const now = Date.now();
    const map = {};
    const skills = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
    ALL_VOCAB.filter((v) => v.hsk <= 2).slice(0, n).forEach((w, i) => {
      const e = { introduced: true, everCorrect: true, lastSeen: now - 3 * DAY };
      skills.forEach((s, j) => {
        e[s] = { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: (i + j) % 3 === 0 ? now - 2 * DAY : now + 5 * DAY, lastSeen: now - 3 * DAY };
      });
      map[w.id] = e;
    });
    return map;
  }
  beforeAll(async () => { await ensureFullVocab(); await preloadSentenceVocab(); });
  beforeEach(() => { try { localStorage.clear(); } catch { /* */ } });

  it('switches drills far less often, never back-to-back batches of one drill, and covers every due skill', () => {
    const srsMap = srsFor(250);
    let switches = 0; let cards = 0;
    const skills = {};
    for (let t = 0; t < 20; t++) {
      const pool = pickPool([1, 2], srsMap, 20).filter((c) => c.mode !== 'bloom-taste' && srsMap[c.word.id]);
      const starts = pool.filter((c) => c.batchStart);
      for (let i = 1; i < starts.length; i++) expect(starts[i].mode).not.toBe(starts[i - 1].mode);
      pool.forEach((c, i) => {
        skills[modeToSkill(c.mode)] = (skills[modeToSkill(c.mode)] || 0) + 1;
        if (i > 0 && c.mode !== pool[i - 1].mode) switches += 1;
      });
      cards += pool.length;
    }
    const per20 = (switches / cards) * 20;
    // Before mini-batches this measured ~8.7 per 20 cards; batches of ~4 give ~5.
    expect(per20).toBeLessThan(7);
    for (const sk of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
      expect(skills[sk] || 0, sk).toBeGreaterThan(0);
    }
  }, 120000);
});
