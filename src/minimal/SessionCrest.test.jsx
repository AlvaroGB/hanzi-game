/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import SessionCrest, { runMilestone, sessionUsesTicks } from './SessionCrest.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function renderCrest(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<SessionCrest onExit={() => {}} {...props} />);
  });
  return root;
}

describe('sessionUsesTicks', () => {
  it('uses ticks for typical sittings', () => {
    expect(sessionUsesTicks(12, false)).toBe(true);
    expect(sessionUsesTicks(5, false)).toBe(true);
    expect(sessionUsesTicks(16, false)).toBe(true);
  });
  it('falls back to a capsule for endless, tiny, or long sittings', () => {
    expect(sessionUsesTicks(12, true)).toBe(false);
    expect(sessionUsesTicks(1, false)).toBe(false);
    expect(sessionUsesTicks(20, false)).toBe(false);
  });
});

describe('runMilestone', () => {
  it('speaks only at 3, 5, 8, then every fourth', () => {
    expect(runMilestone(1)).toBe(false);
    expect(runMilestone(2)).toBe(false);
    expect(runMilestone(3)).toBe(true);
    expect(runMilestone(4)).toBe(false);
    expect(runMilestone(5)).toBe(true);
    expect(runMilestone(8)).toBe(true);
    expect(runMilestone(12)).toBe(true);
    expect(runMilestone(13)).toBe(false);
  });
});

describe('SessionCrest', () => {
  it('renders a close control with the given exit label', () => {
    renderCrest({ exitLabel: 'Exit session', current: 3, total: 12 });
    const btn = container.querySelector('.mn-session-back');
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('aria-label')).toBe('Exit session');
  });

  it('paints one continuous track filled to the live card', () => {
    renderCrest({ current: 3, total: 12 });
    expect(container.querySelectorAll('.mn-session-crest-tick')).toHaveLength(0);
    const bar = container.querySelector('.mn-session-crest-ink[role="progressbar"]');
    expect(bar).toBeTruthy();
    expect(bar.getAttribute('aria-valuemax')).toBe('12');
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(container.querySelector('.mn-session-crest-ink-fill').style.width).toBe('25%');
  });

  it('keeps close, track and actions on one row', () => {
    renderCrest({ current: 3, total: 12, end: <button type="button" data-end>fb</button> });
    const row = container.querySelector('.mn-session-crest-row');
    expect(row.querySelector('.mn-session-back')).toBeTruthy();
    expect(row.querySelector('.mn-session-crest-track')).toBeTruthy();
    expect(row.querySelector('[data-end]')).toBeTruthy();
  });

  it('swaps the count for a run line without dropping the progress name', () => {
    renderCrest({ current: 4, total: 12, runNote: '3 in a row' });
    const count = container.querySelector('.mn-session-crest-count');
    expect(count.textContent).toBe('3 in a row');
    expect(count.classList.contains('is-run')).toBe(true);
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(container.querySelector('[role="progressbar"]').getAttribute('aria-label')).toBe('4 of 12');
  });

  it('shows a quiet "n of total" count, not a mono fraction', () => {
    renderCrest({ current: 3, total: 12 });
    const count = container.querySelector('.mn-session-crest-count');
    expect(count.textContent).toBe('3 of 12');
    expect(count.classList.contains('mn-mono')).toBe(false);
    expect(count.classList.contains('mn-pill')).toBe(false);
  });

  it('uses a capsule + infinity mark in endless mode', () => {
    renderCrest({ current: 4, total: 12, endless: true, progress: 0.33 });
    expect(container.querySelectorAll('.mn-session-crest-tick')).toHaveLength(0);
    expect(container.querySelector('.mn-session-crest-ink')).toBeTruthy();
    expect(container.querySelector('.mn-session-crest-count').textContent).toMatch(/∞/);
  });

  it('hides the track when there is nothing to count', () => {
    renderCrest({ current: 0, total: 0 });
    expect(container.querySelector('.mn-session-crest-track')).toBeNull();
  });

  it('places end-slot actions on the top row, not in the track', () => {
    renderCrest({
      current: 1,
      total: 8,
      end: <button type="button" data-end>map</button>,
    });
    const end = container.querySelector('[data-end]');
    expect(end).toBeTruthy();
    expect(end.closest('.mn-session-crest-row')).toBeTruthy();
    expect(end.closest('.mn-session-crest-track')).toBeNull();
    expect(end.closest('.mn-session-crest-slot.is-end')).toBeTruthy();
  });
});
