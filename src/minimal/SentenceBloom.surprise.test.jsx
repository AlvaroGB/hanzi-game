/* @vitest-environment jsdom */
// Regression: "Surprise me" must pick a valid seed and start generateArc without
// throwing (white-screen) on the seed-picker → drill transition.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn(), stopSpeaking: vi.fn() }));
vi.mock('../utils/saveLoad.js', () => ({ loadGame: () => ({ srsMap: {} }) }));
vi.mock('../utils/blooms.js', () => ({ saveBloom: vi.fn(), loadBlooms: () => ({}) }));
vi.mock('./data.js', () => ({
  creditBloomPractice: vi.fn(),
  creditBloomExposure: vi.fn(() => []),
  isStudied: () => false,
}));
vi.mock('../firebase', () => ({ authHeaders: async () => ({ 'Content-Type': 'application/json' }) }));
vi.mock('./belts.js', () => ({ recordBeltWin: vi.fn() }));

import SentenceBloom from './SentenceBloom.jsx';

let container, root;

beforeEach(() => {
  global.fetch = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      steps: [
        { hanzi: '我喝茶。', pinyin: 'Wǒ hē chá.', english: 'I drink tea.', added: '我喝茶。', newWords: [] },
        { hanzi: '我喜欢喝茶。', pinyin: 'Wǒ xǐhuān hē chá.', english: 'I like drinking tea.', added: '喜欢', newWords: [] },
      ],
    }),
  }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => { root?.unmount(); });
  container?.remove();
  root = null;
});

async function dismissCurtain() {
  const curtain = container.querySelector('[role="dialog"], .mn-discover-curtain');
  expect(curtain).toBeTruthy();
  await act(async () => {
    curtain.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  // confirm mode fades out before onDone
  await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
}

describe('SentenceBloom Surprise me', () => {
  it('starts an arc without crashing', async () => {
    const reactErrors = [];
    const errSpy = vi.spyOn(console, 'error').mockImplementation((...a) => {
      reactErrors.push(a.map(String).join(' '));
    });

    await act(async () => {
      root.render(
        <SentenceBloom
          snapshot={{ srsMap: {} }}
          onExit={() => {}}
          user={{ uid: 't' }}
          onUpgrade={() => {}}
        />,
      );
    });

    await dismissCurtain();

    const btn = [...container.querySelectorAll('button')].find((b) => /Surprise me/i.test(b.textContent || ''));
    expect(btn).toBeTruthy();

    await act(async () => {
      btn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    expect(global.fetch).toHaveBeenCalled();
    expect(container.textContent).toMatch(/Planting|Growing|Level|喝茶|Sentence Bloom/);
    const fatal = reactErrors.filter((m) => /Cannot read|undefined|TypeError|Minified React/i.test(m));
    expect(fatal).toEqual([]);
    errSpy.mockRestore();
  });

  it('does not white-screen when the API returns a step without hanzi', async () => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        steps: [
          { pinyin: 'broken', english: 'no hanzi' },
          { hanzi: '我喝茶。', pinyin: 'Wǒ hē chá.', english: 'I drink tea.', added: '我喝茶。', newWords: [] },
        ],
      }),
    }));

    await act(async () => {
      root.render(
        <SentenceBloom
          snapshot={{ srsMap: {} }}
          onExit={() => {}}
          user={{ uid: 't' }}
          onUpgrade={() => {}}
        />,
      );
    });
    await dismissCurtain();
    const btn = [...container.querySelectorAll('button')].find((b) => /Surprise me/i.test(b.textContent || ''));
    await act(async () => {
      btn.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    expect(container.textContent).toMatch(/喝茶|Level/);
    expect(container.textContent).not.toMatch(/Something went wrong/i);
  });

  it('opens the upgrade path instead of an empty drill when signed out', async () => {
    const onUpgrade = vi.fn();
    await act(async () => {
      root.render(
        <SentenceBloom
          snapshot={{ srsMap: {} }}
          onExit={() => {}}
          user={null}
          onUpgrade={onUpgrade}
        />,
      );
    });
    await dismissCurtain();
    const btn = [...container.querySelectorAll('button')].find((b) => /Surprise me/i.test(b.textContent || ''));
    await act(async () => { btn.click(); });
    expect(onUpgrade).toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    // Still on the picker — no blank drill shell.
    expect(container.textContent).toMatch(/Pick a word|Surprise me|Start here/);
  });
});
