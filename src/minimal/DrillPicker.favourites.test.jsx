/* @vitest-environment jsdom */
// The drill catalogue's Favourites tab: pinned drills, in pin order, ahead of
// the six skill tabs. A learner with pins lands on it; without pins it shows
// an empty hint instead of a blank grid.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';

import DrillPicker from './DrillPicker.jsx';
import { getDrill } from './drills.js';

let host;
let root;

function render(props) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root.render(
      <DrillPicker
        inline
        snapshot={{ srsMap: {}, hsk: [1], itemsStudied: 200 }}
        onPick={() => {}}
        onTogglePin={() => {}}
        {...props}
      />,
    );
  });
  return host;
}

const tileNames = (c) => [...c.querySelectorAll('.mn-inline-catalogue .mn-drill-tile')]
  .map((el) => el.textContent);

beforeEach(() => { localStorage.clear(); });
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('DrillPicker Favourites tab', () => {
  it('opens on Favourites and lists pinned drills in pin order', () => {
    const pins = ['tone-match', 'recall'];
    const c = render({ pinnedIds: pins });
    const fav = c.querySelector('.mn-skill-chip-fav');
    expect(fav.getAttribute('aria-pressed')).toBe('true');
    expect(fav.textContent).toContain('2');
    const names = tileNames(c);
    expect(names).toHaveLength(2);
    expect(names[0]).toContain(getDrill('tone-match').label);
    expect(names[1]).toContain(getDrill('recall').label);
    // No skill chip claims the selection while Favourites is open.
    const pressedSkills = [...c.querySelectorAll('.mn-skill-chips button[aria-pressed="true"]')];
    expect(pressedSkills).toEqual([fav]);
  });

  it('opens on a skill without pins, and shows a hint on an empty Favourites tab', () => {
    const c = render({ pinnedIds: [] });
    const fav = c.querySelector('.mn-skill-chip-fav');
    expect(fav.getAttribute('aria-pressed')).toBe('false');
    expect(tileNames(c).length).toBeGreaterThan(0);
    act(() => fav.click());
    expect(fav.getAttribute('aria-pressed')).toBe('true');
    expect(tileNames(c)).toHaveLength(0);
    expect(c.querySelector('.mn-catalogue-empty')?.textContent).toMatch(/pin/i);
  });

  it('switches from Favourites to a skill tab', () => {
    const c = render({ pinnedIds: ['recall'] });
    const recallChip = [...c.querySelectorAll('.mn-skill-chips button')]
      .find((b) => b.textContent === 'Recall');
    act(() => recallChip.click());
    expect(c.querySelector('.mn-skill-chip-fav').getAttribute('aria-pressed')).toBe('false');
    expect(recallChip.getAttribute('aria-pressed')).toBe('true');
    expect(tileNames(c).length).toBeGreaterThan(1);
  });

  it('offers Smart Mix by default and drops it when Today says the path has it', () => {
    const titles = (c) => [...c.querySelectorAll('.mn-catalogue-start .mn-catalogue-tile-title')].map((e) => e.textContent);
    expect(titles(render({}))).toContain('Smart Mix');
    act(() => root.unmount()); host.remove();
    expect(titles(render({ showMixLauncher: false }))).not.toContain('Smart Mix');
  });
});
