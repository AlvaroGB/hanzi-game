/* @vitest-environment jsdom */
// Guard: Numbers & time shows the correct answer ONCE after a correct answer
// (the big green mask line); the small extra echo only appears on a wrong answer,
// where it is the right answer next to the typed one. AGENTS.md "Numbers & time".
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: () => false,
}));
vi.mock('../utils/numberDictation.js', async (orig) => ({
  ...(await orig()),
  generateNumberTimeItem: () => ({ chineseText: '七', expected: '7', display: '＿', category: 'number', tier: 0 }),
}));

import { NumberTimeCard } from './drillCards.jsx';

let root; let host;
beforeEach(() => { localStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); });
afterEach(() => { act(() => root?.unmount()); host.remove(); });

const press = (label) => act(() => {
  [...host.querySelectorAll('[data-numtime-keypad] button')].find((b) => b.textContent === label)
    .dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
const countText = (text) => [...host.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim() === text).length;

function mount() {
  root = createRoot(host);
  act(() => root.render(<NumberTimeCard word={{ id: '七' }} studiedIds={new Set(['七'])} onDone={() => {}} />));
}

describe('Numbers & time answer feedback', () => {
  it('correct answer: the answer text renders exactly once, with the hanzi', () => {
    mount();
    press('7'); // auto-checks at mask length
    expect(countText('7')).toBe(1);
    expect(host.textContent).toContain('七');
    expect(host.querySelector('[data-numtime-correct]')).toBeNull();
  });

  it('wrong answer: typed answer (red) plus the correct one (green) beside it', () => {
    mount();
    press('3');
    expect(countText('3')).toBe(1);
    expect(host.querySelector('[data-numtime-correct]').textContent).toBe('7');
  });
});
