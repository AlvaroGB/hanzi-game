/* @vitest-environment jsdom */
// Endless rotation on QA's guest seed (duomian-pr59/make-seed.mjs).
// Opening draw is a normal pickPool of 8. Later chunks mirror growEndlessPool:
// when two or fewer queued cards remain, top up 3 from the live map. Each shown
// card is a Good on only modeToSkill(card.mode) — no misses — so every served
// word is unmissed and the review window is endlessReviewCooldown(poolSize).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import hsk1Vocab from '../data/vocab-hsk1.json';
import { modeToSkill, pickPool } from './Study.jsx';
import { refreshIds, weakIds } from './data.js';
import { clearCharLedgerForTests } from './charLedger.js';
import { _resetModeMixForTests } from './modeMix.js';

const DAY = 86400000;
const CARD_STEP_MS = 20000;
const OPENING = 8;
const CHUNK = 3;
const HSK = [1];
// Fixed epoch so the seed's overdue/not-due split does not depend on the clock.
const SESSION_START = 1700000000000;

const OK_TYPES = new Set([
  'noun', 'verb', 'pronoun', 'adverb', 'adjective', 'number',
  'measure word', 'localizer', 'modal verb',
]);
const TRACKS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const HANZI = new Map(hsk1Vocab.map((w) => [w.id, w.hanzi]));

let rng = 12345;
function resetRng() {
  rng = 12345;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    rng = (rng * 1103515245 + 12345) % 2147483648;
    return rng / 2147483648;
  });
}

// Same generator as make-seed.mjs: LCG s = 12345, HSK1 type filter, 300 words,
// five groups and the same track / knowledgeEvidence shapes.
function makeQaSeed(now) {
  const H = 3600e3;
  const D = 24 * H;
  let s = 12345;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  let words = hsk1Vocab.filter((w) => w.hsk === 1 && OK_TYPES.has(w.type) && w.id);
  words = words.map((w) => [rnd(), w]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 300);

  const track = (reps, ease, nextReview, lastSeen) => ({
    repetitions: reps,
    interval: reps ? Math.max(1, Math.round(reps * reps * 0.8)) : 0,
    easeFactor: ease,
    nextReview,
    lastSeen,
  });
  const quiet = () => ({ repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 });

  const srsMap = {};
  const counts = {};
  words.forEach((w, i) => {
    let group;
    let e;
    const base = (recallNext, reps, ease) => {
      const ls = Math.min(now - 2 * H, recallNext - reps * D);
      const ent = {
        introduced: true,
        everCorrect: true,
        lastSeen: ls,
        context: { attempts: 2, correct: 2, lastSeen: ls },
        speed: { attempts: 0, bestMs: null, lastSeen: 0 },
        confusedWith: {},
        recoveryShown: null,
        lastDrillType: 'recall',
      };
      ent.recall = track(reps, ease, recallNext, ls);
      ent.reading = track(Math.max(2, reps - 1), ease, recallNext + (2 + (i % 5)) * D, ls);
      ent.listening = track(Math.max(2, reps - 1), ease, recallNext + (3 + (i % 4)) * D, ls);
      ent.production = i % 3 === 0 ? quiet() : track(2, ease, recallNext + 5 * D, ls);
      ent.phonetics = i % 2 === 0 ? track(1, 2.5, recallNext + 6 * D, ls) : quiet();
      ent.writing = quiet();
      return ent;
    };
    if (i < 95) {
      group = 'overdue';
      const ago = H + Math.round(Math.pow(rnd(), 2) * 40 * D);
      e = base(now - ago, 2 + Math.floor(rnd() * 5), +(2.1 + rnd() * 0.6).toFixed(2));
    } else if (i < 185) {
      group = 'notdue';
      e = base(now + 4 * H + Math.round(rnd() * 30 * D), 2 + Math.floor(rnd() * 6), +(2.2 + rnd() * 0.5).toFixed(2));
    } else if (i < 225) {
      group = 'weak';
      const nr = i % 2 === 0
        ? now - (2 * H + Math.round(rnd() * 6 * D))
        : now + 5 * H + Math.round(rnd() * 2 * D);
      e = base(nr, 3, 1.3);
      e.recall.easeFactor = 1.3;
      e.recall.repetitions = 3;
      e.listening.repetitions = 1;
      e.production = quiet();
      e.confusedWith = {};
      e.context = { attempts: 5, correct: 2, lastSeen: e.lastSeen };
    } else if (i < 270) {
      group = 'lapsed';
      const ls = now - (1 + Math.round(rnd() * 10)) * D;
      e = {
        introduced: true,
        everCorrect: true,
        lastSeen: ls,
        context: { attempts: 3, correct: 1, lastSeen: ls },
        speed: { attempts: 0, bestMs: null, lastSeen: 0 },
        confusedWith: {},
        recoveryShown: null,
        lastDrillType: 'recall',
      };
      for (const k of TRACKS) {
        e[k] = k === 'writing'
          ? quiet()
          : { repetitions: 0, interval: 0, easeFactor: 1.7, nextReview: ls, lastSeen: ls };
      }
    } else {
      group = 'met';
      const ls = now - (1 + Math.round(rnd() * 5)) * D - i * 1000;
      e = {
        introduced: true,
        everCorrect: false,
        lastSeen: ls,
        context: { attempts: 0, correct: 0, lastSeen: 0 },
        speed: { attempts: 0, bestMs: null, lastSeen: 0 },
        confusedWith: {},
        recoveryShown: null,
        lastDrillType: null,
      };
      for (const k of TRACKS) e[k] = quiet();
    }
    if (group !== 'met') {
      const ev = { version: 1, skills: {} };
      for (const k of ['recall', 'reading', 'listening', 'production']) {
        const t = e[k];
        if (!t || !t.lastSeen) continue;
        const weak = group === 'weak' || group === 'lapsed';
        const outcomes = weak ? [1, 0, 1, 0] : (t.repetitions >= 2 ? [1, 1] : [1]);
        ev.skills[k] = {
          outcomes,
          strongPasses: outcomes.filter(Boolean).length,
          firstStrongAt: t.lastSeen - 5 * D,
          lastStrongAt: group === 'lapsed' ? t.lastSeen - D : t.lastSeen,
          lastMissAt: group === 'lapsed' ? t.lastSeen : (weak ? t.lastSeen - D : 0),
        };
      }
      const legacyLearned = ['recall', 'reading', 'listening', 'production']
        .filter((k) => (e[k]?.repetitions || 0) >= 2).length >= 3;
      if ((legacyLearned && group !== 'weak') || group === 'lapsed') ev.learnedAt = e.lastSeen - 3 * D;
      e.knowledgeEvidence = ev;
    }
    srsMap[w.id] = e;
    counts[group] = (counts[group] || 0) + 1;
  });
  return { srsMap, words, counts, hskLevels: HSK };
}

const qaSeed = makeQaSeed(SESSION_START);

// Good on the one track this card rates. Interval stays at least 1 so the
// grade is not a lapse (repetitions 0 and interval 0). Due time is a fixed
// +3 days — pickPool reads Date.now(), which the sim advances 20s per card.
function gradeShown(live, card, shownAt) {
  const skill = modeToSkill(card.mode);
  const entry = live[card.word.id] || { introduced: true, everCorrect: true };
  const prev = entry[skill] && typeof entry[skill] === 'object'
    ? entry[skill]
    : { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 };
  entry[skill] = {
    ...prev,
    repetitions: (prev.repetitions || 0) + 1,
    interval: Math.max(1, prev.interval || 0),
    nextReview: shownAt + 3 * DAY,
    lastSeen: shownAt,
  };
  entry.lastSeen = shownAt;
  live[card.word.id] = entry;
}

function simulateEndless({
  cards,
  weakOnly = false,
  refreshOnly = false,
  opts = {},
  map = null,
} = {}) {
  resetRng();
  vi.setSystemTime(SESSION_START);
  const source = map || qaSeed.srsMap;
  const frozen = structuredClone(source);
  const live = structuredClone(source);
  const sessionStartMs = SESSION_START;
  const pool = pickPool(HSK, frozen, OPENING, null, weakOnly, null, null, refreshOnly, opts);
  const openingLength = pool.length;
  const shown = [];
  let idx = 0;
  let shownAt = SESSION_START;
  let guard = 0;
  let stalled = false;
  while (shown.length < cards && guard < cards + 8) {
    guard += 1;
    vi.setSystemTime(shownAt);
    if (pool.length - idx <= 2) {
      const batch = pickPool(HSK, live, CHUNK, null, weakOnly, null, null, refreshOnly, {
        ...opts,
        endless: {
          history: pool.map((c) => ({ id: c.word.id, isNew: c.endlessNew ?? false })),
          sessionStartMs,
          count: CHUNK,
        },
      }).map((c) => ({ ...c, endlessNew: !live[c.word.id] }));
      if (!batch.length) {
        stalled = true;
        break;
      }
      pool.push(...batch);
    }
    if (idx >= pool.length) {
      stalled = true;
      break;
    }
    const card = pool[idx];
    idx += 1;
    shown.push(card);
    gradeShown(live, card, shownAt);
    shownAt += CARD_STEP_MS;
  }
  if (shown.length < cards) stalled = true;
  return { shown, openingLength, stalled };
}

// First pair of equal ids whose indexes differ by fewer than `window` cards.
function maxRepeatViolation(ids, window) {
  if (!(window > 0)) return null;
  const last = new Map();
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const earlier = last.get(id);
    if (earlier != null && (i - earlier) < window) {
      return { id, hanzi: HANZI.get(id) || '', earlier, later: i, gap: i - earlier };
    }
    last.set(id, i);
  }
  return null;
}

function repeatGaps(ids) {
  const last = new Map();
  const gaps = [];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const earlier = last.get(id);
    if (earlier != null) {
      gaps.push({ id, hanzi: HANZI.get(id) || '', earlier, later: i, gap: i - earlier });
    }
    last.set(id, i);
  }
  return gaps;
}

function fingerprint(ids) {
  let h = 2166136261;
  for (const id of ids) {
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0xff;
  }
  return (h >>> 0).toString(16);
}



function logRow(row) {
  const bits = [
    'SUMMARY',
    row.label,
    `shown=${row.shown}`,
    `distinct=${row.distinct}`,
    row.eligible == null ? null : `eligible=${row.eligible}`,
    `window=${row.window}`,
    row.ratio == null ? null : `newTopUp=${(row.ratio * 100).toFixed(1)}% (${row.fresh}/${row.topUps})`,
    row.opening == null ? null : `opening=${row.opening}`,
    row.stalled == null ? null : `stalled=${row.stalled}`,
    row.note || null,
    `repeats=${row.repeats}`,
    `fp=${row.fp}`,
  ].filter(Boolean);
  const line = bits.join(' ');

  return line;
}

beforeEach(() => {
  clearCharLedgerForTests();
  _resetModeMixForTests();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(SESSION_START);
  resetRng();
});

afterEach(() => {
  vi.useRealTimers();
  if (typeof Math.random.mockRestore === 'function') Math.random.mockRestore();
});


describe('Endless rotation on the QA seed', () => {
  it('ports the QA seed: 300 HSK1 words in five fixed groups', () => {
    expect(qaSeed.words).toHaveLength(300);
    expect(new Set(qaSeed.words.map((w) => w.id)).size).toBe(300);
    expect(qaSeed.counts).toEqual({ overdue: 95, notdue: 90, weak: 40, lapsed: 45, met: 30 });
    expect(qaSeed.hskLevels).toEqual([1]);
  });

  it('Weak Endless deals 36 cards with at least 30 distinct and no short repeat', () => {
    // Eligible = distinct ids pickPool can draw at the start. weakOnly filters
    // to weakIds, so that set's size is the servable pool.
    const eligible = new Set(weakIds(qaSeed.srsMap)).size;
    const window = Math.min(eligible, 20);
    const run = simulateEndless({ cards: 36, weakOnly: true });
    const ids = run.shown.map((c) => c.word.id);
    const distinct = new Set(ids).size;
    const bad = repeatGaps(ids).filter((g) => g.gap < window);
    logRow({
      label: 'weak',
      shown: ids.length,
      distinct,
      eligible,
      window,
      repeats: bad.length,
      bad,
      fp: fingerprint(ids),
    });
    expect(ids.length).toBe(36);
    expect(distinct).toBeGreaterThanOrEqual(30);
    expect(maxRepeatViolation(ids, window)).toBeNull();
  }, 90000);

  it('Review Learning Endless deals 29 cards with at least 25 distinct and no short repeat', () => {
    // The learning-glyph filter lives inside pickPool and is not exported.
    // Eligible = distinct ids a 120-card run of this same mode actually serves
    // (a lower bound on the servable pool). The 29-card check is that run's prefix.
    const run = simulateEndless({ cards: 120, opts: { reviewLearning: true } });
    const allIds = run.shown.map((c) => c.word.id);
    const eligible = new Set(allIds).size;
    const window = Math.min(eligible, 20);
    const ids = allIds.slice(0, 29);
    const distinct = new Set(ids).size;
    const bad = repeatGaps(ids).filter((g) => g.gap < window);
    logRow({
      label: 'review',
      shown: ids.length,
      distinct,
      eligible,
      window,
      repeats: bad.length,
      bad,
      fp: fingerprint(ids),
      note: `longRun=${allIds.length} stalled=${run.stalled}`,
    });
    expect(ids.length).toBe(29);
    expect(distinct).toBeGreaterThanOrEqual(25);
    expect(maxRepeatViolation(ids, window)).toBeNull();
  }, 180000);

  it('Refresh Endless does not repeat inside the window and does not stall early', () => {
    // Eligible = refreshIds at session start — the set pickPool's refreshOnly
    // branch keeps (forgotten or meaning-review 'refresh').
    const eligible = new Set(refreshIds(qaSeed.srsMap)).size;
    const window = Math.min(eligible, 20);
    const run = simulateEndless({ cards: 30, refreshOnly: true });
    const ids = run.shown.map((c) => c.word.id);
    const distinct = new Set(ids).size;
    const bad = repeatGaps(ids).filter((g) => g.gap < window);
    logRow({
      label: 'refresh',
      shown: ids.length,
      distinct,
      eligible,
      window,
      repeats: bad.length,
      bad,
      stalled: run.stalled,
      fp: fingerprint(ids),
    });
    if (eligible >= 20) expect(ids.length).toBeGreaterThanOrEqual(20);
    expect(ids.length).toBeLessThanOrEqual(30);
    // Fewer than 30 only when the picker runs dry. A pool of 30+ must fill.
    if (eligible >= 30) expect(ids.length).toBe(30);
    expect(maxRepeatViolation(ids, window)).toBeNull();
  }, 90000);

  // Today's path-complete Endless CTA is goStudy(null, { endless: true, postPathExtra: true })
  // (Home "Keep studying" / MinimalApp when the path has no open step).
  // startEndless only arms the runner; pickPool sees postPathExtra.
  it('Plain Endless rotates unmissed words and still trickles new ones', () => {
    assertMixedEndless('plain', { postPathExtra: true });
  }, 90000);

  it('Smart Mix Endless rotates unmissed words and still trickles new ones', () => {
    assertMixedEndless('smart', {});
  }, 90000);
});

function assertMixedEndless(label, opts) {
  const run = simulateEndless({ cards: 40, opts });
  const ids = run.shown.map((c) => c.word.id);
  const distinct = new Set(ids).size;
  const topUpCards = run.shown.slice(run.openingLength);
  const fresh = topUpCards.filter((c) => c.endlessNew === true).length;
  const ratio = topUpCards.length ? fresh / topUpCards.length : 0;
  const bad = repeatGaps(ids).filter((g) => g.gap < 20);
  logRow({
    label,
    shown: ids.length,
    distinct,
    eligible: null,
    window: 20,
    ratio,
    fresh,
    topUps: topUpCards.length,
    opening: run.openingLength,
    repeats: bad.length,
    bad,
    fp: fingerprint(ids),
  });
  expect(ids.length).toBe(40);
  expect(distinct).toBeGreaterThanOrEqual(34);
  expect(maxRepeatViolation(ids, 20)).toBeNull();
  expect(topUpCards.length).toBeGreaterThan(0);
  expect(ratio).toBeGreaterThanOrEqual(0.15);
  expect(ratio).toBeLessThanOrEqual(0.30);
}
