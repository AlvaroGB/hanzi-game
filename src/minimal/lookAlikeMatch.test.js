// Gate + wiring guards for Match twins (`lookalike-match`) — the drill that hands
// a learner a whole look-alike cluster and asks them to give each character back
// its own pinyin (or its own meaning).
//
// The gate is the interesting part: an all-or-nothing grid is only fair when every
// member of the cluster carries a DISTINCT label in the variant being asked, so
// these pin the size bounds, the per-variant labelling, and the duplicate-label
// rejection — plus the registry/mode-set wiring the runner depends on.
import { describe, expect, it } from 'vitest';

import {
  lookAlikeMatchSet, LOOKALIKE_MATCH_MAX, LOOKALIKE_MATCH_VARIANTS,
  SELF_GRADED_MODES, MODE_LABEL, modeToSkill, pickPool, audioRevealsAnswer,
  confusableFoilFor,
} from './Study.jsx';
import { DRILLS, getDrill, drillUnlockAt, drillReady, drillPickerState } from './drills.js';
import { lookAlikesReady } from '../constants/confusables.js';
import { isCharFocusedMode, shouldCreditCharsFromGrade } from './charLedger.js';
import vocabAll from '../hsk-vocabulary.json';
import { ensureHskLevels } from '../constants/vocabData.js';

await ensureHskLevels([1, 2, 3]);

const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
const byHanzi = (h) => vocab.find(v => v.hanzi === h);

// 买/卖 is the canonical near-twin pair: both are single-char HSK 1 vocab, so
// both a reading and a meaning question can be fielded.
const MAI = byHanzi('买');

describe('lookAlikeMatchSet (the gate)', () => {
  it('refuses multi-character words — the tabs are single glyphs', () => {
    const compound = vocab.find(v => [...v.hanzi].length > 1);
    expect(lookAlikeMatchSet(compound)).toBe(null);
  });

  it('refuses a character with no confusable neighbours', () => {
    const lonely = vocab.find(v => [...v.hanzi].length === 1 && !lookAlikeMatchSet(v));
    expect(lookAlikeMatchSet(lonely)).toBe(null);
  });

  it('builds a 2–4 member cluster led by the target character', () => {
    const set = lookAlikeMatchSet(MAI);
    expect(set).toBeTruthy();
    expect(set.chars.length).toBeGreaterThanOrEqual(2);
    expect(set.chars.length).toBeLessThanOrEqual(LOOKALIKE_MATCH_MAX);
    expect(set.chars[0].char).toBe('买');
    expect(set.chars[0].id).toBe(MAI.id);
    expect(LOOKALIKE_MATCH_VARIANTS).toContain(set.variant);
  });

  it('never exceeds the 4-tab cap, even for a big confusable family', () => {
    for (const v of vocab) {
      const set = lookAlikeMatchSet(v);
      if (set) expect(set.chars.length).toBeLessThanOrEqual(LOOKALIKE_MATCH_MAX);
    }
  });

  it('labels every member for the variant it returns', () => {
    for (const v of vocab.slice(0, 400)) {
      const set = lookAlikeMatchSet(v);
      if (!set) continue;
      for (const c of set.chars) {
        expect(c.label, `${c.char} (${set.variant})`).toBeTruthy();
        if (set.variant === 'pinyin') expect(c.label).toBe(c.pinyin.split(/[,;(]/)[0].trim());
        else expect(c.label).toBe(c.english);
      }
    }
  });

  it('keeps labels distinct inside a cluster (an ambiguous grid is unwinnable)', () => {
    for (const v of vocab) {
      const set = lookAlikeMatchSet(v);
      if (!set) continue;
      const labels = set.chars.map(c => c.label.toLowerCase());
      expect(new Set(labels).size, `${v.hanzi} (${set.variant})`).toBe(labels.length);
      const chars = set.chars.map(c => c.char);
      expect(new Set(chars).size).toBe(chars.length);
    }
  });

  it('builds the variant it is asked for, or null when that one cannot be fielded', () => {
    for (const variant of LOOKALIKE_MATCH_VARIANTS) {
      const set = lookAlikeMatchSet(MAI, variant);
      expect(set.variant).toBe(variant);
      expect(set.chars.length).toBeGreaterThanOrEqual(2);
    }
    // The variant-less call is the gate's "is ANY variant viable?" question, so
    // it must be truthy whenever a specific variant is.
    const anyViable = LOOKALIKE_MATCH_VARIANTS.some(v => lookAlikeMatchSet(MAI, v));
    expect(!!lookAlikeMatchSet(MAI)).toBe(anyViable);
  });

  it('a cluster that can only field readings still renders (as the pinyin variant)', () => {
    // Plenty of foils are sub-character components with a reading but no gloss —
    // those words must not be lost, they just can't ask the meaning question.
    const pinyinOnly = vocab.find(v =>
      lookAlikeMatchSet(v, 'pinyin') && !lookAlikeMatchSet(v, 'meaning'));
    expect(pinyinOnly).toBeTruthy();
    expect(lookAlikeMatchSet(pinyinOnly).variant).toBe('pinyin');
  });

  it('tolerates junk input instead of throwing (cards must never crash)', () => {
    expect(lookAlikeMatchSet(null)).toBe(null);
    expect(lookAlikeMatchSet({})).toBe(null);
    expect(lookAlikeMatchSet({ hanzi: '' })).toBe(null);
  });

  it('with a sparse shelf, does not pad a known target with a grid of strangers', () => {
    // Only 买 is studied — 卖 may still join as the single unknown twin (1v1),
    // but we must not open a 3–4 tab board of unfamiliar look-alikes.
    const set = lookAlikeMatchSet(MAI, 'pinyin', { studiedIds: new Set([MAI.id]) });
    expect(set).toBeTruthy();
    expect(set.chars.length).toBe(2);
    expect(set.chars[0].char).toBe('买');
  });

  it('grows the grid when more look-alikes are already on the shelf', () => {
    const mai = byHanzi('买');
    const maiSell = byHanzi('卖');
    expect(mai && maiSell).toBeTruthy();
    const studied = new Set([mai.id, maiSell.id]);
    // Add any other vocab-backed confusable of 买 that exists in HSK 1–3.
    const entry = lookAlikeMatchSet(mai, 'pinyin'); // no-context build for foil ids
    for (const c of entry.chars) {
      if (c.id) studied.add(c.id);
    }
    const set = lookAlikeMatchSet(mai, 'pinyin', { studiedIds: studied });
    expect(set.chars.length).toBeGreaterThanOrEqual(2);
    expect(set.chars.length).toBeLessThanOrEqual(LOOKALIKE_MATCH_MAX);
    // Every foil beyond the first unknown allowance should be studied.
    const foilIds = set.chars.slice(1).map((c) => c.id).filter(Boolean);
    const knownFoils = foilIds.filter((id) => studied.has(id));
    expect(knownFoils.length).toBeGreaterThanOrEqual(foilIds.length - 1);
  });
});

describe('lookalike-match in the study pool', () => {
  const studiedCard = () => ({
    introduced: true, everCorrect: true, lastSeen: Date.now(),
    recall: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: Date.now() + 1 },
  });

  it('the picker path only serves words whose cluster can be built', () => {
    const eligible = vocab.filter(v => !!lookAlikeMatchSet(v)).slice(0, 20);
    const srsMap = Object.fromEntries(eligible.map(v => [v.id, studiedCard()]));
    const pool = pickPool([1, 2, 3], srsMap, 12, null, false, null, 'lookalike-match', false);
    expect(pool.length).toBeGreaterThan(0);
    for (const c of pool) {
      expect(c.mode).toBe('lookalike-match');
      expect(lookAlikeMatchSet(c.word)).toBeTruthy();
    }
  });

  it('a word with no look-alikes never surfaces for the drill', () => {
    const lonely = vocab.find(v => !lookAlikeMatchSet(v));
    const srsMap = { [lonely.id]: studiedCard() };
    const pool = pickPool([1, 2, 3], srsMap, 12, null, false, null, 'lookalike-match', false);
    expect(pool.length).toBe(0);
  });
});

describe('look-alikes focus pool (no empty session)', () => {
  // Restored / legacy progress often has skill reps but no `introduced` flag.
  // Aimed Look-alikes must still fill a session — never "No words to study yet".
  const gradedNoIntro = () => ({
    everCorrect: true, lastSeen: Date.now(),
    recall: { repetitions: 2, interval: 1, easeFactor: 2.5, nextReview: Date.now() + 1 },
  });

  it('serves graded words that lack the introduced flag', () => {
    const eligible = vocab.filter(v => !!confusableFoilFor(v)).slice(0, 12);
    expect(eligible.length).toBeGreaterThan(0);
    const srsMap = Object.fromEntries(eligible.map(v => [v.id, gradedNoIntro()]));
    const pool = pickPool([1, 2, 3], srsMap, 12, null, false, null, 'look-alikes', false);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every(c => c.mode === 'char-disc')).toBe(true);
  });

  it('lookAlikesReady is true once any studied single-char has a look-alike', () => {
    const w = vocab.find(v => !!confusableFoilFor(v));
    expect(lookAlikesReady(new Set())).toBe(false);
    expect(lookAlikesReady(new Set([w.id]))).toBe(true);
    const drill = getDrill('look-alikes');
    expect(drillReady(drill, new Set())).toBe(false);
    expect(drillPickerState(drill, drillUnlockAt(drill), new Set([w.id]))).toBe('unlocked');
  });
});

describe('lookalike-match wiring', () => {
  const drill = getDrill('lookalike-match');

  it('is a live reading-primary study drill', () => {
    expect(drill.status).toBe('live');
    expect(drill.launch).toBe('study');
    expect(drill.mode).toBe('lookalike-match');
    expect(drill.skills[0]).toBe('reading');
    expect(modeToSkill('lookalike-match')).toBe('reading');
  });

  it('sits just after Look-alikes on the unlock ladder', () => {
    expect(drillUnlockAt(drill)).toBeGreaterThan(drillUnlockAt(getDrill('look-alikes')));
    const laterUnlocks = DRILLS
      .filter(d => d.unlockAt > drillUnlockAt(getDrill('look-alikes')) && d.id !== 'lookalike-match')
      .map(d => d.unlockAt);
    expect(drillUnlockAt(drill)).toBeLessThan(Math.min(...laterUnlocks));
  });

  it('self-grades and carries a reading-tinted eyebrow', () => {
    expect(SELF_GRADED_MODES.has('lookalike-match')).toBe(true);
    expect(MODE_LABEL['lookalike-match'].tint).toBe('var(--mn-skill-reading)');
  });

  it('keeps the headword audio gated — its reading can BE the answer', () => {
    expect(audioRevealsAnswer('lookalike-match', false, false)).toBe(true);
    expect(audioRevealsAnswer('lookalike-match', true, false)).toBe(true);
    // …but never on the word's first-encounter teach card.
    expect(audioRevealsAnswer('lookalike-match', false, true)).toBe(false);
  });

  it('credits the Characters map like the other glyph drills', () => {
    expect(isCharFocusedMode('lookalike-match')).toBe(true);
    expect(shouldCreditCharsFromGrade('reading', 'lookalike-match')).toBe(true);
  });
});
