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

describe('Word listening same-pinyin reveal', () => {
  it('lists every studied item with the exact same pinyin, not toneless near-matches', () => {
    const matches = exactPinyinStudiedMatches(byId('他'), new Set(['她', '它', '十']));
    expect(matches.map((word) => word.id)).toEqual(['他', '她', '它']);
  });

  it('switches the example sentence when a same-pinyin item is clicked', () => {
    const he = byId('他');
    const she = byId('她');
    const sheSample = wordExampleSentence(she);
    expect(he && she && sheSample?.zh).toBeTruthy();

    act(() => {
      root.render(
        <ListeningCard
          word={he}
          revealed
          studiedIds={new Set(['她', '它'])}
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

    expect(container.textContent).toContain(sheSample.zh);
  });
});
