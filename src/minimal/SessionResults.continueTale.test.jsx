/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./TierEmblem.jsx', () => ({
  default: ({ id }) => <div data-testid="emblem">{id}</div>,
}));
vi.mock('../utils/streak.js', () => ({
  getDailyWordProgress: () => ({ count: 40 }),
}));
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, getDailyGoal: () => 20 };
});

import SessionResults from './SessionResults.jsx';
import { resolveStudyPathContinue, talePathCopy } from './todayPath.js';

let container;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function render(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(
      <SessionResults
        stats={{ recall: 10, reading: 1, listening: 0, phonetics: 1, writing: 0, production: 2, correct: 11 }}
        onExit={() => {}}
        onAgain={() => {}}
        itemsStudied={50}
        {...props}
      />,
    );
  });
  return container;
}

function planKey() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `hanzi_today_path_plan_v14_${d.getFullYear()}-${month}-${day}`;
}

// Today's frozen plan: Smart Mix (just finished) then the unlocked tale 我叫大山.
function freezeTaleNext() {
  const tale = {
    key: 'tales-today',
    glyph: '书',
    ...talePathCopy({ title: '我叫大山', titleEn: 'My Name Is Dashan', topic: 'daily' }),
    launch: { kind: 'tale', opts: { taleId: 'micro-name' } },
  };
  localStorage.setItem(planKey(), JSON.stringify([
    { key: 'smart-mix', title: 'Smart Mix', launch: { kind: 'daily' } },
    tale,
  ]));
  return resolveStudyPathContinue({
    pathEarned: true,
    dailyRun: null,
    snapshot: { srsMap: {}, itemsStudied: 40, studiedEverCount: 40, hsk: [1] },
    pathDone: new Set(),
  });
}

describe('Results Continue CTA for a tale step', () => {
  it('names the tale in Chinese and English instead of literal {zh}/{en}', () => {
    const meta = freezeTaleNext();
    expect(meta.action.step.key).toBe('tales-today');
    expect(meta.titleParams).toMatchObject({ zh: '我叫大山', en: 'My Name Is Dashan' });

    const c = render({ pathContinue: meta, onContinuePath: () => {} });
    const label = c.querySelector('.mn-cta').textContent;
    expect(label).toBe('Continue · Read the 我叫大山 (My Name Is Dashan) tale');
    expect(label).not.toMatch(/\{(zh|en)\}/);
  });

  it('fills the tale titles in Spanish too', () => {
    localStorage.setItem('hanzi_ui_language', 'spanish');
    const meta = freezeTaleNext();
    const c = render({ pathContinue: meta, onContinuePath: () => {} });
    const label = c.querySelector('.mn-cta').textContent;
    expect(label).toBe('Continuar · Lee el relato 我叫大山 (My Name Is Dashan)');
    expect(label).not.toMatch(/\{(zh|en)\}/);
  });

  it('still renders a meta that only carries the params on the frozen step', () => {
    const meta = freezeTaleNext();
    const legacy = { ...meta };
    delete legacy.titleParams;
    const c = render({ pathContinue: legacy, onContinuePath: () => {} });
    expect(c.querySelector('.mn-cta').textContent).toBe('Continue · Read the 我叫大山 (My Name Is Dashan) tale');
  });

  it('keeps plain step labels and the preview CTA unchanged', () => {
    const plain = {
      eyebrow: "Today's path",
      title: 'Tone gym',
      cta: 'Continue · Tone gym',
      action: { type: 'daily-next', phase: { kind: 'tones', label: 'Tone gym' } },
    };
    expect(render({ pathContinue: plain, onContinuePath: () => {} }).querySelector('.mn-cta').textContent)
      .toBe('Continue · Tone gym');
    container.remove();
    const preview = { eyebrow: "Today's path", cta: 'Continue · Next characters' };
    expect(render({ pathContinue: preview, onContinuePath: () => {} }).querySelector('.mn-cta').textContent)
      .toBe('Continue · Next characters');
  });

  it('never leaves a placeholder or empty () when the English title is missing', () => {
    const copy = talePathCopy({ title: '我叫大山', topic: 'daily' });
    const meta = {
      eyebrow: "Today's path",
      title: copy.title,
      titleParams: copy.titleParams,
      cta: `Continue · ${copy.title}`,
      action: { type: 'path-step', step: { key: 'tales-today', title: copy.title } },
    };
    const label = render({ pathContinue: meta, onContinuePath: () => {} }).querySelector('.mn-cta').textContent;
    expect(label).toBe('Continue · Read the 我叫大山 tale');
    expect(label).not.toMatch(/\(\)|\{/);
  });
});

describe('talePathCopy English title', () => {
  it('drops the parenthetical when the English title is missing or repeats the Chinese', () => {
    expect(talePathCopy({ title: '我叫大山' }).title).toBe('Read the {zh} tale');
    expect(talePathCopy({ title: '我叫大山', titleEn: '  ' }).title).toBe('Read the {zh} tale');
    expect(talePathCopy({ title: '我叫大山', titleEn: '我叫大山' }, true).title).toBe('Re-read the {zh} tale');
    expect(talePathCopy({ title: '我叫大山', titleEn: 'My Name Is Dashan' }).title).toBe('Read the {zh} ({en}) tale');
  });
});
