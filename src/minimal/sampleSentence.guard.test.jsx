/* @vitest-environment jsdom */
// Shift-left guard (Álvaro's rule): every drill renders example sentences through the
// shared <SampleSentence> (data-testid="sample-sentence"). A drill that prints
// sample.py / sample.en / sample.zh itself drifts from the others (regression: Say it
// out loud showed the sentence as small loose text).
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import { sentenceGlossForLang } from '../utils/glossLang.js';

vi.mock('./audio.js', () => ({
  speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: () => false,
  stopSpeaking: vi.fn(), whenSentenceIdle: vi.fn(), prefetchSentence: vi.fn(), cancelSentencePrefetch: vi.fn(),
  SLOW_RATE: 0.6,
}));

const { default: SampleSentence } = await import('./SampleSentence.jsx');
const { default: ProductionCard } = await import('./ProductionCard.jsx');

const DIR = path.resolve(import.meta.dirname, '.');
// Reference / non-drill screens keep their own layouts; everything else is a drill surface.
const NOT_DRILLS = new Set(['SampleSentence.jsx', 'GrammarRules.jsx', 'Library.jsx', 'Tales.jsx', 'TeaHouse.jsx', 'SentenceDiscovery.jsx']);
// Raw `{sample.py}` / `{sample.en}` renders still allowed, because those blocks are
// answer-gated prompts (blanked / reordered / timed sentences, grammar teach) that the
// shared block would spoil. Lower these numbers when converting; NEVER raise them for a
// new drill — use <SampleSentence> instead.
const RAW_ALLOWANCE = { 'Study.jsx': 15, 'drillCards.jsx': 5 };
const RAW = /\{[^{}]*\b(?:sample|best|ex|example)\??\.(?:zh|py|en)\s*\}/;

describe('static guard: drills render example sentences via <SampleSentence>', () => {
  const files = fs.readdirSync(DIR).filter((f) => /\.jsx$/.test(f) && !/\.(test|guard)\./.test(f) && !NOT_DRILLS.has(f));

  it('scans the drill files', () => {
    expect(files).toEqual(expect.arrayContaining(['Study.jsx', 'drillCards.jsx', 'ProductionCard.jsx']));
  });

  it('no drill prints its own sample sentence lines beyond the documented allowance', () => {
    const over = [];
    for (const f of files) {
      const lines = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')
        .filter((l) => RAW.test(l) && !/\bentry:|pinyin:/.test(l));
      const allowed = RAW_ALLOWANCE[f] || 0;
      if (lines.length > allowed) over.push(`${f}: ${lines.length} raw sentence renders (allowed ${allowed}) — use <SampleSentence>`);
    }
    expect(over).toEqual([]);
  });

  it('converted drills import the shared component', () => {
    for (const f of ['ProductionCard.jsx', 'Study.jsx']) {
      expect(fs.readFileSync(path.join(DIR, f), 'utf8')).toContain("from './SampleSentence.jsx'");
    }
  });
});

let host; let root;
afterEach(() => { if (root) act(() => root.unmount()); host?.remove(); host = null; root = null; localStorage.clear(); });
async function render(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(el); });
  return host;
}
const sample = { zh: '我从中国来的。', py: 'Wǒ cóng Zhōngguó lái de.', en: 'I come from China.' };
const word = { id: '从', hanzi: '从', pinyin: 'cóng', english: 'from' };

describe('Say it out loud renders the shared sample sentence', () => {
  it('after the reveal: shared block with pinyin, translation, highlighted target', async () => {
    const c = await render(<ProductionCard word={word} revealed sample={sample} onAutoGrade={() => {}} />);
    const box = c.querySelector('[data-testid="sample-sentence"]');
    expect(box).not.toBeNull();
    expect(box.textContent).toContain(sample.py);
    expect(box.textContent).toContain(sample.en);
    expect(box.querySelector('[data-target]')?.textContent).toBe('从');
  });
  it('does not reveal the sentence before the learner answers', async () => {
    const c = await render(<ProductionCard word={word} revealed={false} sample={sample} onAutoGrade={() => {}} />);
    expect(c.querySelector('[data-testid="sample-sentence"]')).toBeNull();
  });
});

describe('SampleSentence translation follows the learner language, no fallback', () => {
  it('sentenceGlossForLang', () => {
    expect(sentenceGlossForLang({ en: 'Hi', spanish: 'Hola' }, 'spanish')).toBe('Hola');
    expect(sentenceGlossForLang({ en: 'Hi' }, 'spanish')).toBe('');
    expect(sentenceGlossForLang({ spanish: 'Hola' }, 'en')).toBe('');
  });
  it('shows no English under a Spanish learner when the Spanish line is missing', async () => {
    localStorage.setItem('hanzi_ui_language', 'spanish');
    const c = await render(<SampleSentence sample={sample} />);
    const { getUiLanguage } = await import('../utils/grammarLocale.js');
    expect(getUiLanguage()).toBe('spanish');
    expect(c.textContent).not.toContain(sample.en);
  });
});
