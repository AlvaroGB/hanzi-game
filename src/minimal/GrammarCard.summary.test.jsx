/* @vitest-environment jsdom */
// Grammar drill cards lead with ONE summary sentence + the best example; the
// full teaching text waits behind a collapsed "See the full rule" disclosure.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, speakSentence: vi.fn(), speak: vi.fn(), stopSpeaking: vi.fn() };
});

import { GrammarCard } from './Study.jsx';
import { grammarSummary } from './grammarSummary.js';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { resolveWordGrammar, splitTeachingTip } from '../constants/wordGrammarResolve.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

describe('grammarSummary', () => {
  it('prefers the curated summary', () => {
    expect(grammarSummary({ summary: 'Short gist.', tip: 'Long tip. More.' })).toBe('Short gist.');
  });
  it('falls back to the first tip sentence, trimmed to ~110 chars', () => {
    expect(grammarSummary({ tip: 'First one. Second one.' })).toBe('First one.');
    const long = `${'word '.repeat(40)}end.`;
    const out = grammarSummary({ tip: long });
    expect(out.length).toBeLessThanOrEqual(110);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('GrammarCard reveal', () => {
  it('shows the summary collapsed and the full rule only on demand', async () => {
    const word = ALL_VOCAB.find((w) => {
      const g = resolveWordGrammar(w.hanzi);
      return g && splitTeachingTip(g.tip).length > 0;
    });
    expect(word).toBeTruthy();
    const g = resolveWordGrammar(word.hanzi);
    // Tip text is annotated (hanzi get pinyin), so match a plain-English run.
    const chunk = (splitTeachingTip(g.tip)[0].match(/[A-Za-z][A-Za-z ,']{11,}/) || [''])[0].trim();
    expect(chunk.length).toBeGreaterThan(8);

    container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => { root.render(<GrammarCard word={word} revealed studiedIds={null} />); });

    const summary = container.querySelector('[data-grammar-summary]');
    expect(summary?.textContent).toBe(grammarSummary(g));
    expect(container.querySelector('[data-grammar-full]')).toBeNull();
    const toggle = container.querySelector('.mn-disclosure-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toMatch(/See the full rule/);

    await act(async () => { toggle.click(); });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const full = container.querySelector('[data-grammar-full]');
    expect(full).toBeTruthy();
    expect(full.textContent).toContain(chunk);
    act(() => root.unmount());
  });
});
