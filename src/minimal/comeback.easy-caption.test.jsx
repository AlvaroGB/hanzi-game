/* @vitest-environment jsdom */
// Regression: Easy showed the same caption as Got it ("8 days" / "8 days").
// The scheduler now always puts Easy further out than Got it (srs.js
// successInterval), so Easy's caption is shown and differs on every fixture;
// ratingCaption's hide-if-equal stays only as a guard.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import { ratingCaption, previewComebackDays } from './comeback.js';
import { newMultiSrsEntry } from '../utils/srs.js';

const DAY = 86400000;
const entryWith = (skill, track) => ({ ...newMultiSrsEntry(), introduced: true, [skill]: { ...newMultiSrsEntry()[skill], ...track } });
const fmt = (cap) => (cap ? cap.key.replace('{n}', cap.vars.n) : '');

function Captions({ entry, skill }) {
  return (
    <div>
      {['again', 'hard', 'good', 'easy'].map((k) => (
        <span key={k} data-cap={k}>{fmt(ratingCaption(entry, skill, k))}</span>
      ))}
    </div>
  );
}

let container;
afterEach(() => { if (container) { container.remove(); container = null; } });

describe('rating captions', () => {
  const cases = [
    null,
    entryWith('recall', { repetitions: 3, interval: 3, easeFactor: 2.5, nextReview: Date.now() - DAY }),
    entryWith('recall', { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: Date.now() - DAY }),
    entryWith('recall', { repetitions: 6, interval: 40, easeFactor: 2.6, nextReview: Date.now() - DAY }),
  ];
  it('never shows the same caption on Easy and Got it', () => {
    for (const entry of cases) {
      expect(previewComebackDays(entry, 'recall', 'easy')).toBeGreaterThan(previewComebackDays(entry, 'recall', 'good'));
      container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      act(() => root.render(<Captions entry={entry} skill="recall" />));
      const good = container.querySelector('[data-cap="good"]').textContent;
      const easy = container.querySelector('[data-cap="easy"]').textContent;
      expect(good).not.toBe('');
      expect(easy).not.toBe('');
      expect(easy).not.toBe(good);
      act(() => root.unmount());
      container.remove(); container = null;
    }
  });
});
