/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import KnowledgeLenses, { KNOWLEDGE_LENSES, visibleKnowledgeLenses } from './KnowledgeLenses.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(node); });
  return container;
}

describe('KnowledgeLenses', () => {
  it('renders Meanings, Characters, Grammar (Sounds hidden by flag)', () => {
    const c = mount(<KnowledgeLenses active="library" onSelect={vi.fn()} />);
    const group = c.querySelector('[data-testid="knowledge-lenses"]');
    expect(group).toBeTruthy();
    // The full set is kept so flipping SHOW_SOUNDS_SECTION restores it.
    expect(KNOWLEDGE_LENSES.map((l) => l.label)).toEqual([
      'Meanings', 'Characters', 'Sounds', 'Grammar',
    ]);
    const tabs = [...group.querySelectorAll('[role="tab"]')].map((b) => b.textContent);
    expect(tabs).toEqual(['Meanings', 'Characters', 'Grammar']);
    expect(c.querySelector('[data-testid="knowledge-lens-sounds"]')).toBeNull();
    expect(c.querySelector('[data-testid="knowledge-lens-library"]')
      .getAttribute('aria-selected')).toBe('true');
  });

  it('shows the Sounds lens only while it is active (palette "Sound map")', () => {
    const c = mount(<KnowledgeLenses active="sounds" onSelect={vi.fn()} />);
    const lens = c.querySelector('[data-testid="knowledge-lens-sounds"]');
    expect(lens).toBeTruthy();
    expect(lens.getAttribute('aria-selected')).toBe('true');
  });

  it('visibleKnowledgeLenses restores Sounds when the flag is on', () => {
    expect(visibleKnowledgeLenses('library', true).map((l) => l.key))
      .toEqual(['library', 'characters', 'sounds', 'grammar']);
    expect(visibleKnowledgeLenses('library', false).map((l) => l.key))
      .toEqual(['library', 'characters', 'grammar']);
  });

  it('calls onSelect with the chosen lens and ignores the active one', () => {
    const onSelect = vi.fn();
    const c = mount(<KnowledgeLenses active="library" onSelect={onSelect} />);
    act(() => { c.querySelector('[data-testid="knowledge-lens-library"]').click(); });
    expect(onSelect).not.toHaveBeenCalled();
    act(() => { c.querySelector('[data-testid="knowledge-lens-characters"]').click(); });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('characters');
  });

  it('keeps Meanings / Characters / Sounds / Grammar at a 44px tap target', () => {
    const css = readFileSync(join(process.cwd(), 'src/minimal/tokens.css'), 'utf8');
    const block = css.slice(
      css.indexOf('.mn-knowledge-lens {'),
      css.indexOf('.mn-knowledge-lens.is-active'),
    );
    expect(block).toMatch(/min-height:\s*44px/);
    expect(block).toMatch(/height:\s*44px/);
    expect(block).not.toMatch(/height:\s*32px/);
    const desktop = css.slice(
      css.indexOf('.mn-app.is-desktop .mn-knowledge-lens {'),
      css.indexOf('/* Mobile inventory:'),
    );
    expect(desktop).toMatch(/min-height:\s*44px/);
    expect(desktop).not.toMatch(/height:\s*34px/);
  });
});
