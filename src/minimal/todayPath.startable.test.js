// Guard: Today's path must never offer a step whose drill would refuse to start.
import { describe, it, expect, beforeEach } from 'vitest';
import { buildTodayPathSteps, getTodayPathSteps, isPathStepStartable, resolveStudyPathContinue } from './todayPath.js';
import { canStartStudyDrill } from './drillContentReady.js';
import { CHAR_LIST } from '../constants/charFrequency.js';
import { pickCharFrontierWords } from './charFrontier.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

const NOW = Date.now();
function card(extra = {}) {
  return { introduced: true, everCorrect: true, lastSeen: NOW, recall: { repetitions: 3, lastSeen: NOW, interval: 5, dueAt: NOW + 1e9 }, ...extra };
}
/** srsMap where every single-char frontier meaning has been met. */
function allCharsMet() {
  const m = {};
  for (const c of CHAR_LIST) for (const id of c.singleIds || []) if (VOCAB_BY_ID[id]) m[id] = card();
  return m;
}
function firstN(n) {
  const m = {};
  Object.keys(VOCAB_BY_ID).slice(0, n).forEach((id) => { m[id] = card(); });
  return m;
}

const STATES = {
  fresh: { srsMap: {}, itemsStudied: 0 },
  fewMeanings: { srsMap: firstN(9), itemsStudied: 9 },
  twentyOne: { srsMap: firstN(24), itemsStudied: 24 },
  pileFullFrontierEmpty: { srsMap: allCharsMet(), itemsStudied: 400 },
  allDone: { srsMap: { ...allCharsMet(), ...firstN(300) }, itemsStudied: 600 },
};

function startable(step, snapshot) {
  const opts = step.launch?.opts || {};
  const id = opts.drill || opts.focusDrill;
  if (step.launch?.kind !== 'study') return true;
  if (opts.refreshOnly) return isPathStepStartable(step, { srsMap: snapshot.srsMap, hskLevels: [1, 2, 3], snapshot });
  return !id || canStartStudyDrill(id, snapshot.srsMap, [1, 2, 3]);
}

describe("Today's path only offers startable steps", () => {
  beforeEach(() => { localStorage.clear(); });

  for (const [name, s] of Object.entries(STATES)) {
    for (const seed of [20260101, 20260102, 20260103, 20260104]) {
      it(`${name} (seed ${seed}): every built step can start`, () => {
        const snapshot = { ...s, studiedEverCount: s.itemsStudied, hsk: [1, 2, 3] };
        for (const step of buildTodayPathSteps({ snapshot, daySeed: seed })) {
          expect(startable(step, snapshot), `${step.key} ${JSON.stringify(step.launch)}`).toBe(true);
        }
      });
    }
  }

  it('unblocks an already-frozen plan holding Next characters with no frontier', () => {
    const snapshot = { ...STATES.pileFullFrontierEmpty, studiedEverCount: 400, hsk: [1, 2, 3] };
    // Premise: no frontier glyph left, so the launcher refuses Next characters.
    expect(pickCharFrontierWords(snapshot.srsMap, { limit: 1 })).toHaveLength(0);
    expect(canStartStudyDrill('char-discover', snapshot.srsMap, [1, 2, 3])).toBe(false);
    const frozen = [
      { key: 'smart-mix', title: 'Smart Mix', launch: { kind: 'daily' } },
      { key: 'vocab-more', title: 'Word practice', launch: { kind: 'study', opts: { wordPractice: true } } },
      { key: 'characters-today', title: 'Next characters', launch: { kind: 'study', opts: { focusDrill: 'char-discover' } } },
      { key: 'drill-recall', title: 'Recall word', launch: { kind: 'study', opts: { drill: 'recall' } } },
    ];
    const d = new Date();
    const k = `hanzi_today_path_plan_v14_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem(k, JSON.stringify(frozen));
    const steps = getTodayPathSteps({ snapshot });
    expect(steps).toHaveLength(4);
    expect(steps.map((x) => x.key)).not.toContain('characters-today');
    expect(steps[0].key).toBe('smart-mix');
    expect(steps[1].key).toBe('vocab-more');
    for (const step of steps) expect(startable(step, snapshot)).toBe(true);
    // Persisted, and Results "Continue" after Word practice lands on a startable step.
    const cont = resolveStudyPathContinue({ pathEarned: true, focusDrill: null, pathKeyOverride: 'vocab-more', snapshot, pathDone: new Set(['smart-mix']) });
    expect(cont.action.step.key).toBe(steps[2].key);
    expect(startable(cont.action.step, snapshot)).toBe(true);
  });

  it('keeps finished steps ticked even if they would not start now', () => {
    const snapshot = { ...STATES.pileFullFrontierEmpty, studiedEverCount: 400, hsk: [1, 2, 3] };
    const done = { key: 'characters-today', title: 'Next characters', launch: { kind: 'study', opts: { focusDrill: 'char-discover' } } };
    const d = new Date();
    const k = `hanzi_today_path_plan_v14_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem(k, JSON.stringify([{ key: 'smart-mix', title: 'Smart Mix', launch: { kind: 'daily' } }, done]));
    localStorage.setItem(`hanzi_path_done_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, JSON.stringify(['characters-today']));
    expect(getTodayPathSteps({ snapshot }).map((x) => x.key)).toContain('characters-today');
  });
});
