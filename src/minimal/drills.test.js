import { describe, it, expect } from 'vitest';
import {
  DRILLS, LAST_UNLOCK, getDrill, drillState, isDrillUnlocked,
  drillsForSkill, liveModesForSkill, unlockedDrillCountForSkill,
  liveDrillCountForSkill, drillUnlockAt, drillFocusAt, isDrillFocusUnlocked,
  unlockedLiveDrills, nextLockedDrill, pickHomeDrillShelf, HOME_DRILL_CAPACITY,
  HOME_DRILL_ROW, normalizePinnedDrillIds, togglePinnedDrill,
  drillReady, drillPickerState, pickFeaturedDrills,
} from './drills.js';
import { modeToSkill, SELF_GRADED_MODES } from './Study.jsx';
import { NUMBER_TIME_DIGITS } from '../utils/numberDictation.js';

const SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

describe('drills registry', () => {
  it('every skill has at least one unlockAt:0 baseline drill available from day one', () => {
    for (const key of SKILL_KEYS) {
      const baselines = DRILLS.filter(
        d => d.status === 'live' && d.unlockAt === 0 && d.skills.includes(key)
      );
      expect(baselines.length, `skill "${key}" has no baseline drill`).toBeGreaterThan(0);
    }
  });

  it('a brand-new learner (0 studied) can launch a drill for every skill', () => {
    for (const key of SKILL_KEYS) {
      const unlocked = DRILLS.filter(d => d.skills.includes(key) && isDrillUnlocked(d, 0));
      expect(unlocked.length, `skill "${key}" starts with nothing to practise`).toBeGreaterThan(0);
    }
  });

  it('the unlock ladder spans 0 → LAST_UNLOCK with the last drill at the end', () => {
    const maxUnlock = Math.max(...DRILLS.map(d => d.unlockAt));
    expect(maxUnlock).toBe(LAST_UNLOCK);
    expect(DRILLS.some(d => d.unlockAt === 0)).toBe(true);
  });

  it('milestones are strictly increasing (no two live drills share an unlock count)', () => {
    const nonZero = DRILLS.map(d => d.unlockAt).filter(n => n > 0).sort((a, b) => a - b);
    for (let i = 1; i < nonZero.length; i++) {
      expect(nonZero[i], `milestone ${nonZero[i]} after ${nonZero[i - 1]}`).toBeGreaterThan(nonZero[i - 1]);
    }
  });

  it('every drill is reachable within the HSK 1–3 corpus (no dead content)', () => {
    const STUDYABLE_CEILING = 2503;
    const maxUnlock = Math.max(...DRILLS.map(d => d.unlockAt));
    expect(maxUnlock).toBeLessThan(STUDYABLE_CEILING);
  });

  it('ids are unique', () => {
    const ids = DRILLS.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('trial-first: first unlock lands early enough to fire in week 1 for light users', () => {
    // Light user ~3 meanings/day → day 7 ≈ 21 meanings; first unlock must be ≤ 21.
    const firstUnlock = Math.min(...DRILLS.map(d => d.unlockAt).filter(n => n > 0));
    expect(firstUnlock).toBeLessThanOrEqual(21);
    // But not day-0 firehose — still after a few successful meanings.
    expect(firstUnlock).toBeGreaterThanOrEqual(8);
  });

  it('first-month core toolkit: cloze (or earlier toolkit end) by ~160 meanings', () => {
    // Regular @5/day × 30d ≈ 150 meanings; dictation/builder/cloze should be in reach.
    expect(drillUnlockAt(getDrill('dictation'))).toBeLessThanOrEqual(160);
    expect(drillUnlockAt(getDrill('sentence-builder'))).toBeLessThanOrEqual(160);
    expect(drillUnlockAt(getDrill('cloze'))).toBeLessThanOrEqual(200);
  });

  it('grammar unlocks in the mid ladder after sentence drills, not at the ceiling', () => {
    const g = drillUnlockAt(getDrill('grammar'));
    expect(g).toBeGreaterThan(drillUnlockAt(getDrill('cloze')));
    expect(g).toBeLessThan(drillUnlockAt(getDrill('measure-word')));
    expect(g).toBeLessThanOrEqual(200);
  });

  it('L1→Chinese lane unlocks early (recall word, pick character, assemble word)', () => {
    expect(drillUnlockAt(getDrill('recall-produce'))).toBe(8);
    expect(drillUnlockAt(getDrill('pick-character'))).toBeLessThanOrEqual(40);
    expect(drillUnlockAt(getDrill('assemble-word'))).toBeLessThanOrEqual(130);
    expect(drillUnlockAt(getDrill('assemble-word'))).toBeGreaterThan(drillUnlockAt(getDrill('dictation')));
    expect(getDrill('assemble-word').skills[0]).toBe('production');
  });
});

describe('drillState', () => {
  it('baseline drills are always unlocked, even at 0 items studied', () => {
    expect(drillState(getDrill('recall'), 0)).toBe('unlocked');
    expect(drillState(getDrill('read-context'))).toBe('unlocked');
    expect(drillState(getDrill('writing'), 0)).toBe('unlocked');
  });

  it('focusAt keeps sentence and production homework locked at 0 words', () => {
    expect(isDrillFocusUnlocked(getDrill('recall'), 0)).toBe(true);
    expect(isDrillFocusUnlocked(getDrill('listening'), 0)).toBe(true);
    expect(isDrillFocusUnlocked(getDrill('tone-gym'), 0)).toBe(true);
    expect(isDrillFocusUnlocked(getDrill('read-context'), 0)).toBe(false);
    expect(isDrillFocusUnlocked(getDrill('say-it'), 0)).toBe(false);
    expect(isDrillFocusUnlocked(getDrill('writing'), 0)).toBe(false);
    expect(isDrillFocusUnlocked(getDrill('sentence-bloom'), 0)).toBe(false);
    expect(isDrillFocusUnlocked(getDrill('read-context'), 4)).toBe(true);
    expect(isDrillFocusUnlocked(getDrill('sentence-bloom'), 10)).toBe(true);
    expect(drillFocusAt(getDrill('read-context'))).toBe(4);
    expect(drillFocusAt(getDrill('recall'))).toBe(0);
  });

  it('a not-yet-ported (soon) drill is never launchable, regardless of progress', () => {
    const fake = { id: '__fake__', status: 'soon', unlockAt: 0, skills: ['reading'], mode: 'fake' };
    expect(drillState(fake, 99999)).toBe('soon');
    expect(isDrillUnlocked(fake, 99999)).toBe(false);
  });

  it('tiered drills stay locked until enough items are studied', () => {
    const opposites = getDrill('opposites');
    const need = drillUnlockAt(opposites);
    expect(drillState(opposites, need - 1)).toBe('locked');
    expect(drillState(opposites, need)).toBe('unlocked');
  });

  it('a later drill needs more practice than an earlier one', () => {
    const opposites = getDrill('opposites');
    const synonym = getDrill('synonym');
    expect(drillUnlockAt(synonym)).toBeGreaterThan(drillUnlockAt(opposites));
    const mid = drillUnlockAt(opposites);
    expect(isDrillUnlocked(opposites, mid)).toBe(true);
    expect(isDrillUnlocked(synonym, mid)).toBe(false);
  });
});

describe('modeToSkill ↔ drills registry (feedback integrity)', () => {
  it('every live study drill grades exactly its primary skill (skills[0])', () => {
    for (const d of DRILLS) {
      if (d.status !== 'live' || d.launch !== 'study' || !d.mode) continue;
      expect(d.skills?.length, d.id).toBeGreaterThan(0);
      expect(modeToSkill(d.mode), `${d.id} (${d.mode})`).toBe(d.skills[0]);
    }
  });

  it('multi-skill live study drills list genuine secondary skills for soft credit', () => {
    const multi = DRILLS.filter(
      (d) => d.status === 'live' && d.launch === 'study' && d.mode && d.skills.length > 1,
    );
    expect(multi.length).toBeGreaterThan(0);
    for (const d of multi) {
      expect(d.skills[0], d.id).toBe(modeToSkill(d.mode));
      for (const s of d.skills.slice(1)) {
        expect(SKILL_KEYS, `${d.id} secondary ${s}`).toContain(s);
        expect(s, `${d.id} duplicates primary`).not.toBe(d.skills[0]);
      }
    }
  });

  it('SELF_GRADED_MODES only contains live study modes that grade via MC', () => {
    for (const mode of SELF_GRADED_MODES) {
      const d = DRILLS.find(x => x.mode === mode && (x.status === 'live' || x.status === 'hidden'));
      expect(d, `orphan self-graded mode ${mode}`).toBeTruthy();
    }
  });
});

describe('pickFeaturedDrills (Today featured trio)', () => {
  it('returns up to 3 unlocked drills with distinct primary skills', () => {
    const picked = pickFeaturedDrills(0, null, { count: 3, seed: 42 });
    expect(picked).toHaveLength(3);
    const skills = picked.map(d => d.skills[0]);
    expect(new Set(skills).size).toBe(3);
    for (const d of picked) {
      expect(isDrillUnlocked(d, 0)).toBe(true);
      expect(d.status).toBe('live');
    }
  });

  it('is stable for a given seed', () => {
    const a = pickFeaturedDrills(0, null, { count: 3, seed: 20260725 }).map(d => d.id);
    const b = pickFeaturedDrills(0, null, { count: 3, seed: 20260725 }).map(d => d.id);
    expect(a).toEqual(b);
  });

  it('honours excludeIds (e.g. Tone Gym already on the hero)', () => {
    const picked = pickFeaturedDrills(0, null, {
      count: 3,
      seed: 1,
      excludeIds: ['tone-gym'],
    });
    expect(picked.every(d => d.id !== 'tone-gym')).toBe(true);
  });

  it('only includes drills unlocked at the given progress', () => {
    // At 0 studied, no unlockAt>0 drill should appear.
    const picked = pickFeaturedDrills(0, null, { count: 3, seed: 99 });
    expect(picked.every(d => d.unlockAt === 0)).toBe(true);
  });

  it('does not feature sentence homework at 0 studied', () => {
    const picked = pickFeaturedDrills(0, null, { count: 6, seed: 99 });
    const ids = picked.map((d) => d.id);
    expect(ids).not.toContain('read-context');
    expect(ids).not.toContain('sentence-bloom');
    expect(ids).not.toContain('say-it');
    expect(ids).not.toContain('writing');
    expect(ids).not.toContain('next-word');
  });
  it('Next word is open in the catalogue from the first session', () => {
    const drill = getDrill('next-word');
    expect(drillFocusAt(drill)).toBe(0);
    expect(isDrillFocusUnlocked(drill, 0)).toBe(true);
    expect(drillUnlockAt(drill)).toBeGreaterThan(0);
  });
});

describe('pickHomeDrillShelf (Today 6×3 wall)', () => {
  it('fills an 18-tile shelf with a mix of unlocked and locked drills', () => {
    const shelf = pickHomeDrillShelf(0, { seed: 20260813 });
    expect(shelf).toHaveLength(HOME_DRILL_CAPACITY);
    const unlocked = shelf.filter((s) => !s.locked);
    const locked = shelf.filter((s) => s.locked);
    expect(unlocked.length).toBeGreaterThan(0);
    expect(locked.length).toBeGreaterThan(0);
    expect(unlocked.every((s) => isDrillFocusUnlocked(s.drill, 0))).toBe(true);
    expect(locked.every((s) => !isDrillFocusUnlocked(s.drill, 0))).toBe(true);
  });

  it('does not park every unlocked drill in the first row', () => {
    const seeds = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
    const mixed = seeds.filter((seed) => {
      const row = pickHomeDrillShelf(0, { seed }).slice(0, 6);
      return row.some((s) => s.locked) && row.some((s) => !s.locked);
    });
    expect(mixed.length).toBeGreaterThan(seeds.length / 2);
  });

  it('reshuffles order across seeds', () => {
    const a = pickHomeDrillShelf(0, { seed: 1 }).map((s) => s.drill.id);
    const b = pickHomeDrillShelf(0, { seed: 99 }).map((s) => s.drill.id);
    expect(a).not.toEqual(b);
  });

  it('keeps pinned drills in the first row and does not repeat them', () => {
    const pins = ['recall', 'listening', 'tone-gym'];
    const shelf = pickHomeDrillShelf(0, { seed: 3, pinnedIds: pins });
    expect(shelf).toHaveLength(HOME_DRILL_CAPACITY);
    expect(shelf.slice(0, pins.length).map((s) => s.drill.id)).toEqual(pins);
    expect(shelf.slice(0, pins.length).every((s) => s.pinned)).toBe(true);
    expect(shelf.filter((s) => s.drill.id === 'recall')).toHaveLength(1);
  });

  it('stores at most one row of pins, newest last', () => {
    const mem = new Map();
    const prev = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
    };
    try {
      const ids = ['recall', 'listening', 'tone-gym', 'writing', 'say-it', 'read-context', 'next-word'];
      let stored = [];
      for (const id of ids) stored = togglePinnedDrill(id);
      expect(stored).toHaveLength(HOME_DRILL_ROW);
      expect(stored[stored.length - 1]).toBe('next-word');
      expect(stored).not.toContain('recall');
      expect(togglePinnedDrill('next-word')).not.toContain('next-word');
      expect(normalizePinnedDrillIds(['nope', 'recall', 'recall', 'listening'])).toEqual(['recall', 'listening']);
    } finally {
      globalThis.localStorage = prev;
    }
  });

  it('still teases locked drills after many unlocks', () => {
    const shelf = pickHomeDrillShelf(200, { seed: 7 });
    const locked = shelf.filter((s) => s.locked);
    expect(shelf).toHaveLength(HOME_DRILL_CAPACITY);
    expect(locked.length).toBeGreaterThan(0);
  });
});

describe('data-readiness gate (drillReady / drillPickerState)', () => {
  const nt = getDrill('number-time');
  const need = drillUnlockAt(nt);
  const allDigits = new Set(NUMBER_TIME_DIGITS);

  it('the number-time drill carries a readiness predicate and a hint', () => {
    expect(typeof nt.requiresReady).toBe('function');
    expect(typeof nt.readyHint).toBe('string');
    expect(nt.readyHint.length).toBeGreaterThan(0);
  });

  it('drillReady needs the number words: false without the digits, true with them', () => {
    expect(drillReady(nt, new Set())).toBe(false);
    expect(drillReady(nt, null)).toBe(false);
    expect(drillReady(nt, allDigits)).toBe(true);
  });

  it('a drill with no readiness predicate is ready under the legacy gate', () => {
    expect(drillReady(getDrill('recall'), null)).toBe(true);
    expect(drillReady(getDrill('recall'), new Set())).toBe(true);
  });

  it('count-unlocked but prereq-blocked reads as LOCKED, not launchable', () => {
    expect(drillState(nt, need)).toBe('unlocked');
    expect(drillPickerState(nt, need, new Set())).toBe('locked');
  });

  it('unlocks once BOTH the count and the number words are met', () => {
    expect(drillPickerState(nt, need, allDigits)).toBe('unlocked');
  });

  it('stays locked below the count milestone even with the digits studied', () => {
    expect(drillPickerState(nt, need - 1, allDigits)).toBe('locked');
  });

  it('leaves ungated drills exactly as drillState would', () => {
    expect(drillPickerState(getDrill('recall'), 0, new Set())).toBe('unlocked');
    expect(drillPickerState(getDrill('opposites'), 0, new Set())).toBe('locked');
  });

  it('locks Read in context in the picker until focusAt even though unlockAt is 0', () => {
    expect(drillState(getDrill('read-context'), 0)).toBe('unlocked');
    expect(drillPickerState(getDrill('read-context'), 0, new Set())).toBe('locked');
    expect(drillPickerState(getDrill('read-context'), 4, new Set())).toBe('unlocked');
  });

  it('look-alikes / match twins stay locked until a confusable single is studied', () => {
    const la = getDrill('look-alikes');
    const mt = getDrill('lookalike-match');
    expect(typeof la.requiresReady).toBe('function');
    expect(typeof mt.requiresReady).toBe('function');
    expect(drillReady(la, new Set())).toBe(false);
    expect(drillPickerState(la, drillUnlockAt(la), new Set())).toBe('locked');
    expect(drillPickerState(mt, drillUnlockAt(mt), new Set())).toBe('locked');
  });
});

describe('unlockedLiveDrills / nextLockedDrill', () => {
  it('a fresh learner has only the baselines, and a clear next target', () => {
    const unlocked = unlockedLiveDrills(0);
    expect(unlocked.every(d => drillFocusAt(d) === 0)).toBe(true);
    expect(unlocked.length).toBeGreaterThan(0);
    const next = nextLockedDrill(0);
    const expected = DRILLS
      .filter(d => d.status === 'live' && drillFocusAt(d) > 0)
      .sort((a, b) => drillFocusAt(a) - drillFocusAt(b) || a.unlockAt - b.unlockAt)[0];
    expect(next.id).toBe(expected.id);
  });

  it('every live drill is unlocked at LAST_UNLOCK, and there is no next target', () => {
    const liveCount = DRILLS.filter(d => d.status === 'live').length;
    expect(unlockedLiveDrills(LAST_UNLOCK).length).toBe(liveCount);
    expect(nextLockedDrill(LAST_UNLOCK)).toBe(null);
  });

  it('unlockedLiveDrills grows monotonically as items studied rises', () => {
    expect(unlockedLiveDrills(0).length).toBeLessThan(unlockedLiveDrills(100).length);
  });
});

describe('liveModesForSkill (unlock-aware)', () => {
  it('a fresh reading learner only gets the baseline reading mode', () => {
    expect(liveModesForSkill('reading', 0)).toEqual(['reading']);
  });

  it('opposites/synonym join the reading blend once earned', () => {
    const modes = liveModesForSkill('reading', 9999);
    expect(modes).toContain('reading');
    expect(modes).toContain('antonym');
    expect(modes).toContain('synonym');
    expect(modes).toContain('cloze');
  });

  it('never surfaces a soon (unported) drill in any skill blend', () => {
    const soonModes = new Set(DRILLS.filter(d => d.status !== 'live' && d.mode).map(d => d.mode));
    for (const key of SKILL_KEYS) {
      for (const m of liveModesForSkill(key, 9999)) {
        expect(soonModes.has(m), `soon mode "${m}" leaked into ${key}`).toBe(false);
      }
    }
  });
});

describe('drill counts', () => {
  it('unlocked count rises toward the live ceiling as items are studied', () => {
    const fresh = unlockedDrillCountForSkill('reading', 0);
    const earned = unlockedDrillCountForSkill('reading', 9999);
    const ceiling = liveDrillCountForSkill('reading');
    expect(fresh).toBeLessThan(earned);
    expect(earned).toBe(ceiling);
  });
});

describe('drillsForSkill ordering', () => {
  it('lists live drills baseline-first (by unlockAt), then soon', () => {
    const reading = drillsForSkill('reading');
    const live = reading.filter(d => d.status === 'live');
    const unlocks = live.map(d => d.unlockAt);
    expect(unlocks).toEqual([...unlocks].sort((a, b) => a - b));
    const firstSoon = reading.findIndex(d => d.status !== 'live');
    const lastLive = reading.map(d => d.status).lastIndexOf('live');
    if (firstSoon !== -1) expect(firstSoon).toBeGreaterThan(lastLive);
  });
});
