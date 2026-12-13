/* @vitest-environment jsdom */
// previewComebackDays must equal what rateWord would schedule. The in-card
// "Comes back in N days" line was removed (owner request); Results still uses
// the session-level line (sessionComeback.js).
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({ speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: async () => false, SLOW_RATE: 0.6 }));

const { previewComebackDays, comebackCaption, comebackLine, ComebackContext } = await import('./comeback.js');
const { updateSrsSkill, newMultiSrsEntry } = await import('../utils/srs.js');
const { RATING_QUALITY } = await import('./data.js');
const { default: MeetCheckCard } = await import('./MeetCheckCard.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;

const DAY = 86400000;
function entryWith(skill, track) {
  return { ...newMultiSrsEntry(), introduced: true, [skill]: { ...newMultiSrsEntry()[skill], ...track } };
}

describe('previewComebackDays matches the real scheduler (read-only)', () => {
  const cases = [
    ['fresh recall', null, 'recall'],
    ['rep 1 reading', entryWith('reading', { repetitions: 1, interval: 2, easeFactor: 2.7, nextReview: Date.now() - DAY }), 'reading'],
    ['mature listening', entryWith('listening', { repetitions: 5, interval: 20, easeFactor: 2.3, nextReview: Date.now() - DAY }), 'listening'],
    ['writing low ease', entryWith('writing', { repetitions: 3, interval: 4, easeFactor: 1.2, nextReview: Date.now() - DAY }), 'writing'],
  ];
  for (const [name, entry, skill] of cases) {
    it(name, () => {
      for (const key of ['again', 'hard', 'good', 'easy']) {
        const real = updateSrsSkill(entry, skill, RATING_QUALITY[key])[skill].interval;
        expect(previewComebackDays(entry, skill, key)).toBe(real);
      }
    });
  }
  it('matches for all four ratings on every skill over a grid of states', () => {
    const skills = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
    const tracks = [
      null,
      { repetitions: 1, interval: 1 },
      { repetitions: 2, interval: 3, easeFactor: 2.5 },
      { repetitions: 4, interval: 12, easeFactor: 1.3 },
      { repetitions: 8, interval: 120, easeFactor: 2.8 },
      { repetitions: 10, interval: 365, easeFactor: 2.5 },
    ];
    for (const skill of skills) {
      for (const track of tracks) {
        const entry = track ? entryWith(skill, { ...track, nextReview: Date.now() - DAY }) : null;
        for (const key of ['again', 'hard', 'good', 'easy']) {
          const real = updateSrsSkill(entry, skill, RATING_QUALITY[key])[skill].interval;
          expect(previewComebackDays(entry, skill, key), `${skill} ${JSON.stringify(track)} ${key}`).toBe(real);
        }
      }
    }
    // 'recognition' alias previews the reading track
    expect(previewComebackDays(null, 'recognition', 'easy')).toBe(updateSrsSkill(null, 'reading', 5).reading.interval);
  });
  it('does not mutate the entry', () => {
    const e = entryWith('recall', { repetitions: 2, interval: 3, easeFactor: 2.5 });
    const before = JSON.stringify(e);
    previewComebackDays(e, 'recall', 'easy');
    expect(JSON.stringify(e)).toBe(before);
  });
});

describe('copy', () => {
  it('captions and lines', () => {
    expect(comebackCaption(0).key).toBe('today');
    expect(comebackCaption(1).key).toBe('tomorrow');
    expect(comebackCaption(3)).toEqual({ key: '{n} days', vars: { n: 3 } });
    expect(comebackCaption(90)).toEqual({ key: '{n} months', vars: { n: 3 } });
    expect(comebackLine(3).key).toBe('Comes back in {n} days');
    expect(comebackLine(0, { gentle: true }).key).toBe('Comes back next session');
  });
});

describe('answered cards carry no comeback line', () => {
  let host; let root;
  afterEach(() => { act(() => root?.unmount()); host?.remove(); });
  it('a picked quick check shows Continue without a "Comes back" line', async () => {
    const word = vocabAll.find((v) => v.id === '朋友');
    const ctx = { entry: undefined, skill: 'recall', mode: 'meet-check', report: () => {}, result: () => true };
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<ComebackContext.Provider value={ctx}><MeetCheckCard word={word} onDone={() => {}} /></ComebackContext.Provider>); });
    const btn = [...host.querySelectorAll('.mn-opt')].find((b) => b.textContent.trim() === word.english);
    await act(async () => { btn.click(); });
    expect(host.querySelector('[data-comeback]')).toBeNull();
    expect(host.textContent).not.toMatch(/Comes back/);
  });
});
