/* @vitest-environment jsdom */
// Feedback that teaches: a wrong meaning pick says what it means; a tone / sound
// discrimination answer always names the contrast, with both readings replayable.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

const speak = vi.fn();
const speakPhoneticsFoil = vi.fn();
vi.mock('./audio.js', () => ({
  speak: (...a) => speak(...a),
  speakSentence: vi.fn(),
  speakPhoneticsFoil: (...a) => speakPhoneticsFoil(...a),
  hasPhoneticsFoil: async () => true,
  SLOW_RATE: 0.6,
}));

const { PickedMeaningNote } = await import('./FeedbackLines.jsx');
const { InContextCard, PhoneticsCard, ListenChoiceCard } = await import('./drillCards.jsx');
const { ListeningCard, clozeSample, canRenderStudyMode } = await import('./Study.jsx');
const { default: MeetCheckCard } = await import('./MeetCheckCard.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;
const vocab = vocabAll.filter((v) => v.hsk >= 1 && v.hsk <= 3);

let host; let root;
afterEach(() => { if (root) act(() => root.unmount()); host?.remove(); host = null; root = null; });
async function render(el) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(el); });
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return host;
}
const opts = () => [...host.querySelectorAll('.mn-opt')];

describe('PickedMeaningNote', () => {
  it('says what the picked foil means', async () => {
    const c = await render(<PickedMeaningNote word={{ hanzi: '同学', pinyin: 'tóngxué', english: 'classmate' }} />);
    expect(c.textContent).toContain('同学');
    expect(c.textContent).toContain('= classmate');
  });
});

// Pick the first WRONG option of a rendered meaning MCQ.
async function pickWrong(correctText) {
  const wrong = opts().find((b) => b.textContent.trim() !== correctText);
  await act(async () => { wrong.click(); });
  return wrong.textContent.trim();
}

describe('wrong meaning picks teach the foil', () => {
  const word = vocab.find((v) => v.id === '朋友') || vocab.find((v) => v.hsk === 1 && v.type === 'noun');

  it('Word listening', async () => {
    await render(<ListeningCard word={word} onDone={() => {}} />);
    const picked = await pickWrong(word.english);
    const note = host.querySelector('[data-picked-meaning]');
    expect(note).not.toBeNull();
    expect(note.textContent).toContain(picked);
  });

  it('Quick check', async () => {
    await render(<MeetCheckCard word={word} onDone={() => {}} />);
    const picked = await pickWrong(word.english);
    expect(host.querySelector('[data-picked-meaning]').textContent).toContain(picked);
  });

  it('In context', async () => {
    const ctxWord = vocab.find((v) => v.hsk === 1 && clozeSample(v, null));
    await render(<InContextCard word={ctxWord} onDone={() => {}} />);
    const picked = await pickWrong(ctxWord.english);
    expect(host.querySelector('[data-picked-meaning]').textContent).toContain(picked);
  });

  it('a right pick shows no foil note', async () => {
    await render(<ListeningCard word={word} onDone={() => {}} />);
    const right = opts().find((b) => b.textContent.trim() === word.english);
    await act(async () => { right.click(); });
    expect(host.querySelector('[data-picked-meaning]')).toBeNull();
  });
});
