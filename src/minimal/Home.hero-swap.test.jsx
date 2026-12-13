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

function expand(container, sectionClass) {
  const btn = container.querySelector(`${sectionClass} .mn-collapse-btn`);
  act(() => btn.click());
}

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
  try { sessionStorage.clear(); } catch { /* no storage */ }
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
  it('shows a 44px Sign in with Google on the Today header', () => {
    const onSignIn = vi.fn();
    const c = render({ isDesktop: false, onSignIn });
    const btn = c.querySelector('[data-testid="home-google-signin"]');
    expect(btn).toBeTruthy();
    expect(btn.textContent).toMatch(/Sign in/);
    expect(btn.getAttribute('aria-label')).toMatch(/Sign in/);
    expect(btn.getAttribute('title')).toMatch(/Sign in/);
    expect(btn.style.minHeight === '44px' || btn.style.height === '44px').toBe(true);
    act(() => { btn.click(); });
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('keeps the saying under Today, not beside the header actions', () => {
    const c = render({ isDesktop: true });
    const title = c.querySelector('h1');
    const saying = [...c.querySelectorAll('button')].find((b) => /Play sentence/i.test(b.getAttribute('aria-label') || ''));
    const bell = c.querySelector('button[aria-label^="Notifications"]');
    expect(title?.parentElement).toBe(saying?.parentElement?.parentElement);
    expect(bell?.parentElement).not.toBe(saying?.parentElement);
    expect(saying?.compareDocumentPosition(bell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(saying?.parentElement?.textContent).toMatch(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/);
    expect(saying?.parentElement?.querySelector('.mn-mono')?.textContent).toBeTruthy();
  });

  it('keeps the phone header to Sign in + notifications (rest lives under More)', () => {
    const c = render({ isDesktop: false, onSignIn: vi.fn() });
    const actions = c.querySelector('.mn-page-header-actions');
    const buttons = actions ? [...actions.querySelectorAll('button')] : [];
    expect(buttons.length).toBe(2);
    expect(c.querySelector('[data-tour="guided-tour-button"]')).toBeNull();
    expect(c.querySelector('button[aria-label="Settings"]')).toBeNull();
    const bell = c.querySelector('button[aria-label="Notifications"]');
    expect(bell?.getAttribute('title')).toBe('Notifications');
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
    const bell = c.querySelector('button[aria-label="Notifications"]');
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
  it('zero state: one line on today’s session, the daily goal, no empty bars or badges', () => {
    const c = render();
    const hero = c.querySelector('[data-tour="today-hero"]');
    expect(hero).toBeTruthy();
    expect(hero.textContent).toContain('HSK 1');
    expect(c.textContent).not.toContain('Toward HSK');
    expect(c.textContent).not.toContain('Your first session starts HSK 1');
    expect(c.textContent).not.toContain('Progress toward HSK 1');
    expect(hero.querySelector('.mn-today-lede')?.textContent)
      .toMatch(/^\d+ short steps today, starting with your first HSK 1 meanings\.$/);
    // No progress yet → no progress bars, no unlock notch, no ghost rank badge.
    expect(hero.querySelectorAll('.mn-today-track').length).toBe(0);
    expect(hero.querySelector('.mn-today-unlock-mark')).toBeNull();
    expect(hero.querySelector('.mn-today-rank')).toBeNull();
    expect(c.querySelector('.mn-hero-rank-empty')).toBeNull();
    // The daily goal stays visible as text.
    expect(hero.textContent).toMatch(/Daily goal/);
    expect(c.querySelector('.mn-today-effort-count')?.textContent).toMatch(/0\s*\/\s*20/);
    expect(c.textContent).not.toMatch(/HSK 1 · four faces/);
    expect(c.querySelector('.mn-ring')).toBeNull();
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(0);
  });

  it('shows the level and daily bars once there is progress', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    const now = Date.now();
    const track = { repetitions: 8, lastSeen: now, interval: 21, easeFactor: 2.5, nextReview: now + 1e9 };
    const c = render({
      snapshot: {
        ...freshSnapshot(),
        itemsStudied: 1,
        studiedEverCount: 1,
        daily: { current: 12, goal: 20, percentage: 60, remaining: 8 },
        srsMap: {
          [id]: {
            everCorrect: true, introduced: true, lastSeen: now,
            knowledgeEvidence: { learnedAt: now },
            recall: track, reading: track, listening: track,
          },
        },
      },
    });
    const hero = c.querySelector('[data-tour="today-hero"]');
    expect(hero.querySelector('.mn-today-lede')).toBeNull();
    expect(hero.textContent).toMatch(/Level progress/);
    expect(hero.querySelectorAll('.mn-today-track').length).toBe(2);
    expect(hero.querySelector('.mn-today-unlock-mark')).toBeTruthy();
    expect(c.querySelector('.mn-today-effort-count')?.textContent).toMatch(/12\s*\/\s*20/);
  });

  it('opens Today’s path with the steps, focus behind a compact control', () => {
    const c = render();
    const path = c.querySelector('[data-tour="today-path"]');
    // No collapse chrome on the path, on any width.
    expect(path.querySelector('.mn-collapse-btn')).toBeNull();
    expect(path.querySelectorAll('.mn-path-step').length).toBeGreaterThan(0);
    // Focus is one trigger, not a grid of toggles before the steps.
    const trigger = path.querySelector('.mn-focus-trigger');
    expect(trigger?.textContent).toMatch(/Focus\s*Balanced/);
    expect(document.querySelector('.mn-focus-opt')).toBeNull();
    expect(trigger.compareDocumentPosition(path.querySelector('.mn-path')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => trigger.click());
    expect(document.querySelectorAll('.mn-focus-opt').length).toBe(7);
    // Step 1 is the obvious next action.
    const first = path.querySelector('.mn-path-step');
    expect(first.classList.contains('is-now')).toBe(true);
    expect(first.querySelector('[aria-current="step"]')).toBeTruthy();
  });

  it('keeps keyboard focus inside the Focus popover and returns it on Escape', () => {
    const c = render();
    const trigger = c.querySelector('[data-tour="today-path"] .mn-focus-trigger');
    act(() => trigger.focus());
    act(() => trigger.click());
    const opts = [...document.querySelectorAll('.mn-focus-opt:not([disabled])')];
    expect(opts.length).toBeGreaterThan(1);
    // Opening moves focus to the selected option (Balanced on a fresh profile).
    expect(document.activeElement).toBe(document.querySelector('.mn-focus-opt[aria-pressed="true"]'));
    const tab = (shiftKey = false) => act(() => {
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true }));
    });
    const buttons = [...document.querySelectorAll('.mn-focus-pop button:not([disabled])')];
    const start = buttons.indexOf(document.activeElement);
    tab();
    expect(buttons.indexOf(document.activeElement)).toBe((start + 1) % buttons.length);
    // Shift+Tab from the first button wraps to the last, never leaving the dialog.
    act(() => buttons[0].focus());
    tab(true);
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    act(() => {
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(document.querySelector('.mn-focus-pop')).toBeNull();
    expect(document.activeElement).toBe(trigger);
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

  it('keeps the drill catalogue behind Show, with locked teasers', () => {
    const c = render();
    expect(c.querySelectorAll('.mn-home-drills-section .mn-drill-tile').length).toBe(0);
    expect(c.textContent).not.toContain('All drills');
    expand(c, '.mn-home-drills-section');
    const tiles = c.querySelectorAll('.mn-home-drills-section .mn-drill-tile');
    expect(tiles.length).toBeGreaterThan(0);
    const locked = c.querySelectorAll('.mn-home-drills-section .mn-drill-tile.is-locked');
    expect(locked.length).toBeGreaterThan(0);
    expect(c.querySelector('.mn-home-drills-section .mn-drill-tile-lock-badge')).toBeTruthy();
    expect(c.querySelector('.mn-home-drills-section .mn-drill-unlock')).toBeNull();
    expect(c.textContent).toMatch(/Recall meaning|Word listening|Tone gym/);
  });

  it('highlights Smart Mix first; map/ear is at most one path step', () => {
    const c = render();
    // Coach model: prove meanings first (daily session CTA + Smart Mix path row).
    expect(c.textContent).toContain("Take today's path");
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
    expect(c.textContent).toContain('Keep studying');
    expect(c.textContent).not.toContain('Long Smart Mix');
    expect(c.textContent).not.toContain("Take today's path");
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
    expect(c.textContent).toContain("Take today's path");
    expect(c.textContent).not.toContain('Start here · Tone Gym');
    expect(c.textContent).not.toContain('Then: Smart Mix');
    // Ear mastery ≠ meaning progress — four faces stay off until a word is Learned.
    expect(c.querySelectorAll('.mn-domain-funnel').length).toBe(0);
    expect(c.textContent).toContain('Meet your first meanings');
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
    expect(c.textContent).toMatch(/Take today's path|Smart Mix/);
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
    // The blurb is a plain sentence addressed to the learner. It deliberately no
    // longer names the source word ("from 中学生"): path captions are one short
    // human sentence each, with no bare ids, counts or "·" separators.
    if (c.textContent.includes('Reinforce: zh vs z')) {
      expect(c.textContent).toContain('Practise the sound that tripped you up');
      expect(c.textContent).not.toContain('中学生');
    }
  });
});

describe('Today: one plan, one due statement', () => {
  const dueSnapshot = (n) => {
    const now = Date.now();
    const ids = Object.keys(VOCAB_BY_ID).filter((id) => VOCAB_BY_ID[id].hsk === 1).slice(0, n);
    const track = { repetitions: 3, interval: 3, easeFactor: 2.5, nextReview: now - 3600_000, lastSeen: now - 86400_000 };
    const srsMap = Object.fromEntries(ids.map((id) => [id, { introduced: true, everCorrect: true, lastSeen: now - 86400_000, recall: { ...track } }]));
    return { ...freshSnapshot(), srsMap, studiedCount: n, studiedEverCount: n, itemsStudied: n };
  };

  it('ties the due pile to the daily goal in one line before the first card', () => {
    render({ snapshot: dueSnapshot(25) });
    expect(container.querySelector('.mn-today-due-note')?.textContent)
      .toBe('25 reviews due. A full day is 20 cards — the rest can wait.');
  });

  it('says the goal covers a small pile', () => {
    render({ snapshot: dueSnapshot(6) });
    expect(container.querySelector('.mn-today-due-note')?.textContent)
      .toBe('6 reviews due — today’s 20 cards cover them.');
  });

  it('keeps Smart Mix on the path, not repeated in Your drills', () => {
    render({ snapshot: dueSnapshot(6) });
    expect([...container.querySelectorAll('.mn-path-title')].map((e) => e.textContent)).toContain('Smart Mix');
    expand(container, '.mn-home-drills-section');
    const launchers = [...container.querySelectorAll('.mn-catalogue-start .mn-catalogue-tile-title')].map((e) => e.textContent);
    expect(launchers).not.toContain('Smart Mix');
    expect(launchers).toContain('Mock exam');
    expect(container.querySelector('.mn-today-drills-lede')?.textContent).toBe('Practise something specific');
  });
});
