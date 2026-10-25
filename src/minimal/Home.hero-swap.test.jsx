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

describe('Today phone header', () => {
  it('keeps Sign in with Google one tap away in the Today menu', () => {
    const onSignIn = vi.fn();
    const c = render({ isDesktop: false, onSignIn });
    // Header carries one menu icon, not a row of round controls.
    expect(c.querySelector('[data-testid="home-google-signin"]')).toBeNull();
    act(() => { c.querySelector('[data-testid="today-menu"]').click(); });
    const btn = document.querySelector('[data-testid="home-google-signin"]');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toMatch(/Sign in/);
    expect(btn.classList.contains('mn-today-menu-row')).toBe(true); // 52px row
    act(() => { btn.click(); });
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('keeps the saying under Today, not beside the round controls', () => {
    const c = render({ isDesktop: true, onOpenFeedback: vi.fn(), onStartTour: vi.fn() });
    const title = c.querySelector('h1');
    const saying = [...c.querySelectorAll('button')].find((b) => /Play sentence/i.test(b.getAttribute('aria-label') || ''));
    const menu = c.querySelector('[data-testid="today-menu"]');
    expect(title?.parentElement).toBe(saying?.parentElement?.parentElement);
    expect(menu?.parentElement).not.toBe(saying?.parentElement);
    expect(saying?.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The guided tour moved into the menu.
    act(() => { menu.click(); });
    expect(document.querySelector('[data-tour="guided-tour-button"]')).toBeTruthy();
    expect(saying?.parentElement?.textContent).toMatch(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/);
    expect(saying?.parentElement?.querySelector('.mn-mono')?.textContent).toBeTruthy();
  });

  it('hides the header Sign in on desktop (sidebar owns it)', () => {
    const c = render({ isDesktop: true, onSignIn: vi.fn() });
    expect(c.querySelector('[data-testid="home-google-signin"]')).toBeNull();
  });
});

describe('Today notifications empty', () => {
  it('offers Take today’s path instead of a dead caption', () => {
    const onStudy = vi.fn();
    const c = render({ onStudy, notifications: [] });
    act(() => { c.querySelector('[data-testid="today-menu"]').click(); });
    const bell = document.querySelector('button[aria-label="Notifications"]');
    expect(bell).toBeTruthy();
    act(() => { bell.click(); });
    const empty = document.querySelector('[data-testid="today-notif-empty"]');
    expect(empty).toBeTruthy();
    expect(empty.textContent).toMatch(/All quiet for now/);
    const cta = document.querySelector('[data-testid="today-notif-study"]');
    expect(cta).toBeTruthy();
    act(() => { cta.click(); });
    expect(onStudy).toHaveBeenCalled();
    expect(document.querySelector('[data-testid="today-notif-empty"]')).toBeNull();
  });
});

describe('Home hero swap — empty ledger (meanings first, ear as side step)', () => {
  it('shows rank flag, HSK target, and today effort — no empty museum faces', () => {
    const c = render();
    expect(c.textContent).toContain('HSK 1');
    expect(c.textContent).not.toContain('Toward HSK');
    expect(c.textContent).not.toContain('Progress toward HSK 1');
    expect(c.textContent).not.toMatch(/Reach 90% to unlock HSK 2/);
    expect(c.querySelector('.mn-campaign-gate')).toBeNull();
    expect(c.querySelector('.mn-campaign-unlock-mark')).toBeNull();
    expect(c.textContent).not.toMatch(/\d+\s*\/\s*\d+\s*Learned/);
    expect(c.textContent).not.toMatch(/HSK 1 · four faces/);
    expect(c.querySelector('.mn-campaign-faces-label')).toBeNull();
    expect(c.querySelector('.mn-campaign-rank')).toBeNull();
    expect(c.querySelector('.mn-campaign-target-pct')).toBeNull();
    expect(c.querySelector('.mn-today-progress-text')?.textContent).toMatch(/HSK 1/);
    expect(c.querySelector('.mn-campaign-level-pcts')).toBeNull();
    expect(c.querySelector('.mn-campaign-lens-chip')).toBeNull();
    // Minimal Today: no flag circle, no rank badge (rank lives on Progress).
    expect(c.querySelector('.mn-hero-rank-cluster')).toBeNull();
    expect(c.querySelector('.mn-hero-rank-empty')).toBeNull();
    expect(c.textContent).not.toMatch(/Learned of \d+ HSK/);
    expect(c.textContent).not.toContain('HSK 1 only');
    expect(c.querySelector('.mn-today-progress-text')?.textContent).toMatch(/today/);
    expect(c.querySelector('.mn-today-effort-count')?.textContent).toMatch(/0\s*\/\s*20/);
    expect(c.querySelector('.mn-today-progress-track')).toBeTruthy();
    expect(c.querySelector('.mn-today-effort-rank')).toBeNull();
    expect(c.querySelector('.mn-campaign-unlock-pct')).toBeNull();
    expect(c.textContent).not.toMatch(/lined up/);
    expect(c.querySelector('.mn-ring')).toBeNull();
    expect(c.querySelector('.mn-hero-lang')).toBeNull();
    expect(c.querySelector('.mn-hero-rank')).toBeNull();
    expect(c.querySelector('[data-tour="today-cta"]')?.textContent).toBe('Continue');
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(0);
  });

  it('keeps four faces and the skill radar off Today once a meaning is Learned', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    const now = Date.now();
    const track = { repetitions: 8, lastSeen: now, interval: 21, easeFactor: 2.5, nextReview: now + 1e9 };
    const c = render({
      snapshot: {
        ...freshSnapshot(),
        itemsStudied: 1,
        studiedEverCount: 1,
        srsMap: {
          [id]: {
            everCorrect: true,
            introduced: true,
            lastSeen: now,
            knowledgeEvidence: { learnedAt: now },
            recall: track,
            reading: track,
            listening: track,
          },
        },
      },
    });
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(0);
    expect(c.textContent).not.toMatch(/HSK 1 · four faces/);
    expect(c.querySelector('.mn-home-skills-section')).toBeNull();
    expect(c.querySelector('[data-tour="today-cta"]')).toBeTruthy();
    expect(c.querySelector('[data-tour="today-path"]')).toBeTruthy();
  });

  it('shows a compact row of unlocked drills not on the path (locks live in the picker)', () => {
    const c = render();
    const chips = c.querySelectorAll('.mn-home-drills-section .mn-drill-strip .mn-drill-chip');
    expect(chips.length).toBeLessThanOrEqual(18);
    // Never offers a drill that is already a step on today's path.
    const pathTitles = [...c.querySelectorAll('.mn-today-path .mn-path-title')].map(e => e.textContent);
    const chipLabels = [...chips].map(e => e.querySelector('.mn-drill-chip-label')?.textContent);
    expect(chipLabels.filter(l => pathTitles.includes(l))).toEqual([]);
    // No locked teasers or grid tiles on Today any more.
    expect(c.querySelector('.mn-home-drills-section .mn-drill-tile')).toBeNull();
    expect(c.querySelector('.mn-home-drills-section .mn-drill-tile-lock-badge')).toBeNull();
    expect(c.querySelector('.mn-home-drills-section .mn-drill-unlock')).toBeNull();
    expect(c.textContent).toMatch(/Tone gym|Word listening|Say it out loud|Handwriting|Next characters/);
  });

  it('highlights Smart Mix first; map/ear is at most one path step', () => {
    const c = render();
    // Coach model: prove meanings first (daily session CTA + Smart Mix path row).
    expect(c.querySelector('[data-tour="today-cta"]')?.getAttribute('title')).toBe("Take today's path");
    expect(c.textContent).toContain('Study');
    expect(c.textContent).not.toContain('Smart Mix');
    expect(c.textContent).not.toContain('Start here');
    const current = c.querySelector('[aria-current="step"]');
    expect(current).toBeTruthy();
    expect(current.textContent).toContain('Study');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Zero-progress path: the character pillar only appears when there is real
    // HAND work (handwriting / next-characters). Map self-assessment — "Mark
    // known hanzi" / "Train exposed hanzi" — is proactive map work you open
    // Characters for, not path homework, so it must NOT be assigned here (see
    // pickCharacterPathStep). The ear pillar fills the slot instead.
    expect(c.textContent).not.toContain('Mark known hanzi');
    expect(c.textContent).not.toContain('Train exposed hanzi');
    expect(c.textContent).toContain('Tone gym');
    // Empty slate: four faces would look like leftover museum before starting.
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(0);
    expect(c.textContent).not.toMatch(/HSK 1 · four faces/);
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
    expect(c.querySelector('[data-tour="today-cta"]')?.getAttribute('title')).toBe('Keep studying');
    expect(c.textContent).not.toContain('Long Smart Mix');
    expect(c.querySelector('[data-tour="today-cta"]')?.getAttribute('title')).not.toBe("Take today's path");
    act(() => c.querySelector('.mn-cta').click());
    expect(onStudy).toHaveBeenCalledWith(null, { endless: true, postPathExtra: true });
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
  it('uses HSK 2 while filling that level', () => {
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
    expect(c.textContent).toContain('HSK 2');
    expect(c.textContent).not.toContain('Toward HSK');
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
    expect(c.textContent).toContain('HSK 3');
    expect(c.textContent).not.toContain('Toward HSK');
    expect(c.textContent).not.toMatch(/% learned/);
  });
});

describe('Home hero swap — all units passed (ear trained)', () => {
  it('restores the Smart Mix hero and features two drills (no More disclosure)', () => {
    seedMasteredLedger();
    const c = render();
    expect(c.textContent).toMatch(/Study|Smart Mix/);
    // Primary CTA is the composed daily session (not Tone Start here).
    expect(c.querySelector('[data-tour="today-cta"]')?.getAttribute('title')).toBe("Take today's path");
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Ear mastery ≠ meaning progress — four faces stay off until a word is Learned.
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(0);
    // Path rows are single-line now: the step name shows, its blurb does not.
    expect(c.textContent).not.toContain('Meet your first meanings');
    // The old "More practice" disclosure is gone; featured drills sit on the path.
    expect(c.textContent).not.toContain('More practice');
    // Two unlocked baseline drills of different skills are always available at 0
    // studied. The featured pair is day-stable; at least two baseline labels
    // should appear on Today. (Was three — trimmed to two so the numbered path
    // stays short enough to leave the notification log room on a phone.)
    const featuredLabels = [
      'Recall meaning', 'Read in context', 'Word listening', 'Tone match',
      'Stroke order', 'Say it out loud', 'Sentence Bloom', 'Tone gym',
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
    expect(c.querySelector('[data-tour="today-cta"]')?.getAttribute('title')).toMatch(/Take today's path|Smart Mix/);
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // With empty char ledger, the single map/ear step is still place-hanzi
    // (Tone Gym surfaces once placement is past the threshold, or via Sounds).
    expect(c.textContent).toMatch(/Mark known hanzi|Tone gym|Sounds/);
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
    expect(c.textContent).toMatch(/Reinforce: zh vs z|Tone gym/);
    // Path rows are single-line: no blurb, and never the bare source word.
    if (c.textContent.includes('Reinforce: zh vs z')) {
      expect(c.textContent).not.toContain('Practise the sound that tripped you up');
      expect(c.textContent).not.toContain('中学生');
    }
  });
});
