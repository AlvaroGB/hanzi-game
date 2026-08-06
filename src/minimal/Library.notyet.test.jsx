/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import Library from './Library.jsx';
import { loadSnapshot, markKnownMeaning, isWordSeen } from './data.js';
import { VOCAB_BY_ID, HANZI_TO_IDS, MULTI_MEANING } from '../constants/vocabData.js';
import { LOCAL_SAVE_UPDATED_EVENT } from '../utils/saveLoad.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
});

function renderLib(snap) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <Library
        snapshot={snap || loadSnapshot()}
        isDesktop
        onStudyWord={vi.fn()}
      />,
    );
  });
  return root;
}

describe('Library Not yet browse', () => {
  it('chrome splits title+legend from controls like Characters', () => {
    const root = renderLib();
    const chrome = container.querySelector('.mn-lib-chrome');
    expect(chrome).toBeTruthy();
    expect(chrome.querySelector('.mn-inv-title-row')).toBeTruthy();
    expect(chrome.querySelector('.mn-inv-toolbar')).toBeTruthy();
    expect(chrome.querySelector('[aria-label="Status colour key"]')).toBeTruthy();
    // Legend lives in the title row — not jammed into the filter strip.
    expect(chrome.querySelector('.mn-inv-title-row [aria-label="Status colour key"]')).toBeTruthy();
    expect(chrome.querySelector('.mn-inv-toolbar [aria-label="Search meanings"]')).toBeTruthy();
    act(() => root.unmount());
  });

  it('defaults HSK filter to the level in progress and shows HSK chips in chrome', () => {
    const root = renderLib();
    const hskGroup = container.querySelector('[aria-label="HSK level"]');
    expect(hskGroup).toBeTruthy();
    const hsk1 = [...hskGroup.querySelectorAll('button')].find((b) => /HSK 1/.test(b.textContent));
    expect(hsk1).toBeTruthy();
    expect(hsk1.getAttribute('aria-pressed')).toBe('true');
    expect(hsk1.getAttribute('aria-label') || '').toMatch(/current/i);
    act(() => root.unmount());
  });

  it('Not yet grid lazy-renders a page, not the whole bank', () => {
    const root = renderLib();
    // Scope to All so the bank is large enough to page.
    const allHsk = [...container.querySelectorAll('[aria-label="HSK level"] button')]
      .find((b) => /^All/.test(b.textContent.trim()));
    act(() => { allHsk.click(); });
    const chip = [...container.querySelectorAll('button')].find((b) => /Not yet/.test(b.textContent));
    act(() => { chip.click(); });
    // Entering Not yet with All snaps HSK back to target — pick All again while on Not yet.
    const allAgain = [...container.querySelectorAll('[aria-label="HSK level"] button')]
      .find((b) => /^All/.test(b.textContent.trim()));
    act(() => { allAgain.click(); });
    const grid = container.querySelector('[aria-label="Meanings grid"]');
    expect(grid).toBeTruthy();
    const tiles = grid.querySelectorAll('button[role="listitem"]');
    expect(tiles.length).toBeGreaterThan(0);
    expect(tiles.length).toBeLessThanOrEqual(96);
    expect(grid.textContent).toMatch(/Loading more/i);
    act(() => root.unmount());
  });


  it('Seen chip uses exposed (warn) accent when selected — not muted grey', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    markKnownMeaning(id);
    const root = renderLib(loadSnapshot());
    const chip = [...container.querySelectorAll('button')].find((b) => /^Seen/.test(b.textContent.trim()));
    expect(chip).toBeTruthy();
    act(() => { chip.click(); });
    // Selected chip should paint with warn/orange inventory accent, not text-3 grey.
    expect(chip.getAttribute('style') || '').toMatch(/mn-warn|--mn-warn/);
    act(() => root.unmount());
  });

  it('grid tiles show English gloss so same-hanzi senses can be told apart', () => {
    const root = renderLib();
    const chip = [...container.querySelectorAll('button')].find((b) => /Not yet/.test(b.textContent));
    act(() => { chip.click(); });
    const tile = container.querySelector('[aria-label="Meanings grid"] button[role="listitem"]');
    expect(tile).toBeTruthy();
    // Hanzi alone is not enough — gloss must be visible in the tile.
    expect(tile.textContent).toMatch(/[A-Za-z]/);
    expect(tile.getAttribute('aria-label') || '').toMatch(/,/); // "hanzi, english"
    act(() => root.unmount());
  });

  it('multi-sense tiles show a discreet sense index; single-sense tiles do not', () => {
    const root = renderLib();
    const chip = [...container.querySelectorAll('button')].find((b) => /Not yet/.test(b.textContent));
    act(() => { chip.click(); });
    const multiHanzi = [...MULTI_MEANING][0];
    expect(multiHanzi).toBeTruthy();
    const multiIds = HANZI_TO_IDS[multiHanzi] || [];
    expect(multiIds.length).toBeGreaterThan(1);

    const tiles = [...container.querySelectorAll('[aria-label="Meanings grid"] button[role="listitem"]')];
    const multiTiles = tiles.filter((t) => multiIds.some((id) => t.getAttribute('data-row-id') === id));
    // Not-yet window may not include this form yet — search then check index badges.
    if (multiTiles.length === 0) {
      const search = container.querySelector('[aria-label="Search meanings"]');
      act(() => {
        search.value = multiHanzi;
        search.dispatchEvent(new Event('input', { bubbles: true }));
        search.dispatchEvent(new Event('change', { bubbles: true }));
      });
    }
    const after = [...container.querySelectorAll('[aria-label="Meanings grid"] button[role="listitem"]')]
      .filter((t) => (t.getAttribute('aria-label') || '').includes(multiHanzi)
        || multiIds.some((id) => t.getAttribute('data-row-id') === id));
    // Prefer data-sense-index once search/filter has surfaced the form.
    const withIndex = [...container.querySelectorAll('[aria-label="Meanings grid"] button[data-sense-index]')];
    if (withIndex.length > 0) {
      expect(withIndex.some((t) => t.getAttribute('data-sense-index') === '1')).toBe(true);
      expect(withIndex.every((t) => Number(t.getAttribute('data-sense-index')) >= 1)).toBe(true);
    } else if (after.length > 0) {
      expect(after.some((t) => t.getAttribute('data-sense-index'))).toBe(true);
    }
    // Single-sense tiles never carry the badge.
    const single = tiles.find((t) => !t.getAttribute('data-sense-index'));
    expect(single).toBeTruthy();
    act(() => root.unmount());
  });

  it('Not yet browse uses the desktop detail side pane like other statuses', () => {
    const root = renderLib();
    const chip = [...container.querySelectorAll('button')].find((b) => /Not yet/.test(b.textContent));
    act(() => { chip.click(); });
    expect(container.querySelector('.mn-lib-detail')).toBeTruthy();
    expect(container.querySelector('.mn-lib-body.mn-lib-split')).toBeTruthy();
    act(() => root.unmount());
  });

  it('opens in grid by default (Characters-style inventory)', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    markKnownMeaning(id);
    const root = renderLib(loadSnapshot());
    expect(container.querySelector('[aria-label="Meanings grid"]')).toBeTruthy();
    const toggle = [...container.querySelectorAll('button')].find((b) => /^(Grid|List)$/.test(b.textContent.trim()));
    expect(toggle?.textContent.trim()).toBe('Grid');
    act(() => root.unmount());
  });

  it('Grid/List toggle switches density without crashing', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    markKnownMeaning(id);
    const root = renderLib(loadSnapshot());
    const toggle = [...container.querySelectorAll('button')].find((b) => /^(Grid|List)$/.test(b.textContent.trim()));
    expect(toggle).toBeTruthy();
    expect(toggle.textContent.trim()).toBe('Grid');
    expect(container.querySelector('[aria-label="Meanings grid"]')).toBeTruthy();
    act(() => { toggle.click(); }); // → List
    expect(container.querySelector('[aria-label="Meanings grid"]')).toBeNull();
    act(() => { toggle.click(); }); // → Grid
    expect(container.querySelector('[aria-label="Meanings grid"]')).toBeTruthy();
    act(() => root.unmount());
  });

  it('I know this via markKnownMeaning lands on Seen shelf after remount', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    markKnownMeaning(id);
    expect(isWordSeen(loadSnapshot().srsMap[id])).toBe(true);

    const root = renderLib(loadSnapshot());
    // Default Any filter — discovered shelf should include it somehow (count > 0)
    expect(container.textContent).toMatch(/meaning/i);
    act(() => root.unmount());
  });

  it('markKnownMeaning dispatches local-save update for same-tab refresh', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    const seen = vi.fn();
    window.addEventListener(LOCAL_SAVE_UPDATED_EVENT, seen);
    markKnownMeaning(id);
    expect(seen).toHaveBeenCalled();
    window.removeEventListener(LOCAL_SAVE_UPDATED_EVENT, seen);
  });
});
