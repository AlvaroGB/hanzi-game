/* @vitest-environment jsdom */
// Guards for Today's path + primary CTA (evolved from the old Tone-Gym-first
// hero swap). Meanings-first: Smart Mix / daily session is always step 1; at
// most one map/ear quest (characters placement, Tone Gym, or reinforce); CTA
// is "Start/Continue today's session".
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
  it('highlights Smart Mix first; map/ear is at most one path step', () => {
    const c = render();
    // Coach model: prove meanings first (daily session CTA + Smart Mix path row).
    expect(c.textContent).toMatch(/Start today's session|Continue today's session/);
    expect(c.textContent).toContain('Smart Mix');
    expect(c.textContent).not.toContain('Start here');
    const current = c.querySelector('[aria-current="step"]');
    expect(current).toBeTruthy();
    expect(current.textContent).toContain('Smart Mix');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Zero-progress path: place-hanzi quest wins over free Tone Gym (tracked < 40).
    expect(c.textContent).toContain('Mark known hanzi');
    // Territory strip always surfaces Meanings / Characters / Sounds (succinct status).
    expect(c.textContent).toMatch(/Meanings/);
    expect(c.textContent).toMatch(/Characters/);
    expect(c.textContent).toMatch(/Sounds/);
    expect(c.textContent).toMatch(/Shelf|Train|Map/);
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
    // Primary CTA is the composed daily session (not Tone Start here).
    expect(c.textContent).toMatch(/Continue today's session|Start today's session/);
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Sounds territory reflects mastery.
    expect(c.textContent).toContain('Mastered');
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
    expect(c.textContent).toMatch(/Continue today's session|Start today's session|Smart Mix/);
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // With empty char ledger, the single map/ear step is still place-hanzi
    // (Tone Gym surfaces once placement is past the threshold, or via Sounds).
    expect(c.textContent).toMatch(/Mark known hanzi|Tone Gym|Sounds/);
    expect(c.textContent).not.toContain('Keep training your ear');
  });
});

describe('Home hero swap — seeded reinforce suggestion', () => {
  it('surfaces a phonetics suggestion on the sounds path (Reinforce or Tone Gym)', () => {
    localStorage.setItem(LEDGER_KEY, JSON.stringify({
      version: 1,
      elements: {},
      suggestions: [{ key: 'c:zh-z', wordId: '中学生', at: Date.now() }],
    }));
    const c = render();
    // Sounds pillar rotates by day seed among Reinforce / Tone Gym / listen drills.
    // With a suggestion present, either Reinforce or Tone Gym (always a candidate)
    // fills the ear step — never a blank sounds slot.
    expect(c.textContent).toMatch(/Reinforce: zh vs z|Tone Gym/);
    // Caption / blurb names the word when Reinforce wins the slot.
    if (c.textContent.includes('Reinforce: zh vs z')) {
      expect(c.textContent).toContain('中学生');
    }
  });
});
