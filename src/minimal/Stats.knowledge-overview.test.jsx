/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';

import Stats from './Stats.jsx';

function heatWeeks() {
  const start = new Date(2026, 5, 1);
  return Array.from({ length: 12 }, (_, week) => (
    Array.from({ length: 7 }, (_, day) => {
      const d = new Date(start);
      d.setDate(start.getDate() + week * 7 + day);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { date, count: week === 11 && day > 3 ? 0 : (week + day) % 5 };
    })
  ));
}

function snapshot() {
  const skillMastery = {};
  for (const key of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
    skillMastery[key] = { studied: 12, mastered: 5 };
  }
  return {
    learnedCount: 14,
    masteredCount: 14,
    streak: { count: 2 },
    heat: { weeks: heatWeeks() },
    skillMastery,
    srsMap: {},
    discoveredCount: 32,
    studiedEverCount: 20,
    forgottenCount: 1,
    learnedByHskLevel: { 1: 14, 2: 0, 3: 0 },
    masteredByHskLevel: { 1: 14, 2: 0, 3: 0 },
    rankRecords: { bestIndex: -1, dragonDays: 0 },
    itemsStudied: 20,
    daily: { current: 8, goal: 20, tier: null },
    hsk: [1, 2, 3],
  };
}

let container;
let root;

beforeEach(() => {
  try { localStorage.clear(); } catch { /* no storage */ }
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  if (root) act(() => root.unmount());
  root = null;
  if (container) container.remove();
  container = null;
});

describe('Stats knowledge overview', () => {
  it('opens on capability, then HSK, then habit — not a second Today dashboard', () => {
    act(() => {
      root.render(<Stats snapshot={snapshot()} progressReady isDesktop />);
    });

    expect(container.textContent).toContain('What you know');
    expect(container.textContent).toMatch(/14 meanings Learned/);
    for (const label of ['Meanings', 'Characters', 'Sounds', 'Grammar']) {
      expect(container.textContent).toContain(label);
    }
    expect(container.textContent).toMatch(/Learning/);
    expect(container.textContent).toMatch(/Learned/);
    expect(container.textContent).toContain('By HSK level');
    expect(container.textContent).toContain('Your days');
    expect(container.textContent).toMatch(/everyday|Sound Map|patterns/i);
    expect(container.textContent).not.toContain('Tone Gym');
    expect(container.textContent).not.toContain('Your pipeline');
    expect(container.textContent).not.toContain('Skill mastery');
    expect(container.textContent).not.toContain('Today’s form');
    expect(container.querySelectorAll('.mn-row-tap')).toHaveLength(0);
    expect(container.querySelectorAll('.mn-knowledge-pillar').length).toBe(4);
  });
});
