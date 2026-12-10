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

const { soundContrast } = await import('./pinyinTone.js');
const { PickedMeaningNote, ContrastLine } = await import('./FeedbackLines.jsx');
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

describe('soundContrast', () => {
  it('names what separates two readings', () => {
    expect(soundContrast('liù', 'liú').kind).toBe('tones');
    expect(soundContrast('àiqíng', 'àiqīng').kind).toBe('tones');
    expect(soundContrast('zhī', 'chī').kind).toBe('initial');
    expect(soundContrast('shān', 'shāng').kind).toBe('final');
    expect(soundContrast('mā', 'mā').kind).toBe('same');
    expect(soundContrast('mā', 'tóngxué').kind).toBe('sounds');
    expect(soundContrast('liù', 'liú').key).toBe('Only the tones differ:');
  });
});

describe('PickedMeaningNote / ContrastLine', () => {
  it('says what the picked foil means', async () => {
    const c = await render(<PickedMeaningNote word={{ hanzi: '同学', pinyin: 'tóngxué', english: 'classmate' }} />);
    expect(c.textContent).toContain('同学');
    expect(c.textContent).toContain('= classmate');
  });
  it('replays both readings', async () => {
    const a = vi.fn(); const b = vi.fn();
    const c = await render(<ContrastLine a="liù" b="liú" playA={a} playB={b} />);
    expect(c.textContent).toContain('Only the tones differ:');
    const [ba, bb] = c.querySelectorAll('button');
    ba.click(); bb.click();
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });
  it('a reading without audio renders as text, not a dead button', async () => {
    const c = await render(<ContrastLine a="liù" b="liú" playA={() => {}} />);
    expect(c.querySelectorAll('button')).toHaveLength(1);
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

describe('discrimination answers always show the contrast', () => {
  it('Tone match: right AND wrong picks both get the line, with two replays', async () => {
    const word = vocab.find((v) => v.id === '六') || vocab.find((v) => v.pinyin === 'liù');
    for (const pickRight of [true, false]) {
      await render(<PhoneticsCard word={word} onDone={() => {}} />);
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      const buttons = opts();
      expect(buttons).toHaveLength(2);
      // The option the card voiced is unknown here; try one, the line must appear either way.
      await act(async () => { buttons[pickRight ? 0 : 1].click(); });
      const line = host.querySelector('[data-contrast]');
      expect(line).not.toBeNull();
      expect(line.dataset.contrast).toBe('tones');
      expect(line.querySelectorAll('button')).toHaveLength(2);
      act(() => root.unmount()); host.remove(); root = null; host = null;
    }
  });

  it('Which word: a right pick still contrasts with the closest sound-alike', async () => {
    const word = vocab.find((v) => canRenderStudyMode(v, 'listen-choice', new Set()));
    await render(<ListenChoiceCard word={word} onDone={() => {}} />);
    const right = opts().find((b) => b.textContent.startsWith(word.hanzi));
    await act(async () => { right.click(); });
    const line = host.querySelector('[data-contrast]');
    expect(line).not.toBeNull();
    expect(line.textContent).toContain(word.pinyin);
  });
});
