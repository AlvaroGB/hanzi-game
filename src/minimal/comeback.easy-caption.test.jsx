/* @vitest-environment jsdom */
// Regression: Easy showed the same caption as Got it ("8 days" / "8 days")
// because Study compared two fresh caption objects with ===. Render the four
// rating captions the way Study does and require Easy's text never to repeat
// Got it's.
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
    let sawSameDays = false;
    for (const entry of cases) {
      if (previewComebackDays(entry, 'recall', 'easy') === previewComebackDays(entry, 'recall', 'good')) sawSameDays = true;
      container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      act(() => root.render(<Captions entry={entry} skill="recall" />));
      const good = container.querySelector('[data-cap="good"]').textContent;
      const easy = container.querySelector('[data-cap="easy"]').textContent;
      expect(good).not.toBe('');
      expect(easy).not.toBe(good);
      act(() => root.unmount());
      container.remove(); container = null;
    }
    // The fixture must exercise the collision the bug was about.
    expect(sawSameDays).toBe(true);
  });
});
