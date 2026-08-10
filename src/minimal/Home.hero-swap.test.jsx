/* @vitest-environment jsdom */
// Guards for Today's path + primary CTA (evolved from the old Tone-Gym-first
// hero swap). Meanings-first: Smart Mix / daily session is always step 1; at
// most one map/ear quest (characters placement, Tone Gym, or reinforce); the
// hero CTA takes the learner to the first unfinished step in Today's Path.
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
import { HSK_TOTALS } from './data.js';
import { getTodayPathSteps } from './todayPath.js';
import { markPathStepDone } from './pathProgress.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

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
  it('shows an uncluttered HSK ring and one meaning-led progress summary', () => {
    const c = render();
    expect(c.textContent).toMatch(/HSK 1/);
    expect(c.textContent).toContain('Progress toward HSK 1');
    expect(c.textContent).toMatch(/Meanings/);
    expect(c.textContent).toMatch(/Characters/);
    expect(c.textContent).toMatch(/Sounds/);
    expect(c.textContent).not.toContain('HSK 1 only');
    expect(c.textContent).toMatch(/0 Learned/);
    expect(c.textContent).toMatch(/0 Learning/);
    expect(c.textContent).toContain('Earn HSK 2');
    expect(c.textContent).toContain('Learned to open HSK 2');
    expect(c.textContent).not.toMatch(/lined up/);
    expect(c.textContent).not.toMatch(/% of text/);
    expect(c.textContent).not.toMatch(/% learned/);
  });

  it('highlights Smart Mix first; map/ear is at most one path step', () => {
    const c = render();
    // Coach model: prove meanings first (daily session CTA + Smart Mix path row).
    expect(c.textContent).toContain("Take today's path");
    expect(c.textContent).toContain('Smart Mix');
    expect(c.textContent).not.toContain('Start here');
    const current = c.querySelector('[aria-current="step"]');
    expect(current).toBeTruthy();
    expect(current.textContent).toContain('Smart Mix');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Zero-progress path: place-hanzi quest wins over free Tone Gym (tracked < 40).
    expect(c.textContent).toContain('Mark known hanzi');
    // Hero keeps one clear summary; the other two maps are drill-down links.
    expect(c.textContent).toMatch(/Meanings/);
    expect(c.textContent).toMatch(/Characters/);
    expect(c.textContent).toMatch(/Sounds/);
    expect(c.textContent).toMatch(/0 Learned/);
    expect(c.textContent).not.toMatch(/0 lined up/);
  });


  it('does not render the retired newcomer nudge card', () => {
    const c = render();
    // The deleted nudge's body copy must be gone (the hero blurb differs).
    expect(c.textContent).not.toContain('Spend 5 minutes on tones before your first words');
  });

  it('offers an optional Smart Mix round only after every frozen path item is complete', () => {
    const snapshot = freshSnapshot();
    const onStudy = vi.fn();
    for (const step of getTodayPathSteps({ snapshot })) markPathStepDone(step.key);
    const c = render({ snapshot, onStudy });
    expect(c.textContent).toContain('Study an extra Smart Mix round!');
    expect(c.textContent).not.toContain("Take today's path");
    act(() => c.querySelector('.mn-cta').click());
    expect(onStudy).toHaveBeenCalledWith(null, { extraSmartMix: true });
  });

  it('opens the clicked Smart Mix row even when it is already complete and refresh is next', () => {
    const forgottenId = Object.keys(VOCAB_BY_ID).find((id) => VOCAB_BY_ID[id].hsk === 1);
    const snapshot = {
      ...freshSnapshot(),
      srsMap: { [forgottenId]: { everCorrect: true } },
      itemsStudied: 30,
      studiedEverCount: 30,
    };
    const onStudy = vi.fn();
    const onDailySession = vi.fn();
    getTodayPathSteps({ snapshot });
    markPathStepDone('smart-mix');

    const c = render({ snapshot, onStudy, onDailySession });
    const smartMixRow = [...c.querySelectorAll('.mn-path button')]
      .find((button) => button.textContent.includes('Smart Mix'));
    expect(smartMixRow).toBeTruthy();
    expect(c.querySelector('[aria-current="step"]')?.textContent).toContain('To refresh');

    act(() => smartMixRow.click());

    expect(onDailySession).not.toHaveBeenCalled();
    expect(onStudy).toHaveBeenCalledTimes(1);
    expect(onStudy).toHaveBeenCalledWith();
  });
});

describe('Home hero HSK funnel', () => {
  it('uses the active HSK 2 label without crowding it with status text', () => {
    const total = HSK_TOTALS[2];
    const learned = Math.floor(total / 2);
    const c = render({
      snapshot: {
        ...freshSnapshot(),
        activeHskFocus: 2,
        discoveredByHskLevel: { 1: 12, 2: total, 3: 0 },
        masteredByHskLevel: { 1: 12, 2: learned, 3: 0 },
      },
    });
    expect(c.textContent).toMatch(/HSK 2/);
    expect(c.textContent).toContain('Progress toward HSK 2');
    expect(c.textContent).not.toContain('HSK 2 only');
    expect(c.textContent).not.toContain('% learned');
  });

  it('renders a clean empty state for an HSK 3 focus', () => {
    const c = render({
      snapshot: {
        ...freshSnapshot(),
        activeHskFocus: 3,
        discoveredByHskLevel: { 1: 99, 2: 99, 3: 0 },
        masteredByHskLevel: { 1: 99, 2: 99, 3: 0 },
      },
    });
    expect(c.textContent).toMatch(/HSK 3/);
    expect(c.textContent).not.toMatch(/% learned/);
  });
});

describe('Home hero swap — all units passed (ear trained)', () => {
  it('restores the Smart Mix hero and features two drills (no More disclosure)', () => {
    seedMasteredLedger();
    const c = render();
    expect(c.textContent).toContain('Smart Mix');
    // Primary CTA is the composed daily session (not Tone Start here).
    expect(c.textContent).toContain("Take today's path");
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Sounds retain its own equally weighted progress card.
    expect(c.textContent).toContain('Sounds');
    expect(c.textContent).toContain('Open ›');
    // The old "More practice" disclosure is gone; featured drills sit on the path.
    expect(c.textContent).not.toContain('More practice');
    // Two unlocked baseline drills of different skills are always available at 0
    // studied. The featured pair is day-stable; at least two baseline labels
    // should appear on Today. (Was three — trimmed to two so the numbered path
    // stays short enough to leave the notification log room on a phone.)
    const featuredLabels = [
      'Recall meaning', 'Read in context', 'Word listening', 'Tone match',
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
    expect(c.textContent).toMatch(/Take today's path|Smart Mix/);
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
