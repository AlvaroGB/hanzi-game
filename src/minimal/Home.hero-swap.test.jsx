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
  it('shows rank flag, four domain funnels under it, and today effort', () => {
    const c = render();
    expect(c.textContent).toContain('Toward HSK 1');
    expect(c.textContent).not.toContain('toward HSK 2');
    expect(c.textContent).toMatch(/Study \d+ more cards to Snake|Study a card to reach Snake/);
    expect(c.textContent).not.toMatch(/more to 蛇/);
    expect(c.textContent).toMatch(/0%\s*Learned/);
    expect(c.textContent).toMatch(/0%\s*Learning/);
    expect(c.querySelector('.mn-campaign-rank')).toBeTruthy();
    expect(c.querySelector('.mn-campaign-level-pcts')).toBeTruthy();
    expect(c.querySelector('.mn-hero-rank-cluster')).toBeTruthy();
    expect(c.querySelector('.mn-hero-rank-empty')).toBeTruthy();
    expect(c.textContent).toMatch(/Meanings/);
    expect(c.textContent).toMatch(/Characters/);
    expect(c.textContent).toMatch(/Sounds/);
    expect(c.textContent).toMatch(/Grammar/);
    expect(c.textContent).not.toMatch(/Learned of \d+ HSK/);
    expect(c.textContent).not.toContain('HSK 1 only');
    expect(c.textContent).toMatch(/Today · 0 \/ 20 cards/);
    expect(c.querySelector('.mn-campaign-unlock-pct')).toBeNull();
    expect(c.textContent).not.toMatch(/lined up/);
    expect(c.querySelector('.mn-ring')).toBeNull();
    expect(c.querySelector('.mn-hero-lang')).toBeTruthy();
    expect(c.querySelector('.mn-hero-rank')).toBeTruthy();
    expect(c.querySelector('.mn-hero-head')).toBeTruthy();
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(4);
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
    // Zero-progress path: the character pillar only appears when there is real
    // HAND work (handwriting / next-characters). Map self-assessment — "Mark
    // known hanzi" / "Train exposed hanzi" — is proactive map work you open
    // Characters for, not path homework, so it must NOT be assigned here (see
    // pickCharacterPathStep). The ear pillar fills the slot instead.
    expect(c.textContent).not.toContain('Mark known hanzi');
    expect(c.textContent).not.toContain('Train exposed hanzi');
    expect(c.textContent).toContain('Tone Gym');
    // Hero keeps domain funnels as drill-down links (incl. Grammar).
    expect(c.textContent).toMatch(/Meanings/);
    expect(c.textContent).toMatch(/Characters/);
    expect(c.textContent).toMatch(/Sounds/);
    expect(c.textContent).toMatch(/Grammar/);
    expect(c.textContent).toMatch(/0\/\d+/);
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
    expect(c.textContent).toContain('Long Smart Mix · 80 cards');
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
  it('uses Toward HSK 2 while filling that level', () => {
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
    expect(c.textContent).toContain('Toward HSK 2');
    expect(c.textContent).not.toContain('toward HSK 3');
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
    expect(c.textContent).toContain('Toward HSK 3');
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
    // Inventory links (Meanings / Characters / Sounds) stay under the campaign.
    expect(c.textContent).toContain('Sounds');
    expect(c.textContent).toContain('Meanings');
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
    // The blurb is a plain sentence addressed to the learner. It deliberately no
    // longer names the source word ("from 中学生"): path captions are one short
    // human sentence each, with no bare ids, counts or "·" separators.
    if (c.textContent.includes('Reinforce: zh vs z')) {
      expect(c.textContent).toContain('Practise the sound that tripped you up');
      expect(c.textContent).not.toContain('中学生');
    }
  });
});
