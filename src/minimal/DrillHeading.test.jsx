/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import DrillHeading, { StudyDrillHeadProvider, DrillHeadChrome } from './DrillHeading.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

describe('DrillHeading', () => {
  it('renders inline when not inside Study', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(<DrillHeading label="Grammar" color="red" note="Then reveal" />);
    });
    expect(container.querySelector('.mn-drill-head-name').textContent).toBe('Grammar');
    expect(container.querySelector('.mn-drill-head-note').textContent).toBe('Then reveal');
  });

  it('registers into the Study slot instead of painting inside the card', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    function Harness() {
      const [head, setHead] = useState(null);
      return (
        <StudyDrillHeadProvider setHead={setHead}>
          <div data-slot>
            <DrillHeadChrome label={head?.label} color={head?.color} note={head?.note} />
          </div>
          <div data-card>
            <DrillHeading label="Grammar" note="Answer then reveal" />
          </div>
        </StudyDrillHeadProvider>
      );
    }
    act(() => { root.render(<Harness />); });
    expect(container.querySelector('[data-card] .mn-drill-head')).toBeNull();
    expect(container.querySelector('[data-slot] .mn-drill-head-name').textContent).toBe('Grammar');
    expect(container.querySelector('[data-slot] .mn-drill-head-note').textContent).toBe('Answer then reveal');
  });
});
