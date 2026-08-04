/* @vitest-environment jsdom */
// Guards for the Tone-Gym-first Home hero swap (Step 7).
//
// Until the phonetics ledger reports every unit mastered, Tone Gym takes the
// "Start here" hero slot in the Practice column and Smart Mix drops to a normal
// row. Once mastered, Smart Mix reclaims the hero and Tone Gym becomes a row
// marked "Ear trained". A seeded reinforce suggestion surfaces a "Reinforce" row.
//
// The ledger is a localStorage store (hanzi_phonetics_ledger); each test seeds it
// directly and clears storage in beforeEach so the reads are deterministic.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import Home from './Home.jsx';
import { TONE_GYM_UNITS } from './phoneticsLedger.js';
import { clearToneWarmupDone, markToneWarmupDone } from './toneWarmup.js';

const LEDGER_KEY = 'hanzi_phonetics_ledger';

// A minimal snapshot sufficient for Home's derived reads (fresh, zero-progress).
function freshSnapshot() {
  return {
    streak: { count: 0 },
    studiedCount: 0,
    studiedEverCount: 0,
    srsMap: {},
    hsk: [1],
    daily: { current: 0, goal: 20, percentage: 0, remaining: 20 },
  };
}

// Seed a ledger with every element passed → masterySummary().mastered === true.
function seedMasteredLedger() {
  const elements = {};
  for (const u of TONE_GYM_UNITS) {
    for (const k of u.elements) elements[k] = { window: [1, 1, 1, 1, 1, 1], passedAt: Date.now() };
  }
  localStorage.setItem(LEDGER_KEY, JSON.stringify({ version: 1, elements, suggestions: [] }));
}

let container;
// Held so afterEach can unmount it. Detaching the container alone leaves the
// React root alive, and its scheduler can then fire a task after jsdom has torn
// the environment down — surfacing as "ReferenceError: window is not defined"
// attributed to whichever file happens to be running next.
let reactRoot;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* no storage */ }
  clearToneWarmupDone();
});
afterEach(() => {
  if (reactRoot) { act(() => reactRoot.unmount()); reactRoot = null; }
  if (container) { container.remove(); container = null; }
});

function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  reactRoot = root;
  act(() => {
    root.render(
      <Home
        snapshot={freshSnapshot()}
        onStudy={() => {}}
        onToneGym={vi.fn()}
        onBloom={() => {}}
        isDesktop={false}
        {...props}
      />,
    );
  });
  return container;
}

describe('Home hero swap — empty ledger (meanings first, ear as side step)', () => {
  it('highlights Smart Mix first; Tone Gym is at most one map/ear step', () => {
    const c = render();
    // Coach model: prove meanings first; ear is a single optional path row.
    expect(c.textContent).toContain('Tone Gym');
    expect(c.textContent).toContain('Smart Mix');
    expect(c.textContent).not.toContain('Start here');
    const current = c.querySelector('[aria-current="step"]');
    expect(current).toBeTruthy();
    expect(current.textContent).toContain('Smart Mix');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Territory strip always surfaces Meanings / Hanzi / Sounds.
    expect(c.textContent).toMatch(/Meanings|Hanzi|Sounds/);
  });


  it('does not render the retired newcomer nudge card', () => {
    const c = render();
    // The deleted nudge's body copy must be gone (the hero blurb differs).
    expect(c.textContent).not.toContain('Spend 5 minutes on tones before your first words');
  });
});

describe('Home hero swap — all units passed (ear trained)', () => {
  it('restores the Smart Mix hero and features two drills (no More disclosure)', () => {
    seedMasteredLedger();
    const c = render();
    expect(c.textContent).toContain('Smart Mix');
    // Primary path pill is "Continue"; left CTA is continue/free practice (not Tone Start here).
    expect(c.textContent).toContain('Continue');
    expect(c.textContent).toMatch(/Continue studying|Free practice|Study due meanings/);
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // The old "More practice" disclosure is gone; featured drills sit on the path.
    expect(c.textContent).not.toContain('More practice');
    // Two unlocked baseline drills of different skills are always available at 0
    // studied. The featured pair is day-stable; at least two baseline labels
    // should appear on Today. (Was three — trimmed to two so the numbered path
    // stays short enough to leave the notification log room on a phone.)
    const featuredLabels = [
      'Recall meaning', 'Read in context', 'Listen & understand', 'Tone match',
      'Stroke order', 'Say it aloud', 'Sentence Bloom', 'Tone Gym',
    ];
    const hits = featuredLabels.filter(label => c.textContent.includes(label));
    expect(hits.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Home hero swap — after Tone Gym warm-up round', () => {
  it('hands the primary CTA to Smart Mix while ear is still learning', () => {
    markToneWarmupDone();
    const c = render();
    // Primary is meaning path, not another forced Tone Gym start.
    expect(c.textContent).toMatch(/Continue studying|Free practice|Study due meanings|Smart Mix/);
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Ear stays on the path as the single map/ear step (not a second "Open Sounds").
    expect(c.textContent).toContain('Tone Gym');
    expect(c.textContent).not.toContain('Keep training your ear');
  });
});

describe('Home hero swap — seeded reinforce suggestion', () => {
  it('renders a "Reinforce" row derived from the suggestion key', () => {
    localStorage.setItem(LEDGER_KEY, JSON.stringify({
      version: 1,
      elements: {},
      suggestions: [{ key: 'c:zh-z', wordId: '中学生', at: Date.now() }],
    }));
    const c = render();
    expect(c.textContent).toContain('Reinforce: zh vs z');
    // Caption names the word the miss came from.
    expect(c.textContent).toContain('中学生');
  });
});
