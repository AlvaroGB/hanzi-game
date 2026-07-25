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
beforeEach(() => {
  try { localStorage.clear(); } catch { /* no storage */ }
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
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

describe('Home hero swap — empty ledger (Tone Gym recommended)', () => {
  it('shows the Tone Gym hero with "Start here" and Smart Mix as a row', () => {
    const c = render();
    // Tone Gym hero + its Start-here pill (ear first, then Smart Mix for vocab).
    expect(c.textContent).toContain('Tone Gym');
    expect(c.textContent).toContain('Start here');
    expect(c.textContent).toMatch(/Warm up your ear|Main vocab path/);
    // Smart Mix is demoted to a normal list row, not gone.
    expect(c.textContent).toContain('Smart Mix');
  });


  it('does not render the retired newcomer nudge card', () => {
    const c = render();
    // The deleted nudge's body copy must be gone (the hero blurb differs).
    expect(c.textContent).not.toContain('Spend 5 minutes on tones before your first words');
  });
});

describe('Home hero swap — all units passed (ear trained)', () => {
  it('restores the Smart Mix hero and marks the Tone Gym row trained', () => {
    seedMasteredLedger();
    const c = render();
    expect(c.textContent).toContain('Smart Mix');
    // Primary path pill is "Continue" (was "Recommended"); secondary tools sit under More.
    expect(c.textContent).toContain('Continue');
    expect(c.textContent).toContain('More practice');
    // Expand More to surface the trained Tone Gym badge.
    const more = Array.from(c.querySelectorAll('button')).find(b => /More practice/i.test(b.textContent || ''));
    expect(more).toBeTruthy();
    act(() => { more.click(); });
    expect(c.textContent).toContain('Ear trained');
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
