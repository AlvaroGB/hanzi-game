import { describe, it, expect, beforeEach } from 'vitest';
import {
  collectNewlyUnlockedDrills, seedDrillBaseline,
  collectStreakMilestone, seedStreakBaseline,
  collectHskBeaten, seedHskBaseline,
  logTaleUnlocks, getNotificationLog, unreadNotificationCount,
  markNotificationRead, markAllNotificationsRead,
  isDrillNew, markDrillPractised, getNewDrills, hasPractisedDrill, seedNotificationLogIfEmpty,
  collectRustyReads, RUSTY_AFTER_DAYS,
  collectWelcome, seedWelcomeBaseline,
  logToneGymMilestone,
} from './notifications.js';
import { unlockedLiveDrills, drillFocusAt } from './drills.js';
import { NUMBER_TIME_DIGITS } from '../utils/numberDictation.js';

// In-memory localStorage so the announce/log persistence is exercised (vitest
// runs in node, which has no localStorage of its own).
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('drill-unlock notifications', () => {
  it('announces each newly-unlocked live drill exactly once, incrementally', () => {
    // Start fresh: only the baselines are unlocked.
    const baselines = collectNewlyUnlockedDrills(0);
    expect(baselines.length).toBe(unlockedLiveDrills(0).length);
    expect(baselines.every(d => drillFocusAt(d) === 0)).toBe(true);
    // Re-checking at the same count yields nothing new.
    expect(collectNewlyUnlockedDrills(0)).toEqual([]);
    // Crossing to 80 surfaces every live non-baseline drill unlocked by 80, in
    // unlock order — derived from the registry so it survives ladder retuning.
    const expected = unlockedLiveDrills(80).filter(d => drillFocusAt(d) > 0).map(d => d.id);
    expect(expected.length).toBeGreaterThan(0);
    const crossed = collectNewlyUnlockedDrills(80).map(d => d.id);
    expect(crossed).toEqual(expected);
  });

  it('seedDrillBaseline records the baseline silently (no log entries for a returning learner)', () => {
    seedDrillBaseline(300);                 // returning user already past several unlocks
    expect(getNotificationLog()).toEqual([]);       // nothing logged
    expect(collectNewlyUnlockedDrills(300)).toEqual([]); // already announced
  });

  it('logs each unlocked drill as a persistent, navigable notification', () => {
    collectNewlyUnlockedDrills(250);        // past opposites (and more)
    const log = getNotificationLog();
    expect(log.length).toBeGreaterThan(0);
    const opp = log.find(n => n.key === 'drill:opposites');
    expect(opp).toBeTruthy();
    expect(opp.kind).toBe('drill-unlock');
    expect(opp.nav).toEqual({ type: 'drill', id: 'opposites' });
    expect(opp.read).toBe(false);
    // The icon takes the drill's own skill colour (opposites is a reading drill),
    // matching how All-drills paints it — not a single hardcoded colour.
    expect(opp.accent).toBe('var(--mn-skill-reading)');
  });

  it('colours each drill-unlock icon by that drill\'s primary skill', () => {
    // Cross far enough to unlock drills across several skills.
    collectNewlyUnlockedDrills(300);
    const log = getNotificationLog();
    const production = log.find(n => n.key === 'drill:say-it');
    if (production) expect(production.accent).toBe('var(--mn-skill-production)');
    const radical = log.find(n => n.key === 'drill:radical-recall');
    if (radical) expect(radical.accent).toBe('var(--mn-skill-writing)');
    // No drill-unlock notification is the old hardcoded reading colour unless it
    // genuinely is a reading drill.
    for (const n of log.filter(x => x.kind === 'drill-unlock')) {
      expect(typeof n.accent).toBe('string');
      expect(n.accent.startsWith('var(--mn-skill-')).toBe(true);
    }
  });

  it('holds back a data-gated drill (number-time) until its words are studied', () => {
    // Past number-time's milestone but the digit words are NOT studied:
    // with a studiedSet supplied, it must NOT announce yet…
    const noDigits = new Set(['foo', 'bar']);
    const crossed = collectNewlyUnlockedDrills(200, { studiedSet: noDigits }).map(d => d.id);
    expect(crossed).not.toContain('number-time');
    // …and because it was held back (not just unlogged), a later pass once the
    // digits ARE studied announces it for real.
    const withDigits = new Set([...noDigits, ...NUMBER_TIME_DIGITS]);
    const later = collectNewlyUnlockedDrills(200, { studiedSet: withDigits }).map(d => d.id);
    expect(later).toContain('number-time');
  });

  it('never double-logs the same drill even as more are earned', () => {
    collectNewlyUnlockedDrills(0);          // baselines
    collectNewlyUnlockedDrills(1050);       // adds opposites, synonym, and more
    const keys = getNotificationLog().map(n => n.key);
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);  // no duplicates
    expect(keys).toContain('drill:opposites');
    expect(keys).toContain('drill:synonym');
  });
});

describe('streak-milestone notifications', () => {
  it('logs the highest milestone crossed, once', () => {
    expect(collectStreakMilestone(2)).toBe(null);   // below the first milestone
    expect(collectStreakMilestone(7)).toBe(7);       // crosses 3 and 7 → celebrate 7
    expect(collectStreakMilestone(7)).toBe(null);    // same day count, nothing new
    const streak = getNotificationLog().find(n => n.kind === 'streak');
    expect(streak.key).toBe('streak:7');
    expect(streak.title).toMatch(/7-day streak/);
    expect(streak.nav).toBe(null);                   // a pure celebration, no target
    // 3 and 7 already announced — only a NEW milestone re-fires.
    expect(collectStreakMilestone(8)).toBe(null);
    expect(collectStreakMilestone(14)).toBe(14);
  });

  it('seedStreakBaseline records a returning learner\'s milestones silently', () => {
    seedStreakBaseline(30);                  // already on a 30-day streak
    expect(getNotificationLog()).toEqual([]);
    expect(collectStreakMilestone(30)).toBe(null);
  });
});

describe('HSK-beat notifications', () => {
  it('logs each newly-beaten level once and returns the fresh ones', () => {
    expect(collectHskBeaten([])).toEqual([]);        // nothing mastered yet
    expect(collectHskBeaten([1])).toEqual([1]);       // HSK 1 just beaten
    expect(collectHskBeaten([1])).toEqual([]);        // already announced
    const hsk = getNotificationLog().find(n => n.kind === 'hsk-beat');
    expect(hsk.key).toBe('hsk:1');
    expect(hsk.title).toMatch(/Ready for HSK 2/);
    expect(hsk.nav).toEqual({ type: 'tab', id: 'stats' });
    // A later level fires on its own; the earlier one doesn't re-fire.
    expect(collectHskBeaten([1, 2])).toEqual([2]);
  });

  it('seedHskBaseline records already-beaten levels silently', () => {
    seedHskBaseline([1, 2]);                  // returning learner already past these
    expect(getNotificationLog()).toEqual([]);
    expect(collectHskBeaten([1, 2])).toEqual([]);
  });
});

describe('tale-unlock notifications', () => {
  it('logs fresh tales as navigable entries and dedups repeats', () => {
    logTaleUnlocks([{ id: 's1', title: '小猫', titleEn: 'The Kitten' }]);
    logTaleUnlocks([{ id: 's1', title: '小猫', titleEn: 'The Kitten' }]); // repeat → no-op
    const tales = getNotificationLog().filter(n => n.kind === 'tale-unlock');
    expect(tales.length).toBe(1);
    expect(tales[0].nav).toEqual({ type: 'tale', id: 's1' });
    expect(tales[0].body).toContain('The Kitten');
  });
});

describe('"New" drill flagging', () => {
  it('flags real unlocks New until practised, never baselines', () => {
    // Baseline seed is silent → nothing flagged New.
    seedDrillBaseline(0);
    expect(getNewDrills()).toEqual([]);
    // Crossing a real milestone flags the earned drills New.
    collectNewlyUnlockedDrills(250);
    expect(isDrillNew('opposites')).toBe(true);
    // Practising spends the novelty; re-collecting doesn't re-flag.
    markDrillPractised('opposites');
    expect(isDrillNew('opposites')).toBe(false);
    collectNewlyUnlockedDrills(250);
    expect(isDrillNew('opposites')).toBe(false);
  });

  it('durably suppresses New once ever practised, even if the new-list is re-populated', () => {
    // Learner practises a drill (marks it practised even before it was ever flagged).
    markDrillPractised('opposites');
    expect(hasPractisedDrill('opposites')).toBe(true);
    expect(isDrillNew('opposites')).toBe(false);
    // A later unlock scan tries to (re-)add it to the new-list — it must be ignored.
    collectNewlyUnlockedDrills(250);
    expect(getNewDrills()).not.toContain('opposites');
    expect(isDrillNew('opposites')).toBe(false);
    // Even a raw storage re-seed of the transient new-list can't resurrect New:
    // the ever-practised set gates both isDrillNew and getNewDrills.
    localStorage.setItem('hanzi_drills_new', JSON.stringify(['opposites']));
    expect(isDrillNew('opposites')).toBe(false);
    expect(getNewDrills()).not.toContain('opposites');
  });

  it('gates the in-session banner: shows only for a genuinely-new, never-practised drill', () => {
    // Banner-gate = the exact condition Study.jsx checks before showing the
    // "New drill unlocked" banner: flagged New AND never practised.
    const bannerShows = (id) => isDrillNew(id);
    collectNewlyUnlockedDrills(250);            // opposites earned → flagged New
    expect(bannerShows('opposites')).toBe(true);
    markDrillPractised('opposites');            // first practise fires the banner once
    expect(bannerShows('opposites')).toBe(false); // and never again
    collectNewlyUnlockedDrills(250);             // re-scan can't bring it back
    expect(bannerShows('opposites')).toBe(false);
  });
});

describe('never-empty notifications box', () => {
  it('backfills earned drills as READ entries when the log is empty', () => {
    seedDrillBaseline(0);                 // announce baselines silently
    expect(getNotificationLog()).toEqual([]);
    seedNotificationLogIfEmpty(0);
    const log = getNotificationLog();
    expect(log.length).toBeGreaterThan(0);
    expect(log.every(n => n.read)).toBe(true);    // not highlighted as new
    expect(unreadNotificationCount()).toBe(0);
  });

  it('does nothing once the log already has entries', () => {
    logTaleUnlocks([{ id: 's1', title: '小猫', titleEn: 'The Kitten' }]);
    const before = getNotificationLog();
    seedNotificationLogIfEmpty(1000);
    expect(getNotificationLog()).toEqual(before);  // untouched
  });
});

describe('first-run welcome notification', () => {
  it('logs exactly one study-nav welcome for a fresh learner, once', () => {
    // A brand-new learner (no reps) gets the welcome nudge.
    expect(collectWelcome({ hasStudied: false })).toBe(true);
    const welcome = getNotificationLog().filter(n => n.kind === 'welcome');
    expect(welcome.length).toBe(1);
    expect(welcome[0].key).toBe('welcome:first-study');
    expect(welcome[0].nav).toEqual({ type: 'study' });
    expect(welcome[0].read).toBe(false);            // unread → stands out
    // Announced-once: re-collecting (remount/refresh) never re-fires.
    expect(collectWelcome({ hasStudied: false })).toBe(false);
    expect(getNotificationLog().filter(n => n.kind === 'welcome').length).toBe(1);
  });

  it('never shows for a learner who has already studied', () => {
    // The mount seed derives hasStudied from the snapshot: a returning learner
    // with reps is silently baselined and never sees the card…
    seedWelcomeBaseline(true);
    expect(getNotificationLog()).toEqual([]);
    expect(collectWelcome({ hasStudied: true })).toBe(false);
    expect(collectWelcome({ hasStudied: false })).toBe(false); // flag already set
    expect(getNotificationLog().filter(n => n.kind === 'welcome')).toEqual([]);
  });

  it('a direct collect for an already-studying learner logs nothing but seals it', () => {
    // Even without the explicit seed, passing hasStudied suppresses the card and
    // marks it announced so it can never surface later.
    expect(collectWelcome({ hasStudied: true })).toBe(false);
    expect(getNotificationLog()).toEqual([]);
    expect(collectWelcome({ hasStudied: false })).toBe(false);
    expect(getNotificationLog()).toEqual([]);
  });

  it('seedWelcomeBaseline is a no-op for a fresh learner, leaving the nudge available', () => {
    seedWelcomeBaseline(false);                     // fresh user → nothing sealed
    expect(getNotificationLog()).toEqual([]);
    expect(collectWelcome({ hasStudied: false })).toBe(true);
    expect(getNotificationLog().filter(n => n.kind === 'welcome').length).toBe(1);
  });
});

describe('the unified log: ordering + read state', () => {
  it('returns entries newest-first and tracks unread/read', () => {
    collectNewlyUnlockedDrills(0);
    logTaleUnlocks([{ id: 's1', title: '小猫', titleEn: 'The Kitten' }]);
    const log = getNotificationLog();
    // Newest first: the tale was logged last.
    expect(log[0].key).toBe('tale:s1');
    const unread = unreadNotificationCount();
    expect(unread).toBe(log.length);
    markNotificationRead('tale:s1');
    expect(unreadNotificationCount()).toBe(unread - 1);
    expect(getNotificationLog().find(n => n.key === 'tale:s1').read).toBe(true);
    markAllNotificationsRead();
    expect(unreadNotificationCount()).toBe(0);
  });
});

describe('Tone Gym milestone notifications', () => {
  it('logs a unit pass once, with the phonetics accent and a tones nav', () => {
    logToneGymMilestone({ unitId: 'initials' });
    logToneGymMilestone({ unitId: 'initials' });   // dedup by key → no-op
    const entries = getNotificationLog().filter(n => n.kind === 'tonegym');
    expect(entries.length).toBe(1);
    const e = entries[0];
    expect(e.key).toBe('tonegym-unit:initials');
    expect(e.title).toBe('Tone gym: Initials passed');
    expect(e.accent).toBe('var(--mn-skill-phonetics)');
    expect(e.glyph).toBe('耳');
    expect(e.nav).toEqual({ type: 'tones' });
    expect(e.read).toBe(false);
  });

  it('logs full mastery once under its own stable key', () => {
    logToneGymMilestone({ mastered: true });
    logToneGymMilestone({ mastered: true });       // dedup → no-op
    const mastered = getNotificationLog().filter(n => n.key === 'tonegym-mastered');
    expect(mastered.length).toBe(1);
    expect(mastered[0].title).toBe('Tone gym mastered — your ear is trained');
    expect(mastered[0].nav).toEqual({ type: 'tones' });
  });

  it('ignores an empty call (no unitId, not mastered)', () => {
    logToneGymMilestone({});
    expect(getNotificationLog().filter(n => n.kind === 'tonegym')).toEqual([]);
  });
});

describe('re-read reminders (rusty tales)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  // A real story id from stories.json so storiesByIds resolves it.
  const ID = 'breakfast';
  const setRead = (ids) => localStorage.setItem('hanzi_tales_read', JSON.stringify(ids));
  const setReadAt = (map) => localStorage.setItem('hanzi_tales_read_at', JSON.stringify(map));

  it('does not nudge a tale read recently', () => {
    const now = 1_000_000_000_000;
    setRead([ID]);
    setReadAt({ [ID]: now - 3 * DAY });
    expect(collectRustyReads(now)).toBeNull();
    expect(getNotificationLog().length).toBe(0);
  });

  it('does not nudge a stale tale that was never finished', () => {
    const now = 1_000_000_000_000;
    setRead([]);                                   // opened but not marked read
    setReadAt({ [ID]: now - (RUSTY_AFTER_DAYS + 10) * DAY });
    expect(collectRustyReads(now)).toBeNull();
  });

  it('nudges a finished tale gone stale, exactly once per read-episode', () => {
    const now = 1_000_000_000_000;
    const readTs = now - (RUSTY_AFTER_DAYS + 5) * DAY;
    setRead([ID]);
    setReadAt({ [ID]: readTs });
    const story = collectRustyReads(now);
    expect(story?.id).toBe(ID);
    const log = getNotificationLog();
    expect(log[0].kind).toBe('tale-rusty');
    expect(log[0].nav).toEqual({ type: 'tale', id: ID });
    // Same read-episode, even past the cooldown, never double-fires.
    expect(collectRustyReads(now + 100 * DAY)).toBeNull();
  });

  it('refreshing recency (re-reading) clears the rustiness', () => {
    const now = 1_000_000_000_000;
    setRead([ID]);
    setReadAt({ [ID]: now - (RUSTY_AFTER_DAYS + 5) * DAY });
    expect(collectRustyReads(now)?.id).toBe(ID);
    // Learner re-reads → stamp moves to "now".
    setReadAt({ [ID]: now });
    expect(collectRustyReads(now + 1 * DAY)).toBeNull();
  });
});
