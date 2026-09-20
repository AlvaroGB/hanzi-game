/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import DrillHeading from './DrillHeading.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  document.getElementById('mn-drill-head-slot')?.remove();
});

describe('DrillHeading', () => {
  it('renders inline when no Study slot exists', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(<DrillHeading label="Grammar" color="red" note="Then reveal" />);
    });
    expect(container.querySelector('.mn-drill-head-name').textContent).toBe('Grammar');
    expect(container.querySelector('.mn-drill-head-note').textContent).toBe('Then reveal');
  });

  it('portals into the Study slot so the header stays put', () => {
    const slot = document.createElement('div');
    slot.id = 'mn-drill-head-slot';
    document.body.appendChild(slot);
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(<DrillHeading label="Grammar" note="Answer then reveal" />);
    });
    expect(container.querySelector('.mn-drill-head')).toBeNull();
    expect(slot.querySelector('.mn-drill-head-name').textContent).toBe('Grammar');
    expect(slot.querySelector('.mn-drill-head-note').textContent).toBe('Answer then reveal');
  });
});
