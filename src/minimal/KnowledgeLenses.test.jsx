/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import KnowledgeLenses, { KNOWLEDGE_LENSES } from './KnowledgeLenses.jsx';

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
  it('renders Meanings, Characters, Sounds, and Grammar', () => {
    const c = mount(<KnowledgeLenses active="library" onSelect={vi.fn()} />);
    const group = c.querySelector('[data-testid="knowledge-lenses"]');
    expect(group).toBeTruthy();
    expect(KNOWLEDGE_LENSES.map((l) => l.label)).toEqual([
      'Meanings', 'Characters', 'Sounds', 'Grammar',
    ]);
    for (const label of ['Meanings', 'Characters', 'Sounds', 'Grammar']) {
      expect(group.textContent).toContain(label);
    }
    expect(c.querySelector('[data-testid="knowledge-lens-library"]')
      .getAttribute('aria-selected')).toBe('true');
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
