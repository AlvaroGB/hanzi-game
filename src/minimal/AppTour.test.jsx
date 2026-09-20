/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import AppTour, { APP_TOUR_STEPS, rectFromEl } from './AppTour.jsx';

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
  document.querySelectorAll('[data-tour]').forEach((el) => el.remove());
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
    expect(container.textContent).toMatch(/Take today.?s path/);
    expect(container.textContent).not.toMatch(/compass/i);
    expect(container.textContent).not.toMatch(/meet your first word/i);

    click([...container.querySelectorAll('button')].find((b) => b.textContent === "Let's go"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigate.mock.calls.every((c) => c[0] === 'home')).toBe(true);
    vi.useRealTimers();
  });

  function phoneViewport() {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  }

  function box(top, height, width = 358, left = 16) {
    return {
      top, left, width, height,
      right: left + width, bottom: top + height,
      x: left, y: top, toJSON() {},
    };
  }

  it('keeps a real hole for today-path below the fold on a phone', () => {
    phoneViewport();
    const el = document.createElement('div');
    el.getBoundingClientRect = () => box(960, 220);
    const rect = rectFromEl(el);
    expect(rect).toBeTruthy();
    expect(rect.height).toBeGreaterThan(8);
  });

  it('advances past an off-screen today-path and scrolls it into view', () => {
    phoneViewport();
    vi.useFakeTimers();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    const hero = document.createElement('div');
    hero.setAttribute('data-tour', 'today-hero');
    hero.getBoundingClientRect = () => box(64, 280);
    const cta = document.createElement('button');
    cta.setAttribute('data-tour', 'today-cta');
    cta.getBoundingClientRect = () => box(280, 48, 310, 40);
    hero.appendChild(cta);
    const path = document.createElement('div');
    path.setAttribute('data-tour', 'today-path');
    path.getBoundingClientRect = () => box(920, 240);
    hero.scrollIntoView = scrollIntoView;
    cta.scrollIntoView = scrollIntoView;
    path.scrollIntoView = scrollIntoView;
    document.body.append(hero, path);

    act(() => {
      root.render(<AppTour open onClose={() => {}} onNavigate={() => {}} />);
    });
    expect(container.textContent).toContain('This is today');

    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    act(() => { vi.advanceTimersByTime(600); });
    expect(container.textContent).toContain('This is the plan');
    expect(scrollIntoView).toHaveBeenCalled();
    const pathRect = rectFromEl(path);
    expect(pathRect.height).toBeGreaterThan(8);
    const spots = [...container.querySelectorAll('.mn-tour-spotlight')];
    expect(spots.some((el) => parseFloat(el.style.height) > 8)).toBe(true);

    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    act(() => { vi.advanceTimersByTime(600); });
    expect(container.textContent).toMatch(/You.?re ready\. Go/);
    hero.remove();
    path.remove();
    vi.useRealTimers();
  });

  it('spotlight hole is look-only — Next is the only advance', () => {
    const onHero = vi.fn();
    const hero = document.createElement('button');
    hero.setAttribute('data-tour', 'today-hero');
    hero.textContent = "Take today's path";
    hero.addEventListener('click', onHero);
    container.appendChild(hero);

    act(() => {
      root.render(<AppTour open onClose={() => {}} onNavigate={() => {}} />);
    });
    const layer = container.querySelector('[data-tour-catch]');
    expect(layer).toBeTruthy();
    expect(layer.style.pointerEvents).toBe('auto');
    act(() => {
      layer.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onHero).not.toHaveBeenCalled();
    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    hero.remove();
  });

  it('Skip closes the tour', () => {
    const onClose = vi.fn();
    act(() => {
      root.render(<AppTour open onClose={onClose} onNavigate={() => {}} />);
    });
    click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Skip'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Next / Skip / Back at a 44px tap target', () => {
    const css = readFileSync(join(process.cwd(), 'src/minimal/tokens.css'), 'utf8');
    const actions = css.slice(css.indexOf('.mn-tour-actions {'), css.indexOf('.mn-notebook-grade-grid'));
    expect(actions).toMatch(/\.mn-tour-actions \.mn-pill \{[^}]*min-height:\s*44px/);
    expect(actions).toMatch(/\.mn-tour-cta\.mn-cta \{[^}]*min-height:\s*44px/);
    expect(actions).not.toMatch(/height:\s*34px/);
  });

  it('parks the phone tour card above the 56px tab pill', () => {
    const css = readFileSync(join(process.cwd(), 'src/minimal/tokens.css'), 'utf8');
    const block = css.slice(css.indexOf('.mn-tour-card {'), css.indexOf('.mn-tour-card.is-enter'));
    expect(block).toMatch(/bottom:\s*calc\(56px \+ 10px \+ 12px \+ env\(safe-area-inset-bottom/);
    expect(block).not.toMatch(/bottom:\s*calc\(12px \+ env\(safe-area-inset-bottom/);
  });
});
