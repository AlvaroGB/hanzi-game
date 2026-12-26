/* @vitest-environment jsdom */
// Regression guard for bug-hunt iter2 #2: an answer given in the last ~780 ms
// before a section deadline was dropped and graded wrong.
//
// The bug: a picked option was recorded only inside the delayed onDone (scheduled
// FLASH_MS after the tap). If the section wall-clock deadline passed during that
// flash, the timer effect called nextSection(); the item unmounted, its cleanup
// cleared the pending advance timer, onDone never fired, and responsesRef never
// got the answer — so a correct answer scored as unanswered/wrong.
//
// The fix records the response SYNCHRONOUSLY at pick time (onPick), leaving the
// flash/advance for UX only. This test drives a real sitting with fake timers,
// picks an option in the final section, then forces the section to auto-submit
// mid-flash — and asserts the pick is present in the responses handed to scoring.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn() }));
vi.mock('../utils/saveLoad.js', () => ({ saveMockExamResult: vi.fn() }));
vi.mock('./plan.js', () => ({ isHskLevelLocked: () => false }));

// Wrap scoreExam so the test can read exactly what responses reached scoring — the
// engine itself is real (generateExam builds a genuine exam the UI renders).
const { captured } = vi.hoisted(() => ({ captured: { responses: null } }));
vi.mock('./mockExam.js', async (importActual) => {
  const actual = await importActual();
  return {
    ...actual,
    scoreExam: (exam, responses, opts) => {
      captured.responses = responses;
      return actual.scoreExam(exam, responses, opts);
    },
  };
});

import MockExam from './MockExam.jsx';
import { EXAM_BLUEPRINTS } from './mockExam.js';

const L1 = EXAM_BLUEPRINTS[1].sections; // [listening 360s, reading 360s]
const LISTENING_MS = L1[0].seconds * 1000;
const READING_MS = L1[1].seconds * 1000;
const FLASH_MS = 780;

let container;
let root;

beforeEach(() => {
  vi.useFakeTimers();
  captured.responses = null;
});

afterEach(() => {
  act(() => { root?.unmount(); });
  if (container) { container.remove(); container = null; }
  root = null;
  vi.useRealTimers();
});

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root.render(<MockExam onExit={vi.fn()} isDesktop />); });
}

function clickButtonWith(text) {
  const btn = [...container.querySelectorAll('button')].find(b => (b.textContent || '').includes(text));
  if (!btn) throw new Error(`no button matching "${text}"`);
  act(() => { btn.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
}

function clickFirstOption() {
  const opt = container.querySelector('.mn-opt');
  if (!opt) throw new Error('no option tile (.mn-opt) rendered');
  act(() => { opt.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
}

const advance = (ms) => act(() => { vi.advanceTimersByTime(ms); });

// Drive from the intro to the start of the final (reading) section: start an HSK1
// sitting, skip the whole listening section by letting its clock run out (no picks),
// then begin reading. Landing the advance EXACTLY on the deadline fires a single
// auto-submit tick (no double-advance).
function reachReadingSection() {
  mount();
  clickButtonWith('Start HSK 1 mock');
  clickButtonWith('Begin section');   // listening
  advance(LISTENING_MS);              // listening auto-submits → reading interstitial
  clickButtonWith('Begin section');   // reading (the final section)
}

describe('MockExam — synchronous response recording', () => {
  it('scores an answer picked in the final flash before the section auto-submits', () => {
    reachReadingSection();

    // Sit at the reading item until just shy of the deadline, then pick — so the
    // deadline falls INSIDE the flash window (< FLASH_MS after the tap).
    advance(READING_MS - 300);         // no auto-submit yet (short of the deadline)
    clickFirstOption();                // records synchronously; onDone scheduled at +FLASH_MS
    advance(500);                      // crosses the deadline mid-flash → auto-submit + score

    // The pick reached scoring even though onDone never fired.
    expect(captured.responses).not.toBeNull();
    expect(Object.keys(captured.responses)).toHaveLength(1);
    expect(Object.values(captured.responses)[0]).toBe(0);
    // The flash's delayed onDone must not have fired (it was cleared on unmount) —
    // no extra response was recorded.
    advance(FLASH_MS);
    expect(Object.keys(captured.responses)).toHaveLength(1);
  });

  it('records exactly once on a normal pick where the flash completes first', () => {
    reachReadingSection();

    clickFirstOption();                // plenty of time left → onDone fires normally
    advance(FLASH_MS);                 // flash completes, advances to the next item
    advance(READING_MS);               // run the clock out → section auto-submits + scores

    // The earlier pick is present, recorded once, with its chosen index — the
    // advance-only onDone neither dropped nor double-wrote it.
    expect(captured.responses).not.toBeNull();
    expect(Object.keys(captured.responses)).toHaveLength(1);
    expect(Object.values(captured.responses)[0]).toBe(0);
  });
});

describe('MockExam — leave dialog owns the keyboard', () => {
  const key = (k, target = document.body) =>
    act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); });

  it('Enter does not begin a section while the leave dialog is open', () => {
    mount();
    clickButtonWith('Start HSK 1 mock');
    expect(container.textContent).toContain('Begin section');
    key('Escape');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    key('Enter');
    expect(container.textContent).toContain('Begin section'); // still on the interstitial
  });

  it('number keys do not answer a question while the leave dialog is open', () => {
    mount();
    clickButtonWith('Start HSK 1 mock');
    clickButtonWith('Begin section');
    key('Escape');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    key('1');
    advance(FLASH_MS * 2);
    clickButtonWith('Keep going');
    // Nothing was recorded: running the clock out scores zero responses.
    advance(LISTENING_MS);
    clickButtonWith('Begin section');
    advance(READING_MS);
    expect(Object.keys(captured.responses || {})).toHaveLength(0);
  });
});
