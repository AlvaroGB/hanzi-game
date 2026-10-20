/* @vitest-environment jsdom */
// Endless rotation on QA's guest seed (duomian-pr59/make-seed.mjs).
// Opening draw is a normal pickPool of 8. Later chunks mirror growEndlessPool:
// when two or fewer queued cards remain, top up 3 from the live map.
// A pass is quality 4 and a miss is quality 1, both on modeToSkill(card.mode)
// via updateSrsSkill — the same stamp the study runner writes. The no-miss
// checks keep every served word unmissed, so the review window is
// endlessReviewCooldown(poolSize). The miss checks are the one-return rule:
// cooldown 8, then exactly one jump-the-queue return, spent by any later grade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import hsk1Vocab from '../data/vocab-hsk1.json';
import { modeToSkill, pickPool } from './Study.jsx';
import { refreshIds, weakIds } from './data.js';
import { updateSrsSkill } from '../utils/srs.js';
import { clearCharLedgerForTests } from './charLedger.js';
import { _resetModeMixForTests } from './modeMix.js';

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

// Grade one shown card the way Study's runner does: updateSrsSkill on the
// single track modeToSkill(card.mode) rates. Quality 1 is Missed (lapse:
// reps 0, interval 0, nextReview = now). Quality 4 is Got it. The fake clock
// is already on `shownAt`, so lastSeen / nextReview differ by ~20s per card.
// `skill` overrides the track (cross-track regression only).
function gradeShownSrs(live, card, shownAt, quality, skill) {
  vi.setSystemTime(shownAt);
  const graded = skill || modeToSkill(card.mode);
  live[card.word.id] = updateSrsSkill(live[card.word.id], graded, quality);
  return graded;
}

function simulateEndless({
  cards,
  weakOnly = false,
  refreshOnly = false,
  opts = {},
  map = null,
  missAt = null,
  skillAt = null,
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
  const dealt = [];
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
    const n = shown.length + 1;
    const id = card.word.id;
    const missed = missAt != null && missAt.has(n);
    const override = skillAt instanceof Map ? skillAt.get(n) : skillAt?.[n];
    const wasWeak = new Set(weakIds(live)).has(id);
    const skill = gradeShownSrs(live, card, shownAt, missed ? 1 : 4, override || null);
    const leftWeak = missed && wasWeak && !new Set(weakIds(live)).has(id);
    shown.push(card);
    dealt.push({ n, id, missed, mode: card.mode, skill, leftWeak });
    shownAt += CARD_STEP_MS;
  }
  if (shown.length < cards) stalled = true;
  return { shown, cards: dealt, openingLength, stalled, live };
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

// 8-card miss cooldown means the next showing is at least 9 cards later.
// total − 12 leaves room for that cooldown plus the runner's top-up lookahead
// (refill 3 when ≤2 are queued), so a miss at n <= total − 12 must come back
// inside this sitting.
const MISS_RETURN_GAP = 9;
const MISS_ROOM = 12;
const FIXED_MISS_AT = new Set([4, 6, 11, 17, 23]);

function dumpCards(cards) {
  return cards.map((c) => {
    const hz = HANZI.get(c.id) || c.id;
    return `${c.n}${c.missed ? '!' : ''}:${hz}/${c.skill}`;
  }).join(' ');
}

function logMissCounts(label, cards, window) {
  const misses = cards.filter((c) => c.missed);
  const distinct = new Set(cards.map((c) => c.id)).size;
  const byId = new Map();
  for (const c of cards) byId.set(c.id, (byId.get(c.id) || 0) + 1);
  let maxAppearances = 0;
  for (const n of byId.values()) if (n > maxAppearances) maxAppearances = n;
  const returns = misses.map((m) => {
    const next = cards.find((c) => c.id === m.id && c.n > m.n);
    const hz = HANZI.get(m.id) || m.id;
    const back = next ? `${next.n}${next.missed ? '!' : ''}/${next.skill}` : 'NONE';
    const gap = next ? next.n - m.n : '-';
    return `${m.n}${hz}/${m.skill}->${back}(gap${gap}${m.leftWeak ? ',leftWeak' : ''})`;
  });
  const line = [
    'MISSCOUNTS',
    label,
    `shown=${cards.length}`,
    `distinct=${distinct}`,
    `misses=${misses.length}`,
    `maxAppearances=${maxAppearances}`,
    `window=${window}`,
    `leftWeak=${cards.filter((c) => c.leftWeak).length}`,
    `returns=${returns.join(',')}`,
  ].join(' ');
  console.log(line);
  return line;
}

// Ids that were missed are blanked with a unique token so a legal return
// (gap 9+) is not flagged, while unmissed ids keep their real card indexes.
function unmissedRepeat(cards, window) {
  const missedIds = new Set(cards.filter((c) => c.missed).map((c) => c.id));
  const ids = cards.map((c, i) => (missedIds.has(c.id) ? `\0${i}` : c.id));
  return maxRepeatViolation(ids, window);
}

function missAudit(cards, label) {
  const total = cards.length;
  const byId = new Map();
  for (const c of cards) {
    if (!byId.has(c.id)) byId.set(c.id, []);
    byId.get(c.id).push(c);
  }
  const problems = [];
  for (const [id, occ] of byId) {
    const hz = HANZI.get(id) || id;
    const misses = occ.filter((c) => c.missed);
    const appearances = occ.length;
    // A miss adds at most one return. Unmissed words are not capped at 1 here:
    // the review window is pool−1, so a 40-word weak set round-robins inside a
    // 40-card sitting. That second pass is checked with maxRepeatViolation
    // (min(eligible, 20)); a third showing is still a failure.
    if (misses.length > 0 && appearances > 1 + misses.length) {
      problems.push({ id, hz, kind: 'too-many', appearances, misses: misses.length, at: occ.map((c) => c.n) });
    }
    if (misses.length < 2 && appearances > 2) {
      problems.push({ id, hz, kind: 'more-than-twice', appearances, misses: misses.length, at: occ.map((c) => c.n) });
    }
    // A later miss is allowed only when that card IS the return of the previous miss.
    for (let i = 0; i < misses.length - 1; i++) {
      const nextOcc = occ.find((c) => c.n > misses[i].n);
      if (!nextOcc || nextOcc.n !== misses[i + 1].n) {
        problems.push({
          id, hz, kind: 'second-miss-not-the-return',
          miss: misses[i].n,
          nextMiss: misses[i + 1].n,
          nextOcc: nextOcc ? nextOcc.n : null,
        });
      }
    }
    const roomMisses = [];
    for (const m of misses) {
      const next = occ.find((c) => c.n > m.n);
      const room = m.n <= total - MISS_ROOM;
      if (!room) continue;
      roomMisses.push(m);
      if (!next) {
        problems.push({ id, hz, kind: 'no-return', n: m.n, total });
      } else if (next.n - m.n < MISS_RETURN_GAP) {
        problems.push({ id, hz, kind: 'too-soon', n: m.n, next: next.n, gap: next.n - m.n });
      }
    }
    // Every miss that had room adds exactly one later showing, and there is
    // no extra showing beyond that. A single miss with room → exactly twice.
    if (misses.length > 0 && roomMisses.length === misses.length && appearances !== 1 + misses.length) {
      problems.push({
        id, hz, kind: 'return-count',
        appearances, misses: misses.length, at: occ.map((c) => c.n),
      });
    }
  }
  if (problems.length) console.log(`SEQUENCE ${label} ${dumpCards(cards)}`);
  expect(problems).toEqual([]);
}

function assertMissRun(label, { cards = 40, window, missAt = FIXED_MISS_AT, ...sim } = {}) {
  const run = simulateEndless({ cards, missAt, ...sim });
  logMissCounts(label, run.cards, window);
  expect(run.stalled, dumpCards(run.cards)).toBe(false);
  expect(run.cards.length, dumpCards(run.cards)).toBe(cards);
  missAudit(run.cards, label);
  const bad = unmissedRepeat(run.cards, window);
  if (bad) console.log(`SEQUENCE ${label} ${dumpCards(run.cards)}`);
  expect(bad).toBeNull();
  return run;
}

// Review Learning's eligible set is not exported. Distinct ids a same-mode
// run actually serves is a lower bound; once that bound is ≥ 20 the repeat
// window is 20 either way.
function reviewLearningEligible() {
  const probe = simulateEndless({ cards: 40, opts: { reviewLearning: true } });
  let eligible = new Set(probe.shown.map((c) => c.word.id)).size;
  if (eligible < 20 && !probe.stalled) {
    const long = simulateEndless({ cards: 120, opts: { reviewLearning: true } });
    eligible = new Set(long.shown.map((c) => c.word.id)).size;
  }
  return eligible;
}

describe('Endless one-return misses on the QA seed', () => {
  it('Weak Endless returns every missed word once, even after it leaves weakIds', () => {
    const eligible = new Set(weakIds(qaSeed.srsMap)).size;
    const window = Math.min(eligible, 20);
    let missAt = FIXED_MISS_AT;
    let run = simulateEndless({ cards: 40, weakOnly: true, missAt });
    if (!run.cards.some((c) => c.leftWeak)) {
      // This seed is weak via recall ease. Miss recall-track cards so a miss
      // actually drops the word out of weakIds before its return is served.
      const chosen = [];
      for (const target of [4, 6, 11, 17, 23]) {
        const probe = simulateEndless({ cards: 40, weakOnly: true, missAt: new Set(chosen) });
        const pick = probe.cards.find((c) => (
          c.n >= target && c.n <= 40 - MISS_ROOM && c.skill === 'recall' && !chosen.includes(c.n)
        )) || probe.cards.find((c) => (
          c.n <= 40 - MISS_ROOM && c.skill === 'recall' && !chosen.includes(c.n)
        ));
        if (!pick) break;
        chosen.push(pick.n);
      }
      expect(chosen.length, dumpCards(run.cards)).toBeGreaterThan(0);
      missAt = new Set(chosen);
      run = simulateEndless({ cards: 40, weakOnly: true, missAt });
    }
    logMissCounts('weak-miss', run.cards, window);
    console.log(`MISSCOUNTS weak-miss positions=${[...missAt].join(',')} eligible=${eligible}`);
    expect(run.stalled, dumpCards(run.cards)).toBe(false);
    expect(run.cards.length, dumpCards(run.cards)).toBe(40);
    expect(run.cards.some((c) => c.leftWeak), dumpCards(run.cards)).toBe(true);
    missAudit(run.cards, 'weak-miss');
    const bad = unmissedRepeat(run.cards, window);
    if (bad) console.log(`SEQUENCE weak-miss ${dumpCards(run.cards)}`);
    expect(bad).toBeNull();
    const endWeak = new Set(weakIds(run.live));
    const missedIds = new Set(run.cards.filter((c) => c.missed).map((c) => c.id));
    for (const id of missedIds) {
      const occ = run.cards.filter((c) => c.id === id);
      const returned = occ.length >= 2;
      expect(endWeak.has(id) || returned, `${HANZI.get(id) || id} neither still weak nor returned`).toBe(true);
    }
  }, 90000);

  it('Review Learning Endless returns every missed word once', () => {
    const eligible = reviewLearningEligible();
    assertMissRun('review-miss', {
      opts: { reviewLearning: true },
      window: Math.min(eligible, 20),
    });
  }, 180000);

  it('Refresh Endless returns every missed word once', () => {
    const eligible = new Set(refreshIds(qaSeed.srsMap)).size;
    assertMissRun('refresh-miss', {
      refreshOnly: true,
      window: Math.min(eligible, 20),
    });
  }, 90000);

  it('Plain Endless returns every missed word once', () => {
    assertMissRun('plain-miss', { opts: { postPathExtra: true }, window: 20 });
  }, 90000);

  it('Smart Mix Endless returns every missed word once', () => {
    assertMissRun('smart-miss', { opts: {}, window: 20 });
  }, 90000);

  it('missing the return of card 4 brings that word back once more', () => {
    const probe = simulateEndless({
      cards: 40,
      opts: { postPathExtra: true },
      missAt: new Set([4]),
    });
    const first = probe.cards.find((c) => c.n === 4);
    expect(first?.missed, dumpCards(probe.cards)).toBe(true);
    const ret = probe.cards.find((c) => c.id === first.id && c.n > 4);
    expect(ret, dumpCards(probe.cards)).toBeTruthy();
    expect(ret.n - 4, dumpCards(probe.cards)).toBeGreaterThanOrEqual(MISS_RETURN_GAP);
    const total = Math.max(40, ret.n + MISS_ROOM);
    const run = simulateEndless({
      cards: total,
      opts: { postPathExtra: true },
      missAt: new Set([4, ret.n]),
    });
    logMissCounts('double-miss', run.cards, 20);
    expect(run.cards.length, dumpCards(run.cards)).toBe(total);
    const hits = run.cards.filter((c) => c.id === first.id);
    expect(hits.map((c) => c.n), dumpCards(run.cards)).toEqual([4, ret.n, expect.any(Number)]);
    expect(hits[1].n, dumpCards(run.cards)).toBe(ret.n);
    expect(hits[1].missed, dumpCards(run.cards)).toBe(true);
    expect(hits[2].missed, dumpCards(run.cards)).toBe(false);
    expect(hits[1].n - hits[0].n).toBeGreaterThanOrEqual(MISS_RETURN_GAP);
    expect(hits[2].n - hits[1].n).toBeGreaterThanOrEqual(MISS_RETURN_GAP);
    expect(hits).toHaveLength(3);
    missAudit(run.cards, 'double-miss');
  }, 90000);

  it('a word missed on one track and passed on another does not return within 20 cards', () => {
    const probe = simulateEndless({
      cards: 40,
      opts: { postPathExtra: true },
      missAt: new Set([4]),
    });
    const miss = probe.cards.find((c) => c.n === 4);
    expect(miss?.missed, dumpCards(probe.cards)).toBe(true);
    const natural = probe.cards.find((c) => c.id === miss.id && c.n > 4);
    expect(natural, dumpCards(probe.cards)).toBeTruthy();
    const other = TRACKS.find((s) => s !== miss.skill) || 'reading';
    const forceOther = natural.skill === miss.skill;
    const total = Math.max(40, natural.n + 20);
    const run = simulateEndless({
      cards: total,
      opts: { postPathExtra: true },
      missAt: new Set([4]),
      skillAt: forceOther ? new Map([[natural.n, other]]) : null,
    });
    logMissCounts('cross-track', run.cards, 20);
    const pass = run.cards.find((c) => c.id === miss.id && c.n > 4);
    expect(pass, dumpCards(run.cards)).toBeTruthy();
    expect(pass.missed, dumpCards(run.cards)).toBe(false);
    expect(pass.skill, dumpCards(run.cards)).not.toBe(miss.skill);
    const again = run.cards.filter((c) => c.id === miss.id && c.n > pass.n && c.n <= pass.n + 20);
    if (again.length) console.log(`SEQUENCE cross-track ${dumpCards(run.cards)}`);
    expect(again).toEqual([]);
    // The lapse on the missed track is still a lapse; the other track's
    // later lastSeen is what spent the return.
    const entry = run.live[miss.id];
    const lapsed = entry?.[miss.skill];
    expect(lapsed?.repetitions).toBe(0);
    expect(lapsed?.interval).toBe(0);
    const spent = TRACKS.some((k) => (
      k !== miss.skill
      && typeof entry?.[k]?.lastSeen === 'number'
      && entry[k].lastSeen > lapsed.nextReview + 1000
    ));
    expect(spent).toBe(true);
  }, 90000);
});
