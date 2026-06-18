import { describe, it, expect, beforeEach } from 'vitest';
import {
  collectNewlyUnlockedDrills, seedDrillBaseline, pendingDrillUnlocks,
  dismissAllDrillUnlocks, getTodayNotifications,
  collectStreakMilestone, seedStreakBaseline, pendingStreakMilestone,
  dismissStreakMilestone,
} from './notifications.js';
import { unlockedLiveDrills } from './drills.js';

// In-memory localStorage so the announce/pending/dismiss persistence is exercised
// (vitest runs in node, which has no localStorage of its own).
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
    expect(baselines.every(d => d.unlockAt === 0)).toBe(true);
    // Re-checking at the same count yields nothing new.
    expect(collectNewlyUnlockedDrills(0)).toEqual([]);
    // Crossing to 80 surfaces every live non-baseline drill up to 80, in unlock
    // order (char-meaning @5, opposites @20, synonym @80).
    const crossed = collectNewlyUnlockedDrills(80).map(d => d.id);
    expect(crossed).toEqual(['char-meaning', 'opposites', 'synonym']);
  });

  it('seedDrillBaseline records the baseline silently (no cards for a returning learner)', () => {
    seedDrillBaseline(40);                 // returning user already past several unlocks
    expect(pendingDrillUnlocks()).toEqual([]);     // nothing queued as a card
    expect(collectNewlyUnlockedDrills(40)).toEqual([]); // already announced
  });

  it('pending unlocks become Today notifications and clear when dismissed', () => {
    collectNewlyUnlockedDrills(20);        // crosses opposites
    const notes = getTodayNotifications();
    expect(notes.length).toBeGreaterThan(0);
    expect(notes[0].kind).toBe('drill-unlock');
    expect(notes.some(n => /opposites|recall|read|listen|stroke|say|bloom/i.test(n.title.toLowerCase()))).toBe(true);
    dismissAllDrillUnlocks();
    expect(pendingDrillUnlocks()).toEqual([]);
    expect(getTodayNotifications()).toEqual([]);
  });

  it('a dismissed unlock never re-queues even as more are earned', () => {
    collectNewlyUnlockedDrills(0);         // baselines
    dismissAllDrillUnlocks();
    collectNewlyUnlockedDrills(80);        // now opposites + synonym
    const ids = pendingDrillUnlocks().map(d => d.id);
    // The freshly-earned ones queue; the dismissed baselines do not reappear.
    expect(ids).toContain('opposites');
    expect(ids).toContain('synonym');
    expect(ids).not.toContain('recall');
  });
});

describe('streak-milestone notifications', () => {
  it('announces the highest milestone crossed, once, and clears on dismiss', () => {
    expect(collectStreakMilestone(2)).toBe(null);   // below the first milestone
    expect(collectStreakMilestone(7)).toBe(7);       // crosses 3 and 7 → celebrate 7
    expect(pendingStreakMilestone()).toBe(7);
    expect(collectStreakMilestone(7)).toBe(null);    // same day count, nothing new
    dismissStreakMilestone();
    expect(pendingStreakMilestone()).toBe(null);
    // 3 and 7 already announced — only a NEW milestone re-fires.
    expect(collectStreakMilestone(8)).toBe(null);
    expect(collectStreakMilestone(14)).toBe(14);
  });

  it('seedStreakBaseline records a returning learner\'s milestones silently', () => {
    seedStreakBaseline(30);                  // already on a 30-day streak
    expect(pendingStreakMilestone()).toBe(null);
    expect(collectStreakMilestone(30)).toBe(null);
  });

  it('surfaces a streak milestone in the unified Today feed', () => {
    collectStreakMilestone(7);
    const notes = getTodayNotifications();
    const streak = notes.find(n => n.kind === 'streak');
    expect(streak).toBeTruthy();
    expect(streak.title).toMatch(/7-day streak/);
  });
});
