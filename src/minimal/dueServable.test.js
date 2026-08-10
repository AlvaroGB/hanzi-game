// Guard: every word the UI counts as DUE must be one a session can actually
// serve. Otherwise the Home badge shows review debt the learner can never work
// off — a worse failure than under-counting.
//
// The shape at risk is a studied track with no scheduled date (repetitions > 0,
// nextReview === 0). isSkillCardDue treats it as due, so dueCount counts it —
// but pickPool's dueScore only considers tracks with a TRUTHY nextReview, so it
// never reaches the `studiedWithDue` bucket. It is rescued instead by
// `introducedUngraded` (any card with dueScore === null and lastSeen > 0, which
// a graded card always has) and folded into the studied portion of the blend.
// These tests pin that rescue: tighten introducedUngraded and the due badge
// silently becomes unclearable.
//
// The state is reachable via healSrsCard (NaN/negative nextReview → 0 with
// repetitions untouched) and via toMultiEntry upgrading a legacy v6 flat card.

import { describe, expect, it } from 'vitest';
import { pickPool } from './Study.jsx';
import { dueCount } from './data.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { ensureHskLevels, ALL_VOCAB } from '../constants/vocabData.js';

await ensureHskLevels([1, 2, 3]);

const DAY = 86400000;
const now = Date.now();
const hsk1 = ALL_VOCAB.filter((v) => v.hsk === 1);
const target = hsk1.find((v) => [...v.hanzi].length === 1);

const card = (over) => {
  const e = newMultiSrsEntry();
  e.recall = { ...e.recall, ...over };
  e.lastSeen = over.lastSeen || 0;
  e.everCorrect = (over.repetitions || 0) > 0;
  e.introduced = true;
  return e;
};

// Graded at least once, then lost its review date (healed corruption / legacy
// upgrade). This is the shape under test.
const unscheduledStudied = () => card({
  repetitions: 3, interval: 5, nextReview: 0, lastSeen: now - 60 * DAY,
});

// A plainly overdue word — the control.
const overdue = () => card({
  repetitions: 3, interval: 5, nextReview: now - 60 * DAY, lastSeen: now - 60 * DAY,
});

// 20 studied words that are NOT due for a month. Lifts the account out of the
// newcomer ramp (which reserves most slots for brand-new vocabulary) without
// competing with the target for the due slots.
const ballast = Object.fromEntries(
  hsk1.filter((v) => v.id !== target.id).slice(0, 20).map((v) => [
    v.id,
    card({ repetitions: 4, interval: 10, nextReview: now + 30 * DAY, lastSeen: now - 20 * DAY }),
  ]),
);

// pickPool returns CARDS ({ mode, word, … }), not vocab objects.
const serves = (entry) => {
  const pool = pickPool([1, 2, 3], { ...ballast, [target.id]: entry }, 12);
  return pool.some((c) => c.word?.id === target.id);
};

describe('a due word is always servable', () => {
  it('the counter reports the unscheduled-but-studied word as due', () => {
    expect(dueCount({ [target.id]: unscheduledStudied() })).toBe(1);
  });

  it('pickPool serves it, so the due badge can be cleared', () => {
    // pickPool is randomised; a word this overdue must survive every draw.
    for (let i = 0; i < 20; i += 1) expect(serves(unscheduledStudied())).toBe(true);
  });

  it('it is served just as reliably as a normally overdue word', () => {
    for (let i = 0; i < 20; i += 1) expect(serves(overdue())).toBe(true);
  });
});
