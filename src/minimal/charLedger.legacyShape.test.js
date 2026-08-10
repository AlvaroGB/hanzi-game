// Regression: a legacy v6 "flat" SRS card (no per-skill sub-objects) must still
// read as real exposure evidence everywhere.
//
// The Characters detail sheet reported this as a visible contradiction: the
// header badge said "Not known" / "Parts known" while the evidence panel right
// below it said "1 time seen · 1 word · 0 review reps" from the SAME srsMap.
// charExposureStats falls back to a card's top-level `lastSeen`, but cardSeen /
// isStudied / everStudied all read `card[skill]?.…`, which a flat card lacks —
// so the glyph fell through to `unknown`.
//
// Flat cards reach the live srsMap through mergeSrsEntry: the version
// migrations (v6→v7 flat→multi) run in loadGame on the STORED blob and are
// gated on `data.version < 7`, so anything the cloud↔local merge produces is
// never re-migrated.

import { describe, it, expect, beforeEach } from 'vitest';
import {
  charStatus,
  charExposureStats,
  buildCompoundExposureSet,
  clearCharLedgerForTests,
} from './charLedger.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { CHAR_BY_GLYPH } from '../constants/charFrequency.js';
import { isWordSeen, isStudied } from './data.js';
import { mergeSaves } from '../utils/saveLoad.js';
import { isMultiEntry } from '../utils/srs.js';

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  clearCharLedgerForTests();
});

// A real 2-character bank word whose glyphs are both on the frequency map, and
// which has no single-character meaning of its own (like 汽 in 汽车).
const compound = Object.values(VOCAB_BY_ID).find((v) => {
  const glyphs = [...(v.hanzi || '')].filter((c) => /[一-鿿]/.test(c));
  return glyphs.length === 2 && glyphs.every((c) => CHAR_BY_GLYPH[c]);
});

const flatCard = (lastSeen = Date.now()) => ({
  interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen,
});

describe('legacy flat SRS cards count as exposure', () => {
  it('has a usable fixture', () => {
    expect(compound).toBeTruthy();
  });

  it('exposes the compound\'s glyphs instead of leaving them unknown', () => {
    const srsMap = { [compound.id]: flatCard() };
    const glyph = [...compound.hanzi].find((c) => CHAR_BY_GLYPH[c]);

    // The evidence panel already counts this card…
    const stats = charExposureStats(glyph, srsMap);
    expect(stats.seenCount).toBeGreaterThan(0);
    expect(stats.wordCount).toBeGreaterThan(0);

    // …so the status badge must agree rather than saying "unknown".
    const compounds = buildCompoundExposureSet(srsMap);
    expect(compounds.has(glyph)).toBe(true);
    expect(charStatus(glyph, srsMap, null, compounds)).toBe('exposed');
  });

  it('counts a flat card as seen, and a flat card with reps as studied', () => {
    expect(isWordSeen(flatCard())).toBe(true);
    expect(isStudied({ ...flatCard(), repetitions: 3 })).toBe(true);
    // A flat card with no evidence at all is still not seen.
    expect(isWordSeen(flatCard(0))).toBe(false);
    expect(isStudied(flatCard(0))).toBe(false);
  });

  it('a Characters-map writing stamp still does not invent a discovered meaning', () => {
    // Guard the deliberate MEANING_DISCOVERY_SKILLS exclusion: the legacy
    // fallback must only apply to cards that have NO skill tracks at all.
    const charMapOnly = {
      recall: { repetitions: 0, lastSeen: 0 },
      writing: { repetitions: 0, lastSeen: Date.now() },
      lastSeen: Date.now(),
    };
    expect(isWordSeen(charMapOnly)).toBe(false);
  });

  it('the cloud merge never emits a flat card into the live srsMap', () => {
    const merged = mergeSaves(
      { srsMap: { [compound.id]: flatCard() }, version: 10 },
      { srsMap: {}, version: 10 },
    );
    expect(isMultiEntry(merged.srsMap[compound.id])).toBe(true);
    // and the upgrade preserves the evidence
    expect(isWordSeen(merged.srsMap[compound.id])).toBe(true);
  });

  it('the merge upgrade carries repetitions forward as real progress', () => {
    const merged = mergeSaves(
      { srsMap: { [compound.id]: { ...flatCard(), repetitions: 4, interval: 10 } }, version: 10 },
      { srsMap: {}, version: 10 },
    );
    const entry = merged.srsMap[compound.id];
    expect(isMultiEntry(entry)).toBe(true);
    expect(isStudied(entry)).toBe(true);
    expect(entry.everCorrect).toBe(true);
    expect(entry.recall.repetitions).toBe(4);
  });
});
