import { describe, it, expect, beforeEach } from 'vitest';
import {
  effectiveStudyLevels,
  applyClassLevel,
  getClassLevel,
  hasClassLevelOverride,
  markClassLevelOverride,
  resetClassCap,
} from './classCap.js';

// Soft curriculum cap: an enrolled student's study DEFAULTS to their class's HSK
// level, but they can always override it. Consumer / non-enrolled users (class
// level null) must be completely unaffected. These lock that contract down.

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('effectiveStudyLevels (pure default-seed logic)', () => {
  it('enrolled with class level N, not overridden → defaults to [N]', () => {
    expect(effectiveStudyLevels([1], 2, false)).toEqual([2]);
  });

  it('null class level (all levels) → saved levels unchanged', () => {
    const saved = [1, 3];
    expect(effectiveStudyLevels(saved, null, false)).toBe(saved);
  });

  it('not enrolled (class level null) → saved levels unchanged', () => {
    const saved = [1];
    expect(effectiveStudyLevels(saved, null, false)).toBe(saved);
  });

  it('overridden → saved levels win even with a class level set', () => {
    const saved = [1, 2, 3];
    expect(effectiveStudyLevels(saved, 2, true)).toBe(saved);
  });

  it('already on exactly the class level → no-op (same reference)', () => {
    const saved = [2];
    expect(effectiveStudyLevels(saved, 2, false)).toBe(saved);
  });

  it('empty/invalid saved levels fall back to [1] before seeding', () => {
    expect(effectiveStudyLevels([], null, false)).toEqual([1]);
    expect(effectiveStudyLevels(undefined, null, false)).toEqual([1]);
  });
});

describe('applyClassLevel (profile → local state)', () => {
  it('pins a real class level and signals a seed when not overridden', () => {
    const seed = applyClassLevel({ classId: 'c', className: 'X', hskLevel: 3 });
    expect(seed).toBe(true);
    expect(getClassLevel()).toBe(3);
  });

  it('null hskLevel (all levels) clears state and signals no seed', () => {
    applyClassLevel({ hskLevel: 2 });
    const seed = applyClassLevel({ hskLevel: null });
    expect(seed).toBe(false);
    expect(getClassLevel()).toBe(null);
  });

  it('not enrolled (null enrolledClass) → no pin, no seed', () => {
    expect(applyClassLevel(null)).toBe(false);
    expect(getClassLevel()).toBe(null);
  });

  it('does not re-seed once the student has overridden', () => {
    applyClassLevel({ hskLevel: 2 });
    markClassLevelOverride();
    expect(hasClassLevelOverride()).toBe(true);
    // Profile re-read (listener fires again) must not re-steer them.
    expect(applyClassLevel({ hskLevel: 2 })).toBe(false);
    // The pin is still recorded (for the banner), just no seed.
    expect(getClassLevel()).toBe(2);
  });
});

describe('resetClassCap (sign-out)', () => {
  it('forgets the pin and the override flag', () => {
    applyClassLevel({ hskLevel: 1 });
    markClassLevelOverride();
    resetClassCap();
    expect(getClassLevel()).toBe(null);
    expect(hasClassLevelOverride()).toBe(false);
  });
});
