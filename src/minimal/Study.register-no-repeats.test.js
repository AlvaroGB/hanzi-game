/* @vitest-environment jsdom */
// Regression guard: the Register drill served the SAME question several times in
// one session.
//
// Root cause: REGISTER_PAIRS anchors by HANZI (`anchorHanzi`), but the study pool
// is keyed by vocab MEANING id. Three HSK 1–3 anchors are polysemous — 会 has three
// meaning entries (会_meet / 会_can / 会_will), 能 two, 号 two — and every one of them
// passes the register gate and resolves to the identical curated item. A 12-card
// focused Register session therefore held only 8 distinct questions, with 会's
// context "我姐姐＿＿开车。" appearing three times.
//
// Two fixes are pinned here:
//   1. pickPool dedupes register cards per session on the resolved item, dropping
//      duplicates rather than padding the session with an answered question. With
//      only ~15 curated anchors a full session legitimately runs short.
//   2. The focusDrill ordering gained the Smart-Mix freshness demotion + a random
//      tiebreak, so a tiny aimed pool no longer replays vocabulary order on every
//      back-to-back launch (previously sessions 1..N opened with the same words and
//      the tail of the bank was never reachable at all).
import { describe, expect, it } from 'vitest';

import { pickPool, registerItemsFor, registerSample } from './Study.jsx';
import { rerollSentenceVariety } from '../utils/srs.js';
import { REGISTER_PAIRS } from '../constants/registerPairs.js';
import { ALL_VOCAB } from '../constants/vocabData.js';

const now = Date.now();
const DAY = 86400000;

const ANCHORS = new Set(REGISTER_PAIRS.map(p => p.anchorHanzi));
// Every vocab entry the register gate accepts — INCLUDING the extra meaning
// entries that share an anchor hanzi. That gap is the whole bug.
const eligible = ALL_VOCAB.filter(v => v.hsk <= 3 && ANCHORS.has(v.hanzi));

// Studied + due, so isFocusDrillEligible passes and the word sorts into the pool.
// lastSeen is well outside RECENT_SEEN_COOLDOWN_MS so the freshness demotion isn't
// what's producing the variety these tests measure.
function studiedCard(ageDays = 5) {
  const seen = now - ageDays * DAY;
  return {
    introduced: true,
    everCorrect: true,
    lastSeen: seen,
    recall: { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: now - 3 * DAY, lastSeen: seen },
    production: { repetitions: 2, interval: 3, easeFactor: 2.5, nextReview: now - 2 * DAY, lastSeen: seen },
  };
}
const srsAllEligible = () => Object.fromEntries(eligible.map(w => [w.id, studiedCard()]));

const registerSession = (srsMap, count = 12) =>
  pickPool([1, 2, 3], srsMap, count, null, false, null, 'register', false);

// The question a served card will actually ask — the same resolver the card uses.
const questionOf = (card) => registerSample(card.word)?.context ?? null;

describe('Register drill — the anchor-hanzi / meaning-id mismatch', () => {
  it('has polysemous anchors, so several meaning entries share ONE item (the bug source)', () => {
    const byHanzi = new Map();
    for (const w of eligible) byHanzi.set(w.hanzi, [...(byHanzi.get(w.hanzi) || []), w]);
    const shared = [...byHanzi.entries()].filter(([, ws]) => ws.length > 1);
    expect(shared.length).toBeGreaterThan(0);
    // Each collision really does resolve to the identical question, which is why
    // deduping by word id would not have been enough.
    for (const [, ws] of shared) {
      const contexts = new Set(ws.map(w => registerSample(w)?.context));
      expect(contexts.size).toBe(1);
      expect(registerItemsFor(ws[0])).toEqual(registerItemsFor(ws[1]));
    }
  });
});

describe('Register drill — no repeated question inside one session', () => {
  it('never serves the same question twice in a focused session', () => {
    const srsMap = srsAllEligible();
    for (let run = 0; run < 40; run++) {
      const pool = registerSession(srsMap);
      expect(pool.length).toBeGreaterThan(0);
      const questions = pool.map(questionOf);
      expect(questions.every(Boolean)).toBe(true);
      expect(new Set(questions).size).toBe(questions.length);
    }
  });

  it('never serves the same ANCHOR word twice either', () => {
    const srsMap = srsAllEligible();
    for (let run = 0; run < 20; run++) {
      const anchors = registerSession(srsMap).map(c => c.word.hanzi);
      expect(new Set(anchors).size).toBe(anchors.length);
    }
  });

  it('runs SHORT rather than padding with an already-answered question', () => {
    // A session can serve at most ONE item per anchor (a multi-item anchor like 两
    // rotates ACROSS sessions, never within one — see registerSample), so once the
    // bank is exhausted the session is simply shorter. Never a repeat, never padded.
    const srsMap = srsAllEligible();
    const anchorCount = new Set(eligible.map(w => w.hanzi)).size;

    // Asked for far more cards than the bank holds → capped at the anchor count.
    const long = registerSession(srsMap, anchorCount * 3);
    expect(new Set(long.map(questionOf)).size).toBe(long.length);
    expect(long.length).toBe(anchorCount);

    // Asked for fewer → still never over-long, still never repeats, and every card
    // is a distinct anchor (the dropped ones are exactly the collided meaning ids).
    const short = registerSession(srsMap, 12);
    expect(short.length).toBeLessThanOrEqual(12);
    expect(new Set(short.map(questionOf)).size).toBe(short.length);
    expect(new Set(short.map(c => c.word.hanzi)).size).toBe(short.length);
  });

  it('drops only the duplicate, keeping one card per collided anchor', () => {
    // 会 has three meaning entries; exactly one of them should be served.
    const huiIds = eligible.filter(w => w.hanzi === '会').map(w => w.id);
    expect(huiIds.length).toBeGreaterThan(1);
    const srsMap = Object.fromEntries(huiIds.map(id => [id, studiedCard()]));
    const pool = registerSession(srsMap);
    expect(pool.length).toBe(1);
    expect(pool[0].mode).toBe('register');
  });
});

describe('Register drill — back-to-back launches rotate through the bank', () => {
  it('varies WHICH words a short launch selects, not just their order', () => {
    // The old sort was stable over a pool with no due differentiation, so
    // .slice(0, count) took the identical leading N every launch — the light
    // post-shuffle reordered those same N and hid the problem. Compare the
    // selected SET, which the shuffle cannot change.
    const srsMap = srsAllEligible();
    const sets = new Set();
    for (let run = 0; run < 30; run++) {
      sets.add(registerSession(srsMap, 5).map(c => c.word.id).sort().join(','));
    }
    expect(sets.size).toBeGreaterThan(5);
  });

  it('reaches deep into the bank across repeated short launches', () => {
    // The old deterministic sort sliced the same leading N every time, so a short
    // session could only ever reach ~N distinct items and the tail of the bank was
    // unreachable outright. Assert a margin far beyond one session's worth rather
    // than exhaustive coverage, which is a coupon-collector race the bank keeps
    // growing. (Across sessions the salt also rotates multi-item anchors, so the
    // reachable ceiling is the whole bank, not one item per anchor.)
    const SESSION = 5;
    const srsMap = srsAllEligible();
    const seen = new Set();
    for (let run = 0; run < 80; run++) {
      for (const card of registerSession(srsMap, SESSION)) seen.add(questionOf(card));
    }
    expect(seen.size).toBeGreaterThan(SESSION * 3);
    expect(seen.size).toBeGreaterThanOrEqual(Math.floor(REGISTER_PAIRS.length * 0.75));
  });
});

describe('registerSample — one stable item per word per session', () => {
  it('resolves the same item on every call while the session salt holds', () => {
    rerollSentenceVariety(12345);
    const multi = eligible.find(w => registerItemsFor(w).length > 1);
    expect(multi).toBeTruthy(); // 两 carries two items
    const first = registerSample(multi);
    for (let i = 0; i < 10; i++) expect(registerSample(multi)).toBe(first);
  });

  it('rotates a multi-item anchor across sessions', () => {
    const multi = eligible.find(w => registerItemsFor(w).length > 1);
    const picks = new Set();
    for (let salt = 0; salt < 40; salt++) {
      rerollSentenceVariety(salt);
      picks.add(registerSample(multi).context);
    }
    expect(picks.size).toBe(registerItemsFor(multi).length);
  });

  it('resolves every meaning entry of a shared anchor to the same item', () => {
    rerollSentenceVariety(999);
    const hui = eligible.filter(w => w.hanzi === '会');
    const picked = new Set(hui.map(w => registerSample(w)));
    expect(picked.size).toBe(1);
  });

  it('returns null for a word with no curated item', () => {
    const none = ALL_VOCAB.find(v => v.hsk <= 3 && !ANCHORS.has(v.hanzi));
    expect(registerSample(none)).toBe(null);
  });
});
