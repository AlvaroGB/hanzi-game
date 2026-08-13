/* @vitest-environment jsdom */
// Regression guard for the writing card's "Appears in" panel.
//
// The writing drill traces ONE glyph of a word, but the word's pinyin/meaning
// belong to the whole word — so printing them bare under the single glyph read as
// if they were that glyph's (the 听 / "tīngdào, to hear" bug). The fix anchors the
// traced glyph in the words it builds: every word the learner has already met that
// contains the glyph is shown in an "Appears in" grid (the focus word always
// included and outlined, capped to a 2×3 grid, randomised beyond six).
//
// revealed={false}: the panel always renders, and hanzi-writer only loads on
// reveal — so this exercises the framing without the async writer. With the card
// unrevealed the only buttons on screen are the grid cells, so counting buttons
// counts the words shown.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn() }));

import WritingCard, { pickAppearsIn } from './WritingCard.jsx';

// Control the viewport the card sees. useViewport reads window.matchMedia; jsdom
// has none, so we install a stub whose `matches` reflects the desired breakpoint
// (min-width:900px → desktop). Default desktop, so the cap-6 assertions below
// exercise the desktop grid; setViewport(false) switches to the mobile cap.
function setViewport(desktop) {
  window.matchMedia = (q) => ({
    matches: /min-width:\s*900px/.test(q) ? desktop : false,
    media: q, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent() { return false; },
  });
}

let container;
beforeEach(() => setViewport(true)); // default: desktop
afterEach(() => {
  if (container) { container.remove(); container = null; }
  delete window.matchMedia;
});

function render(word, related) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(<WritingCard word={word} related={related} revealed={false} />); });
  return container;
}

describe("WritingCard 'Appears in' panel", () => {
  it('shows every met word that contains the traced glyph, under one heading', () => {
    const focus = { id: 'tingdao', hanzi: '听到', pinyin: 'tīngdào', english: 'to hear', hsk: 1, type: 'verb' };
    const c = render(focus, [
      focus,
      { id: 'tingjian', hanzi: '听见', pinyin: 'tīngjiàn', english: 'to hear', hsk: 1 },
      { id: 'tingxie', hanzi: '听写', pinyin: 'tīngxiě', english: 'dictation', hsk: 3 },
    ]);
    expect(c.textContent).toContain('Appears in');
    // The whole family is shown — readings/meanings sit on their own words, never
    // pinned to the single traced glyph.
    ['听到', '听见', '听写', 'tīngjiàn', 'tīngxiě', 'dictation'].forEach((t) =>
      expect(c.textContent).toContain(t),
    );
    expect(c.querySelectorAll('[data-appears-in]').length).toBe(3);
  });

  it('caps the grid at 6 words on desktop but always keeps the word being studied', () => {
    const focus = { id: 'f', hanzi: '明白', pinyin: 'míngbai', english: 'to understand', hsk: 2 };
    const others = Array.from({ length: 9 }, (_, i) => ({
      id: `w${i}`, hanzi: `明${i}`, pinyin: `míng${i}`, english: `gloss ${i}`, hsk: 2,
    }));
    const c = render(focus, [focus, ...others]);
    expect(c.querySelectorAll('[data-appears-in]').length).toBe(6);
    expect(c.textContent).toContain('明白'); // focus survives the random cut
  });

  it('caps the grid at 2 words on mobile, keeping the word being studied first', () => {
    setViewport(false); // mobile
    const focus = { id: 'f', hanzi: '明白', pinyin: 'míngbai', english: 'to understand', hsk: 2 };
    const others = Array.from({ length: 9 }, (_, i) => ({
      id: `w${i}`, hanzi: `明${i}`, pinyin: `míng${i}`, english: `gloss ${i}`, hsk: 2,
    }));
    const c = render(focus, [focus, ...others]);
    expect(c.querySelectorAll('[data-appears-in]').length).toBe(2);
    expect(c.textContent).toContain('明白'); // focus always survives on mobile too
  });

  it('falls back to the focus word alone when no family has been discovered yet', () => {
    const c = render({ id: 'x', hanzi: '人', pinyin: 'rén', english: 'person', hsk: 1, type: 'noun' }, []);
    expect(c.textContent).toContain('Appears in');
    expect(c.textContent).toContain('人');
    expect(c.textContent).toContain('rén');
    expect(c.querySelectorAll('[data-appears-in]').length).toBe(1);
  });
});

describe('pickAppearsIn (pure item-cap picker)', () => {
  const focus = { id: 'f', hanzi: '明白' };
  const family = [focus, ...Array.from({ length: 9 }, (_, i) => ({ id: `w${i}`, hanzi: `明${i}` }))];

  it('returns the list unchanged when it already fits the cap', () => {
    const small = family.slice(0, 2);
    expect(pickAppearsIn(small, 'f', 6)).toEqual(small);
  });

  it('caps to `cap` items and always keeps the focus word first', () => {
    for (const cap of [2, 6]) {
      const out = pickAppearsIn(family, 'f', cap);
      expect(out).toHaveLength(cap);
      expect(out[0].id).toBe('f');
      // no duplicates
      expect(new Set(out.map(w => w.id)).size).toBe(cap);
    }
  });

  it('handles an empty list', () => {
    expect(pickAppearsIn([], 'f', 2)).toEqual([]);
  });
});
