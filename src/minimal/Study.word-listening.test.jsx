/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
}));

const {
  ListeningCard,
  exactPinyinStudiedMatches,
  wordExampleSentence,
  listeningMeaningOptions,
} = await import('./Study.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;

const byId = (id) => vocabAll.find((word) => word.id === id);

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function click(el) {
  act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}

describe('Word listening meaning choice', () => {
  it('builds English options and no hanzi in the stems', () => {
    const he = byId('他');
    const options = listeningMeaningOptions(he);
    expect(options).toBeTruthy();
    expect(options).toHaveLength(3);
    expect(options.filter((o) => o.correct)).toHaveLength(1);
    expect(options.some((o) => o.text === he.english)).toBe(true);
    for (const opt of options) {
      expect(opt.text).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('asks for a meaning on the front, not a flip', () => {
    const he = byId('他');
    act(() => {
      root.render(
        <ListeningCard word={he} onDone={() => {}} />,
      );
    });
    expect(container.textContent).toContain('choose the meaning');
    expect(container.textContent).toContain(he.english);
    expect(container.textContent).not.toContain(he.hanzi);
  });
});

describe('Word listening same-pinyin reveal', () => {
  it('lists every studied item with the exact same pinyin, not toneless near-matches', () => {
    const matches = exactPinyinStudiedMatches(byId('他'), new Set(['她', '它', '十']));
    expect(matches.map((word) => word.id)).toEqual(['他', '她', '它']);
  });

  it('switches the example sentence when a same-pinyin item is clicked', () => {
    const he = byId('他');
    const she = byId('她');
    const studiedIds = new Set(['她', '它']);
    const sheSample = wordExampleSentence(she, studiedIds);
    expect(he && she).toBeTruthy();

    act(() => {
      root.render(
        <ListeningCard
          word={he}
          revealed
          studiedIds={studiedIds}
        />,
      );
    });

    expect(container.textContent).toContain('Word listening');
    expect(container.textContent).toContain('he');
    expect(container.textContent).toContain('she');
    expect(container.textContent).toContain('it');

    const sheButton = [...container.querySelectorAll('button')]
      .find((button) => button.textContent.includes('她') && button.textContent.includes('she'));
    expect(sheButton).toBeTruthy();

    click(sheButton);

    expect(container.textContent).toContain(she.english);
    if (sheSample?.zh) expect(container.textContent).toContain(sheSample.zh);
  });
});
