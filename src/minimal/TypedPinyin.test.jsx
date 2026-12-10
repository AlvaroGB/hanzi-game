/* @vitest-environment jsdom */
// Optional typed pinyin on "Say X in Chinese" and the Say-it fallback.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: async () => false, SLOW_RATE: 0.6 }));

const { RecallProduceCard } = await import('./Study.jsx');
const { default: ProductionCard } = await import('./ProductionCard.jsx');

const NIHAO = { id: '你好', hanzi: '你好', pinyin: 'nǐhǎo', english: 'hello', hsk: 1, type: 'phrase' };

let host; let root;
afterEach(() => { act(() => root?.unmount()); host?.remove(); });
async function render(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(el); });
  return host;
}
async function type(value) {
  const input = host.querySelector('[data-typed-pinyin] input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { host.querySelector('[data-typed-pinyin]').requestSubmit(); });
}
const continueBtn = () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Continue');

describe('RecallProduceCard typed pinyin (optional)', () => {
  it('the box is offered on the front; self-grading is untouched until used', async () => {
    const graded = vi.fn();
    await render(<RecallProduceCard word={NIHAO} revealed={false} onTypedGraded={graded} onTypedDone={() => {}} />);
    expect(host.querySelector('[data-typed-pinyin]')).not.toBeNull();
    expect(host.querySelector('[data-typed-verdict]')).toBeNull();
    expect(graded).not.toHaveBeenCalled();
  });

  for (const [input, grade] of [['ni3hao3', 'good'], ['ni2 hao3', 'hard'], ['wo3', 'again']]) {
    it(`"${input}" → ${grade}, shown with the answer, then Continue grades`, async () => {
      const graded = vi.fn(); const done = vi.fn();
      await render(<RecallProduceCard word={NIHAO} revealed={false} onTypedGraded={graded} onTypedDone={done} />);
      await type(input);
      expect(graded).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[data-typed-verdict]').dataset.typedVerdict).toBe(grade);
      expect(host.textContent).toContain('你好');
      expect(host.querySelector('[data-typed-pinyin]')).toBeNull();
      await act(async () => { continueBtn().click(); });
      expect(done).toHaveBeenCalledWith(grade);
    });
  }

  it('the hard verdict shows the tone difference', async () => {
    await render(<RecallProduceCard word={NIHAO} revealed={false} onTypedGraded={() => {}} onTypedDone={() => {}} />);
    await type('ni2 hao3');
    const v = host.querySelector('[data-typed-verdict]').textContent;
    expect(v).toContain('nǐ');
    expect(v).toContain('ní');
  });

  it('no box once the answer is revealed by self-grading', async () => {
    await render(<RecallProduceCard word={NIHAO} revealed onTypedGraded={() => {}} onTypedDone={() => {}} />);
    expect(host.querySelector('[data-typed-pinyin]')).toBeNull();
  });
});

describe('ProductionCard fallback', () => {
  it('without speech recognition the same box grades the card', async () => {
    const done = vi.fn();
    await render(<ProductionCard word={NIHAO} revealed={false} onAutoGrade={() => {}} onTypedGraded={() => {}} onTypedDone={done} />);
    expect(host.querySelector('[data-typed-pinyin]')).not.toBeNull();
    await type('nǐ hǎo');
    expect(host.querySelector('[data-typed-verdict]').dataset.typedVerdict).toBe('good');
    await act(async () => { continueBtn().click(); });
    expect(done).toHaveBeenCalledWith('good');
  });
});
