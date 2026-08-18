import { beforeEach, describe, expect, it } from 'vitest';
import {
  grammarIdForWord,
  linkedHskGrammarIds,
  rateGrammarEvidence,
  isGrammarWordDue,
  countDueGrammarPatterns,
  softRateSkill,
  creditGymPhonetics,
  recordStudyEarElements,
  creditManualCharWriting,
  grammarRuleStrength,
  creditSecondarySkills,
  creditNotebookRound,
  creditSentenceDiscovery,
  isGrammarRuleUnlocked,
  featuredPatternIdsForRule,
  GRAMMAR_MASTERY_EARLY_SLACK,
  GRAMMAR_MASTERY_REPS,
} from './learnerTruth.js';
import { creditMockExamEvidence } from './examTruth.js';
import { loadGrammarSrs, updateGrammarCard } from '../systems/GrammarSrs.js';
import { elementStatus } from './phoneticsLedger.js';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { getDailyWordProgress } from '../utils/streak.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { getDrill } from './drills.js';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
  };
};

describe('learnerTruth bridges', () => {
  beforeEach(() => {
    globalThis.localStorage = createStorage();
  });

  it('maps particle/prep words to GrammarSrs ids', () => {
    expect(grammarIdForWord({ hanzi: '吗' })).toBe('hsk_yes_no_ma');
    expect(grammarIdForWord({ hanzi: '在' })).toBe('hsk_zai_location');
    expect(grammarIdForWord({ _grammarSrsId: 'hsk_svo_order' })).toBe('hsk_svo_order');
    expect(grammarIdForWord({ hanzi: '书' })).toBe(null);
  });

  it('links HSK topic rules that feature a particle in title/pattern', () => {
    const ids = linkedHskGrammarIds('吗');
    expect(ids.some((id) => id.startsWith('hsk_'))).toBe(true);
  });

  it('rateGrammarEvidence writes GrammarSrs for the particle', () => {
    rateGrammarEvidence({ hanzi: '吗', id: 'ma' }, 'good');
    const map = loadGrammarSrs();
    expect(map.hsk_yes_no_ma?.repetitions).toBeGreaterThan(0);
    expect(map.hsk_yes_no_ma?.lastSeen).toBeTruthy();
  });

  it('counts successful synthetic grammar cards toward today when Study opts in', () => {
    rateGrammarEvidence({ _grammarSynthetic: true, _grammarSrsId: 'hsk_svo_order' }, 'good', {
      countDailyCard: true,
    });

    expect(getDailyWordProgress().count).toBe(1);
  });

  it('counts failed synthetic grammar cards as finished cards too', () => {
    rateGrammarEvidence({ _grammarSynthetic: true, _grammarSrsId: 'hsk_svo_order' }, 'again', {
      countDailyCard: true,
    });

    expect(getDailyWordProgress().count).toBe(1);
  });

  it('keeps plain grammar evidence writes out of the daily counter by default', () => {
    rateGrammarEvidence({ _grammarSynthetic: true, _grammarSrsId: 'hsk_svo_order' }, 'good');

    expect(getDailyWordProgress().count).toBe(0);
  });

  it('isGrammarWordDue is false until practiced, then true when overdue', () => {
    expect(isGrammarWordDue({ hanzi: '吗' })).toBe(false);
    updateGrammarCard('hsk_yes_no_ma', 4);
    const map = loadGrammarSrs();
    // Force overdue
    map.hsk_yes_no_ma.nextReview = Date.now() - 1000;
    localStorage.setItem('hanzi_samurai_grammar_srs', JSON.stringify(map));
    expect(isGrammarWordDue({ hanzi: '吗' })).toBe(true);
  });

  it('countDueGrammarPatterns ignores never-seen patterns', () => {
    expect(countDueGrammarPatterns(9999)).toBe(0);
    updateGrammarCard('hsk_yes_no_ma', 4);
    const map = loadGrammarSrs();
    map.hsk_yes_no_ma.nextReview = Date.now() - 1000;
    localStorage.setItem('hanzi_samurai_grammar_srs', JSON.stringify(map));
    expect(countDueGrammarPatterns(9999)).toBeGreaterThanOrEqual(1);
  });

  it('grammarRuleStrength reflects practiced HSK pattern cards', () => {
    expect(grammarRuleStrength('yes-no-ma')).toBe(null);
    // Use a real linked id if we know one from 吗
    const linked = linkedHskGrammarIds('吗')[0];
    if (!linked) return;
    const ruleId = linked.replace(/^hsk_/, '');
    updateGrammarCard(linked, 4);
    expect(['learning', 'strong', 'due', 'seen']).toContain(grammarRuleStrength(ruleId));
  });

  it('creditGymPhonetics soft-rates phonetics without needing daily counters', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    expect(id).toBeTruthy();
    saveGame({ [id]: newMultiSrsEntry() }, defaultStats(), null);
    creditGymPhonetics(id, true);
    const save = loadGame();
    expect(save.srsMap[id].phonetics.repetitions).toBeGreaterThan(0);
  });

  it('recordStudyEarElements writes tone:* ledger windows', () => {
    recordStudyEarElements({ pinyin: 'mā' }, true);
    // Fresh element after one correct trial is learning/weak — not unknown.
    expect(elementStatus('tone:1')).not.toBe('unknown');
  });

  it('creditMockExamEvidence soft-rates section skills and confusions', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    const foil = Object.keys(VOCAB_BY_ID).find((k) => k !== id && VOCAB_BY_ID[k].hsk === 1);
    saveGame({ [id]: newMultiSrsEntry(), [foil]: newMultiSrsEntry() }, defaultStats(), null);
    const exam = {
      level: 1,
      seed: 1,
      sections: {
        reading: {
          items: [{
            id: 'reading-1',
            section: 'reading',
            type: 'pick-meaning',
            wordId: id,
            options: [
              { text: 'a', correct: true, wordId: id },
              { text: 'b', correct: false, wordId: foil },
            ],
          }],
        },
      },
    };
    // Wrong pick → again + confusedWith
    const result = creditMockExamEvidence(exam, { 'reading-1': exam.sections.reading.items[0].options[1] });
    expect(result.credited).toBe(1);
    const save = loadGame();
    expect(save.srsMap[id].reading.repetitions).toBeGreaterThanOrEqual(0);
    expect(save.srsMap[id].confusedWith?.[foil]).toBeGreaterThanOrEqual(1);
  });

  it('creditManualCharWriting does not discover a never-seen 1-char meaning', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => {
      const w = VOCAB_BY_ID[k];
      return w.hsk === 1 && w.hanzi?.length === 1;
    });
    expect(id).toBeTruthy();
    const char = VOCAB_BY_ID[id].hanzi;
    // Empty shelf — map tap must not invent a Meanings entry.
    saveGame({}, defaultStats(), null);
    const credited = creditManualCharWriting(char, { asLearned: false });
    expect(credited).toEqual([]);
    expect(loadGame()?.srsMap?.[id]).toBeFalsy();
  });

  it('creditManualCharWriting nudges writing on an already-discovered 1-char meaning', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => {
      const w = VOCAB_BY_ID[k];
      return w.hsk === 1 && w.hanzi?.length === 1;
    });
    expect(id).toBeTruthy();
    const char = VOCAB_BY_ID[id].hanzi;
    const prior = newMultiSrsEntry();
    prior.recall.lastSeen = Date.now() - 1000;
    saveGame({ [id]: prior }, defaultStats(), null);
    const credited = creditManualCharWriting(char, { asLearned: false });
    expect(credited).toContain(id);
    const save = loadGame();
    expect(save.srsMap[id].writing.lastSeen).toBeTruthy();
    expect(save.srsMap[id].recall.lastSeen).toBe(prior.recall.lastSeen);
  });

  it('softRateSkill updates a skill without throwing on empty save', () => {
    expect(() => softRateSkill('nope', 'reading', 'good')).not.toThrow();
  });

  it('creditSentenceDiscovery soft-rates reading only', () => {
    const ids = Object.keys(VOCAB_BY_ID).filter((k) => VOCAB_BY_ID[k].hsk === 1).slice(0, 2);
    expect(ids.length).toBe(2);
    const [a, b] = ids;
    saveGame({ [a]: newMultiSrsEntry(), [b]: newMultiSrsEntry() }, defaultStats(), null);
    const summary = creditSentenceDiscovery([
      { wordId: a, correct: true },
      { wordId: b, correct: false },
    ]);
    expect(summary.understood).toBe(1);
    expect(summary.missed).toBe(1);
    const save = loadGame();
    expect(save.srsMap[a].reading.repetitions).toBeGreaterThan(0);
    expect(save.srsMap[b].reading.lastSeen).toBeTruthy();
  });

  it('creditNotebookRound writes writing + soft reading on correct taps', () => {
    const ids = Object.keys(VOCAB_BY_ID).filter((k) => {
      const w = VOCAB_BY_ID[k];
      return w.hsk === 1 && w.hanzi?.length === 1;
    });
    expect(ids.length).toBeGreaterThanOrEqual(2);
    const [a, b] = ids;
    saveGame({ [a]: newMultiSrsEntry(), [b]: newMultiSrsEntry() }, defaultStats(), null);
    const summary = creditNotebookRound([
      { item: { text: VOCAB_BY_ID[a].hanzi, wordId: a, level: 'char' }, correct: true },
      { item: { text: VOCAB_BY_ID[b].hanzi, wordId: b, level: 'char' }, correct: false },
    ]);
    expect(summary).toEqual({ writing: 1, reading: 1, missed: 1 });
    const save = loadGame();
    expect(save.srsMap[a].writing.repetitions).toBeGreaterThan(0);
    expect(save.srsMap[a].reading.repetitions).toBeGreaterThan(0);
    // Miss schedules writing again without bumping reading.
    expect(save.srsMap[b].writing.lastSeen).toBeTruthy();
    expect(save.srsMap[b].reading.repetitions || 0).toBe(0);
  });

  it('creditNotebookRound grades by wordId when present', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => {
      const w = VOCAB_BY_ID[k];
      return w.hsk === 1 && (w.hanzi?.length || 0) >= 2;
    });
    expect(id).toBeTruthy();
    saveGame({ [id]: newMultiSrsEntry() }, defaultStats(), null);
    const summary = creditNotebookRound([
      { item: { text: VOCAB_BY_ID[id].hanzi, wordId: id, level: 'word' }, correct: true },
    ]);
    expect(summary.writing).toBe(1);
    expect(summary.reading).toBe(1);
    expect(loadGame().srsMap[id].writing.lastSeen).toBeTruthy();
  });

  it('creditSecondarySkills soft-rates skills[1..] for multi-skill modes', () => {
    const drill = getDrill('dictation');
    expect(drill.skills[0]).toBe('listening');
    expect(drill.skills).toContain('writing');
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    saveGame({ [id]: newMultiSrsEntry() }, defaultStats(), null);
    const credited = creditSecondarySkills(id, 'dictation', 'good');
    expect(credited).toContain('writing');
    expect(credited).not.toContain('listening');
    const save = loadGame();
    expect(save.srsMap[id].writing.repetitions).toBeGreaterThan(0);
  });

  it('creditSecondarySkills is a no-op for single-skill modes', () => {
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    saveGame({ [id]: newMultiSrsEntry() }, defaultStats(), null);
    expect(creditSecondarySkills(id, 'recall', 'good')).toEqual([]);
  });

  it('isGrammarRuleUnlocked opens by word count or early mastery within slack', () => {
    const rule = HSK_GRAMMAR.find((r) => (r.wordsRequired || 0) > 10 && featuredPatternIdsForRule(r).length > 0)
      || HSK_GRAMMAR.find((r) => (r.title || '').includes('吗'));
    expect(rule).toBeTruthy();
    const need = rule.wordsRequired || 0;
    expect(isGrammarRuleUnlocked(rule, need)).toBe(true);
    expect(isGrammarRuleUnlocked(rule, Math.max(0, need - GRAMMAR_MASTERY_EARLY_SLACK - 1))).toBe(false);

    const featured = featuredPatternIdsForRule(rule);
    if (featured.length === 0) return;
    // Practice featured patterns to mastery threshold
    for (const fid of featured) {
      for (let i = 0; i < GRAMMAR_MASTERY_REPS; i++) updateGrammarCard(fid, 4);
    }
    const early = Math.max(0, need - Math.min(GRAMMAR_MASTERY_EARLY_SLACK, need));
    expect(isGrammarRuleUnlocked(rule, early)).toBe(true);
  });

  it('isGrammarRuleUnlocked stays locked outside selected HSK levels', () => {
    const hsk2 = HSK_GRAMMAR.find((r) => Number(r.hsk) === 2);
    expect(hsk2).toBeTruthy();
    const need = hsk2.wordsRequired || 0;
    expect(isGrammarRuleUnlocked(hsk2, Math.max(need, 9999))).toBe(true);
    expect(isGrammarRuleUnlocked(hsk2, Math.max(need, 9999), [1])).toBe(false);
    expect(isGrammarRuleUnlocked(hsk2, Math.max(need, 9999), [1, 2])).toBe(true);

    const hsk1 = HSK_GRAMMAR.find((r) => Number(r.hsk) === 1 && (r.wordsRequired || 0) === 0);
    expect(hsk1).toBeTruthy();
    expect(isGrammarRuleUnlocked(hsk1, 0, [1])).toBe(true);
    expect(isGrammarRuleUnlocked(hsk1, 0, [2])).toBe(false);
  });
});

describe('mergeGrammarSrs via progressSideStores', () => {
  it('keeps richer grammar cards across devices', async () => {
    const { mergeSideProgress } = await import('../utils/progressSideStores.js');
    const m = mergeSideProgress(
      { grammarSrs: { particle_吗: { repetitions: 1, lastSeen: 10, nextReview: 100, easeFactor: 2.5, interval: 1 } } },
      { grammarSrs: { particle_吗: { repetitions: 4, lastSeen: 50, nextReview: 200, easeFactor: 2.6, interval: 6 } } },
    );
    expect(m.grammarSrs.particle_吗.repetitions).toBe(4);
  });
});
