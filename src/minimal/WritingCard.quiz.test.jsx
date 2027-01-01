/* @vitest-environment jsdom */
// Writing card: the front must not give the answer away, touch devices grade from
// the hanzi-writer quiz, and a stroke-data failure falls back to self-grading.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn(), SLOW_RATE: 0.6 }));
vi.mock('./uiSfx.js', () => ({ playGradeSfx: vi.fn(), playUiSfx: vi.fn() }));

// A controllable hanzi-writer stand-in: tests drive the quiz callbacks.
const writerState = { last: null, opts: null, quizOpts: null };
vi.mock('hanzi-writer', () => ({
  default: {
    create: (_el, _char, opts) => {
      writerState.opts = opts;
      const w = {
        animateCharacter: vi.fn(),
        quiz: vi.fn((q) => { writerState.quizOpts = q; }),
        cancelQuiz: vi.fn(),
      };
      writerState.last = w;
      return w;
    },
  },
}));

import WritingCard from './WritingCard.jsx';
import {
  gradeWritingQuiz, writingPrompt, writingQuizFeedback, WRITING_QUIZ_HINT_AFTER,
} from './writingQuiz.js';

function setViewport({ desktop = true, coarse = false } = {}) {
  window.matchMedia = (q) => ({
    matches: /min-width:\s*900px/.test(q) ? desktop : /pointer:\s*coarse/.test(q) ? coarse : false,
    media: q, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent() { return false; },
  });
}

const LIU = { id: 'liu', hanzi: '六', pinyin: 'liù', english: 'six', hsk: 1, type: 'number' };
const XUESHENG = { id: 'xuesheng', hanzi: '学生', pinyin: 'xuéshēng', english: 'student', hsk: 1, type: 'noun' };

let container; let root;
beforeEach(() => { setViewport(); writerState.last = null; writerState.opts = null; writerState.quizOpts = null; });
afterEach(() => {
  if (root) act(() => root.unmount());
  if (container) { container.remove(); container = null; }
  delete window.matchMedia;
});

async function render(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<WritingCard related={[]} {...props} />); });
  // let the dynamic import('hanzi-writer') resolve
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return container;
}

describe('gradeWritingQuiz', () => {
  it('0 mistakes = good, 1–3 = hard, 4+ = again', () => {
    expect(gradeWritingQuiz({ mistakes: 0 })).toBe('good');
    expect(gradeWritingQuiz({ mistakes: 1 })).toBe('hard');
    expect(gradeWritingQuiz({ mistakes: 3 })).toBe('hard');
    expect(gradeWritingQuiz({ mistakes: 4 })).toBe('again');
    expect(gradeWritingQuiz({ mistakes: 9 })).toBe('again');
  });
  it('a hint is always again, even with no mistakes', () => {
    expect(gradeWritingQuiz({ mistakes: 0, hinted: true })).toBe('again');
  });
  it('feedback keys match the grade', () => {
    expect(writingQuizFeedback({ mistakes: 0 }).grade).toBe('good');
    expect(writingQuizFeedback({ mistakes: 2 }).vars).toEqual({ n: 2 });
    expect(writingQuizFeedback({ mistakes: 1, hinted: true }).key).toMatch(/hint/);
  });
});

describe('writingPrompt', () => {
  it('uses the traced syllable for a multi-character word', () => {
    expect(writingPrompt(XUESHENG)).toEqual({ char: '学', syllable: 'xué', isMultiChar: true });
    expect(writingPrompt(LIU)).toEqual({ char: '六', syllable: 'liù', isMultiChar: false });
  });
});

describe('WritingCard front (self-grade)', () => {
  it('shows meaning + pinyin, never the glyph or the "Appears in" words', async () => {
    const c = await render({ word: LIU, revealed: false, related: [LIU, { id: 'x', hanzi: '六十', pinyin: 'liùshí', english: 'sixty' }] });
    expect(c.textContent).toContain('six');
    expect(c.textContent).toContain('liù');
    expect(c.textContent).not.toContain('六');
    expect(c.textContent).not.toContain('Appears in');
    expect(c.querySelector('[data-writing-canvas]')).toBeNull();
  });

  it('a multi-character word keeps its glyph out of the label', async () => {
    const c = await render({ word: XUESHENG, revealed: false });
    expect(c.textContent).not.toMatch(/[学生]/);
    expect(c.textContent).toContain('xué');
  });

  it('reveal animates the stroke order', async () => {
    const c = await render({ word: LIU, revealed: true });
    expect(c.querySelector('[data-writing-canvas]')).not.toBeNull();
    expect(writerState.last.animateCharacter).toHaveBeenCalled();
    expect(c.textContent).toContain('Appears in');
  });

  it('stroke-data failure on reveal shows the plain glyph', async () => {
    const c = await render({ word: LIU, revealed: true });
    await act(async () => { writerState.opts.onLoadCharDataError(); });
    expect(c.querySelector('[data-writing-fallback-glyph]')?.textContent).toBe('六');
  });
});

describe('WritingCard touch quiz', () => {
  beforeEach(() => setViewport({ desktop: false, coarse: true }));

  it('the quiz is the prompt: blank canvas, no outline, no glyph', async () => {
    const c = await render({ word: LIU, revealed: false, quiz: true });
    expect(c.querySelector('[data-writing-canvas]')).not.toBeNull();
    expect(writerState.opts.showOutline).toBe(false);
    expect(writerState.opts.showCharacter).toBe(false);
    expect(writerState.quizOpts.showHintAfterMisses).toBe(WRITING_QUIZ_HINT_AFTER);
    expect(c.textContent).not.toContain('六');
  });

  async function finish(props, drive) {
    const onQuizDone = vi.fn();
    const c = await render({ word: LIU, revealed: false, quiz: true, onQuizDone, ...props });
    await act(async () => { drive(writerState.quizOpts); });
    const btn = [...c.querySelectorAll('button')].find(b => b.textContent === 'Continue');
    expect(btn).toBeTruthy();
    await act(async () => { btn.click(); });
    return { c, onQuizDone };
  }

  it('a clean write grades good and waits for Continue', async () => {
    const { c, onQuizDone } = await finish({}, (q) => q.onComplete({ totalMistakes: 0 }));
    expect(c.querySelector('[data-writing-result]').dataset.writingResult).toBe('good');
    expect(onQuizDone).toHaveBeenCalledWith('good');
  });

  it('two slips grade hard', async () => {
    const { onQuizDone } = await finish({}, (q) => {
      q.onMistake({ totalMistakes: 1, mistakesOnStroke: 1 });
      q.onMistake({ totalMistakes: 2, mistakesOnStroke: 1 });
      q.onComplete({ totalMistakes: 2 });
    });
    expect(onQuizDone).toHaveBeenCalledWith('hard');
  });

  it('a hanzi-writer hint (3 misses on one stroke) grades again', async () => {
    const { onQuizDone } = await finish({}, (q) => {
      for (let i = 1; i <= 3; i++) q.onMistake({ totalMistakes: i, mistakesOnStroke: i });
      q.onComplete({ totalMistakes: 3 });
    });
    expect(onQuizDone).toHaveBeenCalledWith('again');
  });

  async function showMe() {
    const onQuizDone = vi.fn();
    const c = await render({ word: LIU, revealed: false, quiz: true, onQuizDone });
    const quizWriter = writerState.last;
    await act(async () => { c.querySelector('[data-writing-show-me]').click(); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    return { c, onQuizDone, quizWriter };
  }

  it('"Show me" reveals the answer and offers the 4 rating buttons instead of grading', async () => {
    const { c, onQuizDone, quizWriter } = await showMe();
    // The quiz is stopped and the stroke order is shown.
    expect(quizWriter.cancelQuiz).toHaveBeenCalled();
    expect(writerState.opts.showOutline).toBe(true);
    expect(writerState.opts.showCharacter).toBe(true);
    expect(writerState.last.animateCharacter).toHaveBeenCalled();
    expect(c.textContent).toContain('Appears in');
    expect(c.querySelector('[data-writing-show-me]')).toBeNull();
    // Not auto-graded as a hint.
    expect(c.textContent).not.toContain('You needed a hint');
    expect(c.querySelector('[data-writing-result]')).toBeNull();
    expect([...c.querySelectorAll('button')].some(b => b.textContent === 'Continue')).toBe(false);
    const labels = [...c.querySelectorAll('[data-testid="writing-self-rate"] button')].map(b => b.textContent);
    expect(labels).toEqual(['Missed', 'Tough', 'Got it', 'Easy']);
    expect(onQuizDone).not.toHaveBeenCalled();
  });

  it.each([['again', 'Missed'], ['hard', 'Tough'], ['good', 'Got it'], ['easy', 'Easy']])(
    '"Show me" then "%s" (%s) passes that rating to onQuizDone',
    async (key) => {
      const { c, onQuizDone } = await showMe();
      await act(async () => { c.querySelector('[data-testid="writing-self-rate"] [data-rate="' + key + '"]').click(); });
      expect(onQuizDone).toHaveBeenCalledTimes(1);
      expect(onQuizDone).toHaveBeenCalledWith(key);
    },
  );

  it('"Show me" then Enter/Space does not grade for the learner', async () => {
    const { onQuizDone } = await showMe();
    for (const key of ['Enter', ' ']) {
      await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
    }
    expect(onQuizDone).not.toHaveBeenCalled();
  });

  it('stroke-data failure asks the runner to self-grade instead', async () => {
    const onQuizUnavailable = vi.fn();
    await render({ word: LIU, revealed: false, quiz: true, onQuizUnavailable });
    await act(async () => { writerState.opts.onLoadCharDataError(); });
    expect(onQuizUnavailable).toHaveBeenCalledTimes(1);
  });
});
