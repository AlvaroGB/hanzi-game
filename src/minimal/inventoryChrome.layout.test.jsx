/* @vitest-environment jsdom */
// Mobile chrome contract: inventory tabs must not pin multi-row filter walls.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import Library from './Library.jsx';
import Characters from './Characters.jsx';
import Sounds from './Sounds.jsx';
import { CHAR_LEDGER_KEY } from './charLedger.js';
import { CHAR_LIST } from '../constants/charFrequency.js';

let container;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  // Portal target for filter sheets
  const root = document.createElement('div');
  root.className = 'mn-root';
  document.body.appendChild(root);
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
  document.querySelectorAll('.mn-root').forEach((el) => el.remove());
});

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const r = createRoot(container);
  act(() => { r.render(node); });
  return container;
}

function clickButtonMatching(pattern) {
  const button = [...document.querySelectorAll('button')]
    .find((el) => pattern.test(el.textContent || ''));
  expect(button).toBeTruthy();
  act(() => { button.click(); });
  return button;
}

const emptySnap = { srsMap: {}, hsk: [1], studiedEverCount: 0, itemsStudied: 0 };

describe('Library mobile chrome', () => {
  it('shows Filters button and keeps HSK/status pills out of pinned chrome', () => {
    const c = mount(<Library snapshot={emptySnap} isDesktop={false} />);
    const chrome = c.querySelector('.mn-lib-chrome');
    expect(chrome).toBeTruthy();
    expect(chrome.querySelector('[data-testid="lib-filters-btn"]')).toBeTruthy();
    expect(chrome.textContent).toMatch(/Filters/);
    // Status lifecycle labels live in the sheet, not the slim bar.
    expect(chrome.textContent).not.toMatch(/Not yet/);
    expect(chrome.textContent).not.toMatch(/Mastered/);
    // HSK band is sheet-only on mobile.
    const hskGroup = chrome.querySelector('[aria-label="HSK level"]');
    expect(hskGroup).toBeNull();
  });

  it('sizes phone inventory dropdowns at 44px', () => {
    const css = readFileSync(join(process.cwd(), 'src/minimal/tokens.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 899px\) \{\s*\.mn-filter-select \{[^}]*min-height:\s*44px/);
  });

  it('keeps Filters and Grid at 44px tap targets', () => {
    const c = mount(<Library snapshot={emptySnap} isDesktop={false} />);
    const filters = c.querySelector('[data-testid="lib-filters-btn"]');
    const density = [...c.querySelectorAll('button')]
      .find((el) => /^(Grid|List)$/.test((el.textContent || '').trim()));
    expect(filters.style.height).toBe('44px');
    expect(filters.style.minHeight).toBe('44px');
    expect(density).toBeTruthy();
    expect(density.style.height).toBe('44px');
    expect(density.style.minHeight).toBe('44px');
  });

  it('keeps HSK pills at 44px in the Filters sheet', () => {
    mount(<Library snapshot={emptySnap} isDesktop={false} />);
    clickButtonMatching(/^Filters/);
    const hsk1 = [...document.querySelectorAll('button')]
      .find((el) => (el.textContent || '').includes('HSK 1'));
    expect(hsk1).toBeTruthy();
    expect(hsk1.style.height).toBe('44px');
    expect(hsk1.style.minHeight).toBe('44px');
  });
});

describe('Characters mobile chrome', () => {
  it('shows Filters and keeps status pills / selects out of pinned chrome', () => {
    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    const chrome = c.querySelector('.mn-inv-chrome');
    expect(chrome).toBeTruthy();
    expect(chrome.querySelector('[data-testid="char-filters-btn"]')).toBeTruthy();
    expect(chrome.querySelector('select')).toBeNull();
    expect(chrome.textContent).not.toMatch(/Not known/);
    expect(chrome.textContent).not.toMatch(/Learning \(/);
    expect(c.querySelector('[data-testid="char-grid"]')).toBeTruthy();
  });

  it('keeps Filters at a 44px tap target', () => {
    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    const filters = c.querySelector('[data-testid="char-filters-btn"]');
    expect(filters.style.height).toBe('44px');
    expect(filters.style.minHeight).toBe('44px');
  });

  it('keeps HSK pills at 44px in the Filters sheet', () => {
    mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    clickButtonMatching(/^Filters/);
    const hsk1 = [...document.querySelectorAll('button')]
      .find((el) => (el.getAttribute('aria-label') || '').startsWith('HSK 1'));
    expect(hsk1).toBeTruthy();
    expect(hsk1.style.height).toBe('44px');
    expect(hsk1.style.minHeight).toBe('44px');
  });

  it('keeps sheet close at a 44px tap target', () => {
    const css = readFileSync(join(process.cwd(), 'src/minimal/tokens.css'), 'utf8');
    expect(css).toMatch(/\.mn-sheet-close \{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.mn-sheet-close \{[^}]*width:\s*44px/);
    expect(css).toMatch(/\.mn-sheet-close \{[^}]*height:\s*44px/);
  });

  it('treats Parts known as an exclusive lens', () => {
    localStorage.setItem(CHAR_LEDGER_KEY, JSON.stringify({
      version: 1,
      chars: {
        女: { status: 'learning', source: 'manual', updatedAt: 1 },
        子: { status: 'learning', source: 'manual', updatedAt: 1 },
      },
      prefs: { filter: 'all', group: 'all', radical: null, range: 'all' },
    }));

    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    const grid = c.querySelector('[data-testid="char-grid"]');

    clickButtonMatching(/^Parts known \d+$/);
    expect(grid.childElementCount).toBeGreaterThan(0);
    expect(c.querySelector('[data-testid="char-filters-btn"]').textContent).toMatch(/Filters\s*1/);

    clickButtonMatching(/^Filters/);
    clickButtonMatching(/^Learning \(/);

    expect(grid.textContent).toContain('女');
    expect(grid.textContent).toContain('子');
    expect(grid.childElementCount).toBe(2);
    expect(c.querySelector('[data-testid="char-filters-btn"]').textContent).toMatch(/Filters\s*1/);
    expect([...document.querySelectorAll('button')]
      .filter((el) => /^Parts known/.test(el.textContent || ''))
      .every((el) => el.getAttribute('aria-pressed') !== 'true')).toBe(true);
  });

  it('restores the HSK level filter in the mobile sheet', () => {
    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    const hsk2Count = CHAR_LIST.filter((item) => item.hskMin === 2).length;

    clickButtonMatching(/^Filters/);
    clickButtonMatching(/^HSK 2/);

    expect(c.querySelector('[data-testid="char-grid"]').childElementCount).toBe(hsk2Count);
    expect(c.querySelector('[data-testid="char-filters-btn"]').textContent).toMatch(/Filters\s*1/);
  });

  it('opens character detail with exposure stats and I know this for Exposed', () => {
    const item = CHAR_LIST.find((c) => c.singleIds?.length);
    expect(item).toBeTruthy();
    const srsMap = {
      [item.singleIds[0]]: {
        lastSeen: 20,
        recall: { repetitions: 0, lastSeen: 20 },
      },
    };
    const c = mount(<Characters snapshot={{ ...emptySnap, srsMap }} isDesktop={false} />);
    const tile = [...c.querySelectorAll('[role="listitem"]')]
      .find((el) => (el.textContent || '').includes(item.char));
    expect(tile).toBeTruthy();

    act(() => { tile.click(); });

    expect(document.body.textContent).toContain('1time seen');
    expect(document.body.textContent).toContain('1word');
    expect(document.querySelector('[data-testid="knowledge-know"]')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Move to Learning');
    expect(document.body.textContent).not.toContain('Review status');
  });

  it('opens character detail with Undo for a manual Learning mark', () => {
    const item = CHAR_LIST[0];
    localStorage.setItem(CHAR_LEDGER_KEY, JSON.stringify({
      version: 1,
      chars: {
        [item.char]: { status: 'learning', source: 'manual', updatedAt: 1 },
      },
      prefs: { filter: 'all', group: 'all', radical: null, range: 'all' },
    }));
    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    const tile = [...c.querySelectorAll('[role="listitem"]')]
      .find((el) => (el.textContent || '').includes(item.char));
    expect(tile).toBeTruthy();

    act(() => { tile.click(); });

    expect(document.querySelector('[data-testid="knowledge-undo"]')).toBeTruthy();
    expect(document.body.textContent).not.toContain('Remove from Learning');
    expect(document.body.textContent).not.toContain('Review status');
  });

  // Filters are session-only: opening Characters always starts neutral, so a
  // narrow filter set on another device (the char ledger is cloud-synced) can
  // never greet the learner with a near-empty grid and no visible cause.
  it('ignores saved filter prefs and opens on the neutral view', () => {
    localStorage.setItem(CHAR_LEDGER_KEY, JSON.stringify({
      version: 1,
      chars: {
        女: { status: 'learning', source: 'manual', updatedAt: 1 },
        子: { status: 'learning', source: 'manual', updatedAt: 1 },
      },
      prefs: {
        filter: 'learning',
        group: 'known-parts',
        hsk: '2',
        radical: 'woman',
        range: '1-100',
      },
    }));

    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} />);
    expect(c.querySelector('[data-testid="char-grid"]').childElementCount).toBeGreaterThan(0);
    // No active-filter badge — the saved filter/group/hsk/radical/range are all
    // discarded, not restored and not merely "normalized".
    expect(c.querySelector('[data-testid="char-filters-btn"]').textContent).not.toMatch(/Filters\s*\d/);
  });
});

describe('Sounds mobile chrome', () => {
  it('keeps the map column and collapses the ear rail into a sheet control', () => {
    const c = mount(<Sounds isDesktop={false} onToneGym={vi.fn()} />);
    expect(c.querySelector('.mn-sounds-map-col')).toBeTruthy();
    expect(c.querySelector('.mn-sounds-map-stage')).toBeTruthy();
    // Full rail is desktop-only; mobile uses Ear button → sheet.
    expect(c.querySelector('.mn-inv-rail')).toBeNull();
    expect(c.querySelector('[data-testid="sounds-ear-btn"]')).toBeTruthy();
  });
});

describe('Knowledge 4-lens switcher on inventory chrome', () => {
  it('sits in Library chrome without bringing HSK/status pills back', () => {
    const onSelectLens = vi.fn();
    const c = mount(<Library snapshot={emptySnap} isDesktop={false} onSelectLens={onSelectLens} />);
    const chrome = c.querySelector('.mn-lib-chrome');
    const lenses = chrome.querySelector('[data-testid="knowledge-lenses"]');
    expect(lenses).toBeTruthy();
    expect(lenses.textContent).toMatch(/Meanings/);
    expect(lenses.textContent).toMatch(/Characters/);
    // Sounds is hidden from the lens row by SHOW_SOUNDS_SECTION.
    expect(lenses.textContent).not.toMatch(/Sounds/);
    expect(lenses.textContent).toMatch(/Grammar/);
    expect(chrome.textContent).not.toMatch(/Not yet/);
    expect(chrome.textContent).not.toMatch(/Mastered/);
    expect(chrome.querySelector('[aria-label="HSK level"]')).toBeNull();
    expect(c.querySelector('[data-testid="knowledge-lens-sounds"]')).toBeNull();
    act(() => { c.querySelector('[data-testid="knowledge-lens-grammar"]').click(); });
    expect(onSelectLens).toHaveBeenCalledWith('grammar');
  });

  it('sits in Characters chrome without a filter wall', () => {
    const c = mount(<Characters snapshot={emptySnap} isDesktop={false} onSelectLens={vi.fn()} />);
    const chrome = c.querySelector('.mn-inv-chrome');
    expect(chrome.querySelector('[data-testid="knowledge-lenses"]')).toBeTruthy();
    expect(chrome.querySelector('select')).toBeNull();
    expect(chrome.textContent).not.toMatch(/Not known/);
  });

  it('adds a slim Sounds chrome for lenses only, keeping the map column', () => {
    const c = mount(<Sounds isDesktop={false} onToneGym={vi.fn()} onSelectLens={vi.fn()} />);
    expect(c.querySelector('.mn-inv-chrome [data-testid="knowledge-lenses"]')).toBeTruthy();
    expect(c.querySelector('.mn-sounds-map-col')).toBeTruthy();
    expect(c.querySelector('[data-testid="sounds-ear-btn"]')).toBeTruthy();
  });
});

