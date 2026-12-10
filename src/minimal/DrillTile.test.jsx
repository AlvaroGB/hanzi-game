/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import DrillTile from './DrillTile.jsx';
import { DRILL_LEVEL_AT, levelFor } from './belts.js';

const drill = { id: 'recall', label: 'Recall', glyph: '意' };

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<DrillTile drill={drill} color="var(--mn-skill-recall)" onClick={() => {}} {...props} />);
  });
}

describe('DrillTile level', () => {
  it('shows the level and no colour bar on an open drill', () => {
    const wins = DRILL_LEVEL_AT[10];
    render({ wins });
    expect(container.querySelector('.mn-drill-belt')).toBeNull();
    expect(container.querySelector('.mn-drill-level-num').textContent).toBe(String(levelFor(wins).level));
    expect(container.querySelector('.mn-drill-level-k').textContent).toBe('Lv');
    expect(container.querySelector('.mn-drill-tile').getAttribute('title')).toContain('Level 10');
  });

  it('starts an untouched drill at level 1', () => {
    render({ wins: 0 });
    expect(container.querySelector('.mn-drill-level').className).toContain('is-start');
    expect(container.querySelector('.mn-drill-level-num').textContent).toBe('1');
  });

  it('marks level 99 as the cap', () => {
    render({ wins: DRILL_LEVEL_AT[99] });
    expect(container.querySelector('.mn-drill-level').className).toContain('is-max');
    expect(container.querySelector('.mn-drill-level-num').textContent).toBe('99');
    expect(container.querySelector('.mn-drill-tile').getAttribute('title')).not.toContain('to level');
  });

  it('shows New in place of the level chip on a fresh drill, beside the pin', () => {
    render({ wins: 0, isNew: true, onTogglePin: () => {} });
    const chip = container.querySelector('.mn-drill-tile-new');
    expect(chip).toBeTruthy();
    expect(chip.className).toContain('mn-drill-level');
    expect(chip.textContent).toBe('New');
    expect(container.querySelector('.mn-drill-level-num')).toBeNull();
    expect(container.querySelectorAll('.mn-drill-level').length).toBe(1);
    expect(container.querySelector('.mn-sr-only').textContent).toMatch(/^New · /);
    expect(container.querySelector('.mn-drill-pin')).toBeTruthy();
  });

  it('never shows New on a locked drill', () => {
    render({ locked: true, isNew: true });
    expect(container.querySelector('.mn-drill-tile-new')).toBeNull();
  });

  it('shows a lock and no bar or level on a locked drill', () => {
    render({ locked: true, lockHint: 'Unlocks at 20 words studied' });
    expect(container.querySelector('.mn-drill-level')).toBeNull();
    expect(container.querySelector('.mn-drill-unlock')).toBeNull();
    expect(container.querySelector('.mn-drill-tile-lock-badge')).toBeTruthy();
    expect(container.querySelector('.mn-drill-tile').getAttribute('title')).toContain('Unlocks at 20 words studied');
  });
});
