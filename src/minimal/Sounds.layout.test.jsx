/* @vitest-environment jsdom */
// Layout contract: title, map, and syllables share one centered column so the
// Sounds page doesn't float chrome / rail / content in disconnected bands.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import Sounds from './Sounds.jsx';
import { recordSuggestion } from './phoneticsLedger.js';

let container;
beforeEach(() => { try { localStorage.clear(); } catch { /* no storage */ } });
afterEach(() => { if (container) { container.remove(); container = null; } });

function render(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<Sounds isDesktop onToneGym={vi.fn()} {...props} />);
  });
  return container;
}

describe('Sounds layout', () => {
  it('keeps title, Sound Map, and syllables toggle inside the centered map column', () => {
    const c = render();
    const col = c.querySelector('.mn-sounds-map-col');
    expect(col).toBeTruthy();
    expect(col.querySelector('.mn-sounds-head')).toBeTruthy();
    expect(col.querySelector('.mn-sound-map')).toBeTruthy();
    expect(col.querySelector('.mn-sounds-syllables')).toBeTruthy();
    expect(col.textContent).toMatch(/Sounds/);
    expect(col.textContent).toMatch(/All possible syllables/);
  });

  it('does not use a separate full-bleed inventory chrome for the title', () => {
    const c = render();
    expect(c.querySelector('.mn-inv-chrome')).toBeNull();
    expect(c.querySelector('.mn-sounds-map-stage')).toBeTruthy();
    expect(c.querySelector('.mn-inv-rail')).toBeTruthy();
  });

  it('offers Tone gym once, as the tab-level action (not in the rail)', () => {
    const c = render();
    expect(c.querySelectorAll('[data-testid="knowledge-tab-action"]')).toHaveLength(1);
    expect([...c.querySelectorAll('button')].find((b) => b.textContent === 'Start Tone gym')).toBeFalsy();
  });

  it('keeps the mobile Ear button at a 44px tap target', () => {
    const c = render({ isDesktop: false });
    const ear = c.querySelector('[data-testid="sounds-ear-btn"]');
    expect(ear.style.height).toBe('44px');
    expect(c.querySelector('[data-testid="sounds-gym-btn"]')).toBeNull();
  });

  it('keeps Reinforce rows at a 44px tap target', () => {
    recordSuggestion('tone:3', 'w1');
    const c = render({ isDesktop: false });
    const ear = c.querySelector('[data-testid="sounds-ear-btn"]');
    expect(ear).toBeTruthy();
    act(() => { ear.click(); });
    const row = document.querySelector('[data-testid="sounds-reinforce-row"]');
    expect(row).toBeTruthy();
    expect(row.style.minHeight).toBe('44px');
    expect(row.style.height).toBe('44px');
  });
});
