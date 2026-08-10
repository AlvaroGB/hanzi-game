/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import Onboarding from './Onboarding.jsx';
import { loadGame } from '../utils/saveLoad.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
});

function renderOnboarding(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <Onboarding
        onDone={vi.fn()}
        onDoneToTones={vi.fn()}
        {...props}
      />,
    );
  });
  return root;
}

describe('Onboarding', () => {
  it('keeps Six skills free of ear-training CTA', () => {
    const root = renderOnboarding();
    const cont = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Continue');
    act(() => { cont.click(); });
    expect(container.textContent).toMatch(/Six skills/);
    expect(container.textContent).not.toMatch(/ear training/i);
    act(() => root.unmount());
  });

  it('offers ear path on Where to begin, not on skills', () => {
    const root = renderOnboarding();
    const clickContinue = () => {
      const b = [...container.querySelectorAll('button')].find((b) => /^Continue/.test(b.textContent.trim()));
      act(() => { b.click(); });
    };
    clickContinue(); // skills
    clickContinue(); // maps
    clickContinue(); // begin
    expect(container.textContent).toMatch(/Where to begin/);
    const ear = [...container.querySelectorAll('[role="radio"]')]
      .find((b) => /Warm up the ear/i.test(b.textContent));
    expect(ear).toBeTruthy();
    act(() => { ear.click(); });
    expect([...container.querySelectorAll('button')]
      .some((b) => /Continue to ear training/i.test(b.textContent))).toBe(true);
    act(() => root.unmount());
  });

  it('persists an honest HSK 2 starting focus without creating learned cards', () => {
    const root = renderOnboarding();
    const clickContinue = () => {
      const b = [...container.querySelectorAll('button')].find((btn) => /^Continue/.test(btn.textContent.trim()));
      act(() => { b.click(); });
    };
    clickContinue(); // skills
    clickContinue(); // maps
    clickContinue(); // begin
    const hsk2 = [...container.querySelectorAll('[role="radio"]')].find((b) => b.textContent.trim() === 'HSK 2');
    act(() => { hsk2.click(); });
    clickContinue(); // sync (persists focus)
    const save = loadGame();
    expect(save.hskLevels).toEqual([2]);
    expect(save.hskFocusLevel).toBe(2);
    expect(save.srsMap).toEqual({});
    act(() => root.unmount());
  });

  it('shows three maps and colour key', () => {
    const root = renderOnboarding();
    const clickContinue = () => {
      const b = [...container.querySelectorAll('button')].find((btn) => btn.textContent === 'Continue');
      act(() => { b.click(); });
    };
    clickContinue(); // → skills
    clickContinue(); // → maps
    expect(container.textContent).toMatch(/Three maps/);
    expect(container.textContent).toMatch(/Sounds/);
    expect(container.textContent).toMatch(/Characters/);
    expect(container.textContent).toMatch(/Meanings/);
    expect(container.querySelector('[aria-label="Status colour key"]')).toBeTruthy();
    act(() => root.unmount());
  });
});
