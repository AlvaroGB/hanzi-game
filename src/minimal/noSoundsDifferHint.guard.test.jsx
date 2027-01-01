/* @vitest-environment jsdom */
// Guard (Álvaro, 1 Jan 2027): no "sounds differ" comparison hint after an answer —
// not in Which word, not in Tone match, not in any UI language.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('./audio.js', () => ({
  speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: async () => true, SLOW_RATE: 0.6,
}));

const { PhoneticsCard, ListenChoiceCard } = await import('./drillCards.jsx');
const { canRenderStudyMode } = await import('./Study.jsx');
const vocab = (await import('../hsk-vocabulary.json')).default.filter((v) => v.hsk >= 1 && v.hsk <= 3);

const HINT = /sounds? differ|tones differ|first sound differs|vowel sound differs|los sonidos son distintos|solo cambian? /i;
let host; let root;
afterEach(() => { if (root) act(() => root.unmount()); host?.remove(); host = null; root = null; });
async function render(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(el); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
const opts = () => [...host.querySelectorAll('.mn-opt')];

describe('no "sounds differ" hint after answers', () => {
  it('Which word: neither a right nor a wrong pick shows a contrast line', async () => {
    const word = vocab.find((v) => canRenderStudyMode(v, 'listen-choice', new Set()));
    for (const right of [true, false]) {
      await render(<ListenChoiceCard word={word} onDone={() => {}} />);
      const o = opts();
      const pick = right ? o.find((b) => b.textContent.startsWith(word.hanzi)) : o.find((b) => !b.textContent.startsWith(word.hanzi));
      await act(async () => { pick.click(); });
      expect(host.querySelector('[data-contrast]')).toBeNull();
      expect(host.textContent).not.toMatch(HINT);
      act(() => root.unmount()); host.remove(); root = null; host = null;
    }
  });

  it('Tone match: no contrast line after a pick', async () => {
    const word = vocab.find((v) => v.id === '六') || vocab.find((v) => v.pinyin === 'liù');
    await render(<PhoneticsCard word={word} onDone={() => {}} />);
    await act(async () => { opts()[0].click(); });
    expect(host.querySelector('[data-contrast]')).toBeNull();
    expect(host.textContent).not.toMatch(HINT);
  });

  it('source + translations carry no such hint or component', () => {
    const dir = path.resolve(import.meta.dirname, '..');
    const files = [];
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(jsx?|json)$/.test(e.name) && !/\.(test|guard)\./.test(e.name) && !/hsk-vocabulary|example-sentences|stories/.test(e.name)) files.push(f);
    });
    walk(dir);
    const hits = files.filter((f) => /ContrastLine|soundContrast|data-contrast|The sounds differ|Only the tones differ|Los sonidos son distintos/.test(fs.readFileSync(f, 'utf8')));
    expect(hits.map((f) => path.relative(dir, f))).toEqual([]);
  });
});
