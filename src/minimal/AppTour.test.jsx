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
});

function click(button) {
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}

describe('AppTour', () => {
  it('uses tight screen-section anchors instead of whole-screen wrappers', () => {
    const targets = APP_TOUR_STEPS.map((step) => step.target).filter(Boolean);
    expect(targets).toContain('[data-tour="sounds-map"]');
    expect(targets).toContain('[data-tour="characters-map"]');
    expect(targets).toContain('[data-tour="meanings-shelf"]');
    expect(targets).not.toContain('[data-tour="screen-sounds"]');
    expect(targets).not.toContain('[data-tour="sounds-overview"]');
  });

  it('walks through steps, requests tab navigation, and closes at the end', () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();

    act(() => {
      root.render(<AppTour open onClose={onClose} onNavigate={onNavigate} />);
    });

    expect(container.textContent).toContain('A quick map of the app');
    expect(onNavigate).toHaveBeenCalledWith('home');

    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Start tour'));

    expect(container.textContent).toContain('Today is your cockpit');

    for (let i = 1; i < APP_TOUR_STEPS.length - 1; i++) {
      const next = [...container.querySelectorAll('button')]
        .find((b) => b.textContent === 'Next' || b.textContent === 'Finish');
      click(next);
    }

    expect(container.textContent).toContain('You can replay this anytime');
    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Finish'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith('sounds');
    expect(onNavigate).toHaveBeenCalledWith('characters');
    expect(onNavigate).toHaveBeenCalledWith('library');
    expect(onNavigate).toHaveBeenCalledWith('grammar');
    expect(onNavigate).toHaveBeenCalledWith('tales');
  });
});
