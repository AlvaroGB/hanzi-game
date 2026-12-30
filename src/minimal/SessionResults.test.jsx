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
  it('renders one hero (ring + first-try score) and a quiet skills line', () => {
    const c = render();
    expect(c.textContent).toMatch(/Solid work/);
    expect(c.textContent).toMatch(/Session complete/);
    const mark = c.querySelector('.mn-results-mark');
    expect(mark).toBeTruthy();
    expect(mark.getAttribute('aria-label')).toBe('11 of 14 first try');
    // No duplicate score pill under the ring.
    expect(c.querySelector('.mn-results-score')).toBeNull();
    const skills = c.querySelector('[aria-label="Skills fed"]');
    expect(skills).toBeTruthy();
    // Biggest first, one neutral line — no coloured chips or spectrum bar.
    expect(skills.textContent).toMatch(/^Recall 10.*Production 2/);
    expect(c.querySelector('.mn-result-skill')).toBeNull();
    expect(c.querySelector('.mn-results-spectrum')).toBeNull();
    expect(c.querySelectorAll('.mn-cta').length).toBe(1);
  });

  it('shows new / learning / learned deltas, all lowercase', () => {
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
    const line = c.querySelector('.mn-results-knowledge').textContent;
    expect(line).toMatch(/\+3\s*learning/);
    expect(line).toMatch(/\+1\s*learned/);
    expect(line).not.toMatch(/Learn/);
  });

  it('shrinks 3+ character words so they fit inside their tile', () => {
    const met = [
      { hanzi: '好', introduced: true },
      { hanzi: '不客气', introduced: true },
      { hanzi: '对不起', introduced: true },
    ];
    const c = render({
      stats: {
        recall: 3, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 3, met,
      },
    });
    const byText = Object.fromEntries([...c.querySelectorAll('.mn-results-word')]
      .map((b) => [b.querySelector('.mn-results-word-hanzi').textContent, b.classList.contains('is-long')]));
    expect(byText['好']).toBe(false);
    expect(byText['不客气']).toBe(true);
    expect(byText['对不起']).toBe(true);
  });

  it('shows every word met as a tile, marks misses, and reveals the meaning on tap', () => {
    const met = [
      { hanzi: '好', introduced: false, missed: true },
      { hanzi: '你', introduced: true },
      { hanzi: '是', introduced: false },
      { hanzi: '的', introduced: true },
      { hanzi: '我', introduced: false },
      { hanzi: '他', introduced: false },
    ];
    const c = render({
      stats: {
        recall: 6, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 5, met,
      },
    });
    const tiles = [...c.querySelectorAll('.mn-results-word')];
    // All of them — no "+N" overflow hiding the reward.
    expect(tiles.map((b) => b.querySelector('.mn-results-word-hanzi').textContent))
      .toEqual(['你', '的', '好', '是', '我', '他']);
    expect(c.textContent).toMatch(/6 meanings this session/);
    const missed = tiles.filter((b) => b.classList.contains('is-missed'));
    expect(missed).toHaveLength(1);
    expect(missed[0].getAttribute('aria-label')).toMatch(/needs another look/);
    expect(c.textContent).toMatch(/needs another look/);

    expect(tiles[0].getAttribute('aria-pressed')).toBe('false');
    act(() => tiles[0].click());
    expect(tiles[0].getAttribute('aria-pressed')).toBe('true');
    act(() => tiles[1].click());
    expect(tiles[0].getAttribute('aria-pressed')).toBe('false');
    expect(tiles[1].getAttribute('aria-pressed')).toBe('true');
  });

  it('teases the next unlock with a meter whose bar and number agree', () => {
    // itemsStudied 50: the meter covers one rung of the ladder (last unlock →
    // next), so "N meanings to go" and the ring fill describe the same gap.
    const c = render();
    const row = c.querySelector('.mn-results-unlock');
    expect(row).toBeTruthy();
    expect(row.classList.contains('is-reward')).toBe(false);
    expect(row.textContent).toMatch(/Next unlock/);
    const bar = row.querySelector('[role="progressbar"]');
    const min = Number(bar.getAttribute('aria-valuemin'));
    const max = Number(bar.getAttribute('aria-valuemax'));
    const now = Number(bar.getAttribute('aria-valuenow'));
    expect(now).toBe(50);
    expect(min).toBeGreaterThan(0);
    expect(min).toBeLessThanOrEqual(50);
    expect(max).toBeGreaterThan(50);
    const left = max - now;
    expect(row.textContent).toContain(left === 1 ? '1 meaning to go' : `${left} meanings to go`);
    expect(row.textContent).not.toMatch(/more meanings/);
  });

  it('celebrates a drill unlocked this sitting and names the next one', () => {
    // Started at 50, ended at 60: crossed the rung at 55.
    const c = render({ itemsStudiedAfter: 60 });
    const card = c.querySelector('.mn-results-unlock');
    expect(card.classList.contains('is-reward')).toBe(true);
    expect(card.textContent).toMatch(/New drill unlocked/);
    expect(card.textContent).toMatch(/Ready in All drills/);
    expect(card.textContent).toMatch(/Next: .+ · \d+ meanings? to go/);
    expect(card.querySelector('.mn-ms-sparkles')).toBeTruthy();
  });

  it('shows what the sitting added to the drill meter', () => {
    const c = render({ itemsStudied: 36, itemsStudiedAfter: 40 });
    const card = c.querySelector('.mn-results-unlock');
    expect(card.classList.contains('is-reward')).toBe(false);
    expect(card.textContent).toMatch(/\+4 this session/);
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
    expect(mark.getAttribute('aria-label')).toBe('6 new meanings');
    expect(c.textContent).not.toMatch(/%/);
    expect(c.textContent).not.toMatch(/first try/);
    expect(c.textContent).toMatch(/Good start/);
    // No "these meanings come back …" line — it read as unclear.
    expect(c.querySelector('.mn-results-comeback')).toBeNull();
    expect(c.textContent).not.toMatch(/come back/);
  });

  it('keeps the accuracy ring once enough cards were graded', () => {
    const c = render();
    const mark = c.querySelector('.mn-results-mark');
    expect(mark.className).not.toContain('is-count');
    expect(mark.textContent).toMatch(/11\/14\s*first try/);
  });

  it('celebrates a rank reached this sitting (no ladder of arrows)', () => {
    // 40 cards today, 14 of them this sitting: 26 before (Alligator) → Panda now.
    const c = render();
    const row = c.querySelector('.mn-results-rank');
    expect(row.classList.contains('is-reward')).toBe(true);
    expect(row.textContent).toMatch(/New rank today/);
    // 40 cards at a goal of 20 → Panda (1.75×), Monk next.
    expect(row.textContent).toMatch(/Panda/);
    expect(row.textContent).toMatch(/more to Monk/);
    expect(c.textContent).not.toMatch(/→/);
  });

  it('shows the daily rank calmly when the sitting did not climb', () => {
    // 3 graded cards: 37 before, still Panda.
    const c = render({
      stats: { recall: 3, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 3 },
    });
    const row = c.querySelector('.mn-results-rank');
    expect(row.classList.contains('is-reward')).toBe(false);
    expect(row.textContent).toMatch(/Daily rank/);
    expect(row.textContent).toMatch(/Panda/);
    expect(row.querySelector('.mn-ms-sparkles')).toBeNull();
  });

  it('continues Today’s path from one CTA and passes the frozen meta on click', () => {
    const onContinuePath = vi.fn();
    const pathContinue = {
      eyebrow: "Today's path",
      cta: 'Continue · Tone gym',
      title: 'Tone gym',
      action: { type: 'daily-next', phase: { kind: 'tones', label: 'Tone gym' } },
    };
    const c = render({ pathContinue, onContinuePath });
    expect(c.querySelector('.mn-cta').textContent).toBe('Continue · Tone gym');
    // The CTA names the next step; no duplicate "Next on today's path" line.
    expect(c.textContent).not.toMatch(/Next on today/);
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
