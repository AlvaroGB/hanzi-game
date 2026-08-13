/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import AppTour, { APP_TOUR_STEPS } from './AppTour.jsx';

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  container.className = 'mn-root';
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function click(button) {
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}

describe('AppTour', () => {
  it('stays on Today — no catalog of empty maps or locked rooms', () => {
    expect(APP_TOUR_STEPS).toHaveLength(3);
    expect(APP_TOUR_STEPS.every((step) => step.tab === 'home')).toBe(true);
    const targets = APP_TOUR_STEPS.map((step) => step.target).filter(Boolean);
    expect(targets).toContain('[data-tour="today-hero"]');
    expect(targets).toContain('[data-tour="today-path"]');
    expect(targets).toContain('[data-tour="today-cta"]');
    expect(targets).not.toContain('[data-tour="sounds-map"]');
    expect(targets).not.toContain('[data-tour="teahouse-panel"]');
    expect(targets).not.toContain('[data-tour="skills-radar"]');
  });

  it('walks three home steps and closes', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const onNavigate = vi.fn();

    act(() => {
      root.render(<AppTour open onClose={onClose} onNavigate={onNavigate} />);
    });

    expect(container.textContent).toContain('This is today');
    expect(onNavigate).toHaveBeenCalledWith('home');

    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    act(() => { vi.advanceTimersByTime(600); });
    expect(container.textContent).toContain('This is the plan');

    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    act(() => { vi.advanceTimersByTime(600); });
    expect(container.textContent).toMatch(/You.?re ready\. Go/);

    click([...container.querySelectorAll('button')].find((b) => b.textContent === "Let's go"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigate.mock.calls.every((c) => c[0] === 'home')).toBe(true);
    vi.useRealTimers();
  });
});
