/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
// The reader credits the tale's words on finish; keep that off the real save.
vi.mock('./data.js', async (importOriginal) => ({
  ...(await importOriginal()),
  markTaleStorySeen: vi.fn(() => []),
}));
vi.mock('./audio.js', () => ({
  speakTale: vi.fn(() => Promise.resolve()),
  playConversation: vi.fn(),
  stopConversation: vi.fn(),
  assignStoryVoices: () => ({}),
}));

import Tales from './Tales.jsx';
import { logEvent } from '../firebase';
import { quizForStory, shuffleQuestion, scoreQuiz, hashSeed, isValidQuestion } from './taleQuiz.js';
import STORIES from '../stories.json';

const STORY = STORIES.find((s) => s.id === 'micro-thanks') || STORIES[0];
const READ_KEY = 'hanzi_tales_read';
const readIds = () => JSON.parse(localStorage.getItem(READ_KEY) || '[]');

describe('taleQuiz helpers', () => {
  const q = { q: 'Which?', options: ['A', 'B', 'C', 'D'], answerIndex: 0 };

  it('shuffles deterministically for a seed and keeps the answer attached', () => {
    const a = shuffleQuestion(q, 'micro-thanks:0:0');
    const b = shuffleQuestion(q, 'micro-thanks:0:0');
    expect(a).toEqual(b);
    expect([...a.options].sort()).toEqual(['A', 'B', 'C', 'D']);
    expect(a.options[a.answerIndex]).toBe('A');
    expect(shuffleQuestion(q, hashSeed('x')).options[shuffleQuestion(q, hashSeed('x')).answerIndex]).toBe('A');
  });

  it('moves the answer off slot 0 for most stories (answerIndex is usually 0)', () => {
    const positions = STORIES.flatMap((s) => quizForStory(s).map((x) => x.answerIndex));
    expect(positions.length).toBeGreaterThan(10);
    const firstSlot = positions.filter((p) => p === 0).length;
    expect(firstSlot / positions.length).toBeLessThan(0.5);
    expect(new Set(positions).size).toBeGreaterThan(2);
  });

  it('gives a retake a different order for at least some questions', () => {
    const a = quizForStory(STORY, 0).map((x) => x.options.join('|'));
    const b = quizForStory(STORY, 1).map((x) => x.options.join('|'));
    const c = quizForStory(STORY, 2).map((x) => x.options.join('|'));
    expect(a.join() !== b.join() || a.join() !== c.join()).toBe(true);
  });

  it('scores answers and drops malformed questions', () => {
    const quiz = [
      { q: 'x', options: ['a', 'b'], answerIndex: 1 },
      { q: 'y', options: ['a', 'b'], answerIndex: 0 },
    ];
    expect(scoreQuiz(quiz, { 0: 1, 1: 1 })).toEqual({ correct: 1, total: 2 });
    expect(isValidQuestion({ q: 'x', options: ['a'], answerIndex: 0 })).toBe(false);
    expect(isValidQuestion({ q: 'x', options: ['a', 'b'], answerIndex: 2 })).toBe(false);
    expect(quizForStory({ id: 'z', questions: [{ q: '', options: ['a', 'b'], answerIndex: 0 }] })).toEqual([]);
  });
});

let container;
let root;
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('hanzi_tales_unlocked', JSON.stringify([STORY.id]));
  logEvent.mockClear();
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  }
});
afterEach(() => {
  if (root) act(() => root.unmount());
  if (container) { container.remove(); container = null; }
  root = null;
});

function mountReader() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root.render(<Tales isDesktop={false} srsMap={{}} openTaleId={STORY.id} />); });
  return container;
}

const quizEl = () => container.querySelector('[data-testid="tale-quiz"]');
const opts = () => [...container.querySelectorAll('.mn-tale-quiz-opt')];
const btn = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const key = (k) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });

describe('Tales reader questions', () => {
  it('shows the first question after the story with shuffled options', () => {
    mountReader();
    expect(quizEl()).toBeTruthy();
    const expected = quizForStory(STORY, 0)[0];
    expect(quizEl().textContent).toContain(STORY.questions[0].q);
    expect(opts().map((o) => o.textContent)).toEqual(expected.options);
    // Mark-as-read is replaced by the questions until they're done or skipped.
    expect(btn('Mark as read')).toBeUndefined();
  });

  it('scores right and wrong answers, then Done marks the tale read once', () => {
    mountReader();
    // Q1: right answer
    act(() => container.querySelector('.mn-tale-quiz-opt[data-correct="1"]').click());
    expect(container.querySelector('.mn-tale-quiz-opt.is-right')).toBeTruthy();
    expect(container.querySelector('.mn-tale-quiz-feedback').textContent).toBe('Right');
    expect(opts().every((o) => o.disabled)).toBe(true);
    expect(readIds()).toEqual([]); // not read yet
    act(() => btn('Next question').click());

    // Q2: wrong answer → correct one still highlighted
    act(() => container.querySelector('.mn-tale-quiz-opt:not([data-correct])').click());
    expect(container.querySelector('.mn-tale-quiz-opt.is-wrong')).toBeTruthy();
    expect(container.querySelector('.mn-tale-quiz-opt.is-right').dataset.correct).toBe('1');
    expect(container.querySelector('.mn-tale-quiz-feedback').textContent).toMatch(/Not quite/);
    act(() => btn('See how you did').click());

    const done = container.querySelector('[data-testid="tale-quiz-done"]');
    expect(done.textContent).toContain('1 of 2');
    expect(done.textContent).toContain('Marked as read');
    expect(readIds()).toEqual([STORY.id]);
    expect(logEvent).toHaveBeenCalledWith('tale_complete', { id: STORY.id });
    expect(logEvent.mock.calls.filter((c) => c[0] === 'tale_complete')).toHaveLength(1);

    // Done closes the reader back to the list — still read exactly once.
    act(() => btn('Done').click());
    expect(quizEl()).toBeNull();
    expect(readIds()).toEqual([STORY.id]);
  });

  it('Skip finishes the tale as before, and a retake never double-marks or un-marks', () => {
    mountReader();
    act(() => container.querySelector('[data-testid="tale-quiz-skip"]').click());
    expect(quizEl()).toBeNull();
    expect(readIds()).toEqual([STORY.id]);
    expect(btn('Read')).toBeTruthy(); // the existing read state

    act(() => btn('Answer the questions').click());
    expect(quizEl()).toBeTruthy();
    act(() => container.querySelector('[data-testid="tale-quiz-skip"]').click());
    expect(readIds()).toEqual([STORY.id]);
    expect(logEvent.mock.calls.filter((c) => c[0] === 'tale_complete')).toHaveLength(1);
  });

  it('answers with 1–4 and continues with Enter, ahead of the app-shell tab keys', () => {
    const shell = vi.fn();
    window.addEventListener('keydown', shell);
    try {
      mountReader();
      const expected = quizForStory(STORY, 0);
      key('2');
      expect(shell).not.toHaveBeenCalled();
      expect(container.querySelector('.mn-tale-quiz-opt[aria-pressed="true"]').textContent).toBe(expected[0].options[1]);
      // Enter on a non-button focus target advances.
      act(() => { document.activeElement?.blur?.(); });
      key('Enter');
      expect(container.querySelector('.mn-tale-quiz-count').textContent).toContain('2 of 2');
      key(String(expected[1].answerIndex + 1));
      expect(container.querySelector('.mn-tale-quiz-feedback').textContent).toBe('Right');
      act(() => { document.activeElement?.blur?.(); });
      key('Enter');
      expect(container.querySelector('[data-testid="tale-quiz-done"]')).toBeTruthy();
      expect(readIds()).toEqual([STORY.id]);
    } finally {
      window.removeEventListener('keydown', shell);
    }
  });
});
