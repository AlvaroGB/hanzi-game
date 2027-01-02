/* @vitest-environment jsdom */
// Guards for the drill intro screen (Álvaro, 2 Jan 2027):
//  1. The backdrop is ALIVE (CSS-animated, transform/opacity only), never a static image,
//     and it stands still under prefers-reduced-motion.
//  2. It is a decorative sibling layer: never an ancestor of the copy, the Endless button
//     or any position:fixed element (a transformed ancestor re-contains fixed children — PR #114).
//  3. The Endless Mode button is a visible SECONDARY action (outlined pill, ink text), with
//     enough contrast in light and dark — not the tinted primary look.
import './__testReactGlobal.js';
import React, { act } from 'react';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./drillCards.jsx', () => ({ hapticTap: vi.fn() }));
vi.mock('./uiSfx.js', () => ({ playUiSfx: vi.fn(), playGradeSfx: vi.fn() }));

import DrillIntroCurtain from './DrillIntroCurtain.jsx';

const css = fs.readFileSync('src/minimal/tokens.css', 'utf8');

function rule(selector) {
  const i = css.indexOf(`${selector} {`);
  expect(i, `rule ${selector}`).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf('}', i));
}
function keyframes(name) {
  const i = css.indexOf(`@keyframes ${name}`);
  expect(i, `@keyframes ${name}`).toBeGreaterThan(-1);
  let depth = 0;
  for (let j = css.indexOf('{', i); j < css.length; j += 1) {
    if (css[j] === '{') depth += 1;
    if (css[j] === '}' && --depth === 0) return css.slice(i, j + 1);
  }
  return '';
}
const reducedBlock = () => {
  const i = css.indexOf('.mn-curtain-orb,\n  .mn-curtain-ring');
  expect(i, 'curtain selectors in reduced-motion block').toBeGreaterThan(-1);
  const start = css.lastIndexOf('@media (prefers-reduced-motion: reduce)', i);
  return css.slice(start, css.indexOf('\n}\n', i));
};

const LAYERS = ['.mn-curtain-orb', '.mn-curtain-ring', '.mn-curtain-mote'];
const KEYFRAMES = ['mn-curtain-drift', 'mn-curtain-ring', 'mn-curtain-rise'];

describe('intro background is animated and calm', () => {
  it('every background layer loops an animation', () => {
    for (const sel of LAYERS) expect(rule(sel)).toMatch(/animation:[^;]*infinite/);
  });
  it('keyframes move only transform / opacity (compositor-only)', () => {
    for (const k of KEYFRAMES) {
      const props = [...keyframes(k).matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      const bad = props.filter((p) => !['transform', 'opacity'].includes(p));
      expect(bad, `${k} animates ${bad}`).toEqual([]);
    }
  });
  it('no blur / filter / backdrop-filter / image / video in the layer', () => {
    const layer = css.slice(css.indexOf('.mn-curtain-bg {'), css.indexOf('@keyframes mn-curtain-rise'));
    expect(layer).not.toMatch(/filter\s*:|url\(|blur\(/);
  });
  it('prefers-reduced-motion stops every background animation', () => {
    const block = reducedBlock();
    for (const sel of LAYERS) expect(block).toContain(sel);
    expect(block).toMatch(/animation:\s*none\s*!important/);
  });
});

describe('intro background is a decorative layer, not a container', () => {
  it('its CSS never uses position:fixed', () => {
    const layer = css.slice(css.indexOf('.mn-curtain-bg {'), css.indexOf('@keyframes mn-curtain-rise'));
    expect(layer).not.toMatch(/position:\s*fixed/);
  });

  let container; let root;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); });

  const mount = (props = {}) => act(() => {
    root.render(<DrillIntroCurtain title="Recall word" tint="var(--mn-skill-recall)" allowEndless onDone={() => {}} {...props} />);
  });

  it('is aria-hidden, a sibling of the copy, and contains no interactive/text content', () => {
    mount();
    const bg = container.querySelector('[data-curtain-bg]');
    expect(bg).not.toBeNull();
    expect(bg.getAttribute('aria-hidden')).toBe('true');
    const copy = container.querySelector('.mn-discover-curtain-copy');
    expect(bg.contains(copy)).toBe(false);
    expect(copy.contains(bg)).toBe(false);
    expect(bg.parentElement).toBe(copy.parentElement);
    expect(bg.querySelector('button, a, input, [style*="fixed"]')).toBeNull();
    expect(bg.textContent).toBe('');
    const endless = container.querySelector('button.mn-discover-endless');
    expect(bg.contains(endless)).toBe(false);
  });
});

// ── Endless Mode button: secondary style + contrast ────────────────────
function themeVars(block) {
  const get = (n) => block.match(new RegExp(`--mn-${n}:\\s*(#[0-9a-fA-F]{6})`))[1];
  return { text: get('text'), surface: get('surface'), bg: get('bg') };
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const mix = (fg, bg, p) => fg.map((v, i) => v * p + bg[i] * (1 - p));

describe('Endless Mode button is a visible secondary action', () => {
  const r = rule('.mn-discover-endless');
  it('is an outlined ink pill: bordered, translucent surface, ink text, ≥40px tall', () => {
    expect(r).toMatch(/border:\s*1px solid/);
    expect(r).toMatch(/color:\s*var\(--mn-text\)/);
    expect(r).toMatch(/background:\s*color-mix\([^;]*var\(--mn-surface\)/);
    expect(r).toMatch(/min-height:\s*(4\d|[5-9]\d)px/);
    expect(r).not.toMatch(/opacity:/);
    expect(r).not.toMatch(/font-size:\s*1[0-2]px/);
  });
  it('is not the tinted/filled primary look when off (tint only marks the "on" state)', () => {
    expect(r).not.toMatch(/--mn-curtain-tint|--mn-tint/);
    expect(rule('.mn-discover-endless.is-on')).toMatch(/--mn-curtain-tint/);
  });
  it.each([
    ['light', /\.mn-root \{/],
    ['dark', /\.mn-root\[data-theme="dark"\] \{/],
  ])('has adequate contrast in %s theme (text ≥4.5:1, border ≥3:1)', (_name, sel) => {
    const start = css.search(sel);
    const { text, surface, bg } = themeVars(css.slice(start, css.indexOf('\n}', start)));
    const T = hex(text); const S = hex(surface); const B = hex(bg);
    const pane = mix(S, B, 0.72); // button fill over the curtain background
    expect(ratio(T, pane)).toBeGreaterThanOrEqual(4.5);
    const pct = Number(r.match(/color-mix\(in oklab, var\(--mn-text\) (\d+)%/)[1]) / 100;
    expect(ratio(mix(T, B, pct), B)).toBeGreaterThanOrEqual(3);
  });
});

describe('Smart Mix "Final trial" curtain shares the same living background', () => {
  it('SentenceDiscovery renders <CurtainBackground /> and a tint for it', () => {
    const src = fs.readFileSync('src/minimal/SentenceDiscovery.jsx', 'utf8');
    expect(src).toMatch(/import \{ CurtainBackground \} from '\.\/DrillIntroCurtain\.jsx'/);
    expect(src).toContain('<CurtainBackground />');
    expect(src).toMatch(/'--mn-curtain-tint'/);
  });
  it('the curtain and its shell are full height (no 80vh cutoff seam)', () => {
    expect(rule('.mn-discover-shell')).toMatch(/min-height:\s*100dvh/);
    expect(rule('.mn-discover-curtain')).toMatch(/min-height:\s*100dvh/);
    expect(css).not.toMatch(/min-height:\s*80vh/);
  });
});
