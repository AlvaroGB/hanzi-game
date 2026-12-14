import { describe, expect, it } from 'vitest';
import { SHOW_SOUNDS_SECTION, SOUNDS_FALLBACK_TAB, resolveTab, isNavKeyVisible } from './sectionFlags.js';

describe('sectionFlags — Sounds gate', () => {
  it('hides Sounds by default', () => {
    expect(SHOW_SOUNDS_SECTION).toBe(false);
    expect(isNavKeyVisible('sounds')).toBe(false);
    expect(isNavKeyVisible('characters')).toBe(true);
  });

  it('redirects stale / deep-link Sounds requests to Characters', () => {
    expect(SOUNDS_FALLBACK_TAB).toBe('characters');
    expect(resolveTab('sounds')).toBe('characters');
    expect(resolveTab('library')).toBe('library');
    expect(resolveTab('home')).toBe('home');
  });

  it('lets the explicit palette entry open Sounds', () => {
    expect(resolveTab('sounds', { allowHidden: true })).toBe('sounds');
  });

  it('restores Sounds everywhere when the flag is flipped', () => {
    expect(resolveTab('sounds', { showSounds: true })).toBe('sounds');
    expect(isNavKeyVisible('sounds', { showSounds: true })).toBe(true);
  });
});
