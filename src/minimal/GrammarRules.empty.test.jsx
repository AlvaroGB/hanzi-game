/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
vi.mock('./audio.js', () => ({ speakSentence: vi.fn() }));

import GrammarRules from './GrammarRules.jsx';
import HSK_GRAMMAR from '../constants/hskGrammar.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function emptyCombo() {
  const skip = new Set(['other', 'particles', 'prepositions']);
  const groups = [...new Set(HSK_GRAMMAR.map((r) => r.group).filter((g) => g && !skip.has(g)))];
  for (const hsk of [1, 2, 3]) {
    for (const group of groups) {
      const n = HSK_GRAMMAR.filter((r) => r.hsk === hsk && r.group === group).length;
      if (n === 0) return { hsk: String(hsk), group };
    }
  }
  throw new Error('expected at least one Level+Topic pair with no rules');
}

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <GrammarRules snapshot={{ srsMap: {}, hsk: [1, 2, 3] }} isDesktop={false} />,
    );
  });
  return root;
}

describe('Grammar empty filters', () => {
  it('offers Show all rules instead of a dead-end caption', () => {
    const { hsk, group } = emptyCombo();
    const root = mount();
    const hskSel = container.querySelector('#mn-grammar-hsk-filter');
    const topicSel = container.querySelector('#mn-grammar-topic-filter');
    expect(hskSel && topicSel).toBeTruthy();
    act(() => {
      hskSel.value = hsk;
      hskSel.dispatchEvent(new Event('change', { bubbles: true }));
      topicSel.value = group;
      topicSel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const empty = container.querySelector('[data-testid="grammar-empty"]');
    expect(empty).toBeTruthy();
    expect(empty.textContent).toMatch(/Nothing in this slice/);
    expect(empty.textContent).not.toMatch(/No rules in this filter/);
    const showAll = container.querySelector('[data-testid="grammar-show-all"]');
    expect(showAll).toBeTruthy();
    expect(showAll.style.height).toBe('40px');
    act(() => { showAll.click(); });
    expect(container.querySelector('[data-testid="grammar-empty"]')).toBeNull();
    expect(container.querySelector('.mn-grammar-list-inner')).toBeTruthy();
    act(() => root.unmount());
  });
});
