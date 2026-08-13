/* @vitest-environment jsdom */
// Regression: Sentence Bloom auto-starts from a valid seed and starts
// generateArc without throwing (white-screen) on the intro → drill transition.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn(), speakSentence: vi.fn(), stopSpeaking: vi.fn() }));
vi.mock('../utils/saveLoad.js', () => ({ loadGame: () => ({ srsMap: {} }) }));
vi.mock('../utils/blooms.js', () => ({ saveBloom: vi.fn(), loadBlooms: () => ({}) }));
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    creditBloomPractice: vi.fn(),
    creditBloomExposure: vi.fn(() => []),
    isStudied: (entry) => entry?.studied === true,
    isWordSeen: (entry) => entry?.studied === true || entry?.lastSeen > 0,
    isWordLearned: () => false,
    everStudied: (entry) => entry?.studied === true,
    isWordForgotten: () => false,
  };
});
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

const DAY = 86400000;
function studiedEntry({ lastSeen = Date.now(), struggling = false, productionDue = false } = {}) {
  const now = Date.now();
  const track = (repetitions = 0, easeFactor = 2.5, nextReview = 0) => ({
    interval: repetitions ? 3 : 0,
    repetitions,
    easeFactor,
    nextReview,
    lastSeen: repetitions ? lastSeen : 0,
  });
  return {
    studied: true,
    introduced: true,
    everCorrect: true,
    recall: track(struggling ? 4 : 1, struggling ? 1.3 : 2.5, now + DAY),
    reading: track(1, 2.5, now + DAY),
    listening: track(1, 2.5, now + DAY),
    production: track(productionDue ? 2 : 0, 2.2, productionDue ? now - DAY : 0),
    phonetics: track(0),
    writing: track(0),
    context: {},
    speed: {},
    confusedWith: {},
    lastSeen,
  };
}

async function renderBloom(props = {}) {
  await act(async () => {
    root.render(
      <SentenceBloom
        snapshot={{ srsMap: {} }}
        onExit={() => {}}
        user={{ uid: 't' }}
        onUpgrade={() => {}}
        {...props}
      />,
    );
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('SentenceBloom auto-start', () => {
  it('does not fetch or speak under the intro curtain', async () => {
    const reactErrors = [];
    const errSpy = vi.spyOn(console, 'error').mockImplementation((...a) => {
      reactErrors.push(a.map(String).join(' '));
    });

    await renderBloom();

    // Curtain is up — no expand request yet.
    expect(global.fetch).not.toHaveBeenCalled();
    expect(container.textContent).toMatch(/Sentence Bloom/);
    await dismissCurtain();
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    expect(global.fetch).toHaveBeenCalled();
    expect(container.textContent).toMatch(/Planting|Growing|Level|喝茶|Sentence Bloom/);
    const fatal = reactErrors.filter((m) => /Cannot read|undefined|TypeError|Minified React/i.test(m));
    expect(fatal).toEqual([]);
    errSpy.mockRestore();
  });

  it('chooses a struggling studied word ahead of recent comfortable words', async () => {
    await renderBloom({
      snapshot: {
        srsMap: {
          老师: studiedEntry({ lastSeen: Date.now() }),
          茶: studiedEntry({ lastSeen: Date.now() - DAY, struggling: true }),
        },
      },
    });
    await dismissCurtain();
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.seed.hanzi).toBe('茶');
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

    await renderBloom();
    await dismissCurtain();
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });

    expect(container.textContent).toMatch(/喝茶|Level/);
    expect(container.textContent).not.toMatch(/Something went wrong/i);
  });

  it('opens the upgrade path instead of an empty drill when signed out', async () => {
    const onUpgrade = vi.fn();
    await renderBloom({ user: null, onUpgrade });
    await dismissCurtain();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(onUpgrade).toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
    // Still on an intentional non-drill state — no blank drill shell.
    expect(container.textContent).toMatch(/Sign in to grow sentences/);
    expect(container.textContent).not.toMatch(/Pick a word|Surprise me|Start here/);
  });
});
