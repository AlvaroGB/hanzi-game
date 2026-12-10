/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./TierEmblem.jsx', () => ({
  default: ({ id }) => <div data-testid="emblem">{id}</div>,
}));

vi.mock('../utils/streak.js', () => ({
  getDailyWordProgress: () => ({ count: 40 }),
}));

vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getDailyGoal: () => 20,
  };
});

import SessionResults, { metLine } from './SessionResults.jsx';

let container;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function render(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <SessionResults
        stats={{
          recall: 10,
          reading: 1,
          listening: 0,
          phonetics: 1,
          writing: 0,
          production: 2,
          correct: 11,
        }}
        onExit={() => {}}
        onAgain={() => {}}
        itemsStudied={50}
        {...props}
      />,
    );
  });
  return container;
}

describe('metLine', () => {
  it('puts new words first and caps the visible line', () => {
    const { shown, extra } = metLine([
      { hanzi: '好', introduced: false },
      { hanzi: '你', introduced: true },
      { hanzi: '是', introduced: false },
      { hanzi: '的', introduced: true },
      { hanzi: '我', introduced: false },
      { hanzi: '你', introduced: false },
    ], 4);
    expect(shown.map((m) => m.hanzi)).toEqual(['你', '的', '好', '是']);
    expect(extra).toBe(1);
  });
});

describe('SessionResults', () => {
  it('renders hero accuracy and skill contribution tiles', () => {
    const c = render();
    expect(c.textContent).toMatch(/Solid work/);
    expect(c.textContent).toMatch(/Session complete/);
    expect(c.querySelector('.mn-results-mark')).toBeTruthy();
    expect(c.querySelector('[aria-label="Skills fed"]')).toBeTruthy();
    expect(c.textContent).toMatch(/Recall/);
    expect(c.textContent).toMatch(/Production/);
    expect(c.querySelectorAll('.mn-result-skill').length).toBe(4);
    expect(c.querySelector('.mn-result-skill.is-lead')).toBeFalsy();
    expect(c.querySelector('.mn-results-spectrum')).toBeTruthy();
    expect(c.querySelector('.mn-results-mark')).toBeTruthy();
    expect(c.querySelectorAll('.mn-cta').length).toBe(1);
  });

  it('shows new Learning and Learned deltas when present', () => {
    const c = render({
      stats: {
        recall: 4,
        reading: 2,
        listening: 0,
        phonetics: 0,
        writing: 0,
        production: 0,
        correct: 5,
        introduced: 2,
        newLearning: 3,
        newLearned: 1,
      },
    });
    expect(c.textContent).toMatch(/\+2\s*new/);
    expect(c.textContent).toMatch(/\+3\s*Learning/);
    expect(c.textContent).toMatch(/\+1\s*Learned/);
  });

  it('names the words met this sitting', () => {
    const c = render({
      stats: {
        recall: 2, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 2,
        met: [{ hanzi: '你', introduced: true }, { hanzi: '好', introduced: false }],
      },
    });
    expect(c.textContent).toMatch(/You met/);
    expect(c.textContent).toMatch(/你 · 好/);
  });

  it('leads with the words met, not 0%, when a sitting was all teach cards', () => {
    const met = ['谢谢', '再见', '对不起', '不客气', '你好', '没关系']
      .map((hanzi) => ({ hanzi, introduced: true }));
    const srsMap = Object.fromEntries(met.map((m) => [m.hanzi, {
      introduced: true, lastSeen: Date.now(), recall: { repetitions: 0, nextReview: 0, lastSeen: Date.now() },
    }]));
    const c = render({
      stats: {
        recall: 1, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0,
        correct: 0, introduced: 6, met,
      },
      srsMap,
    });
    const mark = c.querySelector('.mn-results-mark');
    expect(mark.className).toContain('is-count');
    expect(mark.getAttribute('aria-label')).toBe('6 new words');
    expect(c.textContent).not.toMatch(/%/);
    expect(c.textContent).not.toMatch(/first try/);
    expect(c.textContent).toMatch(/Good start/);
    expect(c.querySelector('.mn-results-comeback').textContent)
      .toBe('These 6 words come back in your next session');
  });

  it('keeps the accuracy ring once enough cards were graded', () => {
    const c = render();
    expect(c.querySelector('.mn-results-mark').className).not.toContain('is-count');
    expect(c.textContent).toMatch(/11\s*of 14\s*first try/);
  });

  it('says what the daily rank is and names the real ladder', () => {
    const c = render();
    expect(c.textContent).toMatch(/Daily rank/);
    const ladder = c.querySelector('.mn-results-rank-ladder').textContent;
    expect(ladder).toMatch(/Snake → Alligator → Panda → Monk → Dragon/);
    // 40 cards at a goal of 20 → Panda (1.75×).
    expect(c.querySelector('.mn-results-rank-ladder .is-current').textContent).toBe('Panda');
  });

  it('labels path continue as Today’s path and passes the frozen meta on click', () => {
    const onContinuePath = vi.fn();
    const pathContinue = {
      eyebrow: "Today's path",
      cta: 'Continue · Tone gym',
      title: 'Tone gym',
      action: { type: 'daily-next', phase: { kind: 'tones', label: 'Tone gym' } },
    };
    const c = render({ pathContinue, onContinuePath });
    expect(c.textContent).toMatch(/path/);
    expect(c.textContent).toMatch(/Tone gym/);
    expect(c.textContent).toMatch(/Continue · Tone gym/);
    expect(c.querySelectorAll('.mn-cta').length).toBe(1);
    expect(c.textContent).toMatch(/Study again/);
    expect(c.textContent).toMatch(/Go to Today/);
    expect(c.querySelectorAll('.mn-results-alt-btn').length).toBe(2);
    act(() => {
      [...c.querySelectorAll('button')].find((b) => /Continue · Tone gym/.test(b.textContent))?.click();
    });
    expect(onContinuePath).toHaveBeenCalledWith(pathContinue);
  });

  it('makes Back to Today the main action when the path is finished', () => {
    const onExit = vi.fn();
    const onAgain = vi.fn();
    const onContinuePath = vi.fn();
    const c = render({
      onExit, onAgain, onContinuePath,
      pathContinue: { eyebrow: "Today's path is done", cta: 'Back to Today', action: { type: 'path-done' } },
    });
    const cta = c.querySelector('.mn-cta');
    expect(cta.textContent).toBe('Back to Today');
    expect(c.textContent).toMatch(/Today’s path is done/);
    const alts = [...c.querySelectorAll('.mn-results-alt-btn')].map((b) => b.textContent);
    expect(alts).toEqual(['Study again']);
    act(() => cta.click());
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onContinuePath).not.toHaveBeenCalled();
  });
});
