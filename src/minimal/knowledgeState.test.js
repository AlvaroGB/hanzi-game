import { describe, expect, it } from 'vitest';
import {
  MASTERY_MIN_SPAN_MS,
  backfillKnowledgeEvidence,
  isMeaningLearned,
  isMeaningMastered,
  meaningKnowledgeState,
  mergeKnowledgeEvidence,
  recordMeaningProof,
} from './knowledgeState.js';

const DAY = 24 * 60 * 60 * 1000;
const baseCard = () => ({
  recall: { repetitions: 3, interval: 7 },
  reading: { repetitions: 3, interval: 7 },
  listening: { repetitions: 3, interval: 7 },
  production: { repetitions: 3, interval: 7 },
});

function prove(card, skill, at, count = 2) {
  let next = card;
  for (let index = 0; index < count; index += 1) next = recordMeaningProof(next, skill, 4, at + index);
  return next;
}

describe('knowledge model v2', () => {
  it('awards at most one direct proof track for each assessed response', () => {
    const card = recordMeaningProof(baseCard(), 'recall', 4, 100);
    expect(Object.keys(card.knowledgeEvidence.skills)).toEqual(['recall']);
    expect(isMeaningLearned(card)).toBe(false);
  });

  it('requires two reliable direct samples in three different semantic skills', () => {
    let card = baseCard();
    card = prove(card, 'recall', 100);
    card = prove(card, 'reading', 200);
    expect(isMeaningLearned(card)).toBe(false);
    card = prove(card, 'listening', 300);
    expect(isMeaningLearned(card)).toBe(true);
    expect(meaningKnowledgeState(card).level).toBe('learned');
  });

  it('keeps Learned after a lapse and adds Refresh instead', () => {
    let card = baseCard();
    for (const [index, skill] of ['recall', 'reading', 'listening'].entries()) card = prove(card, skill, 100 + index * 10);
    card = recordMeaningProof(card, 'recall', 1, 1000);
    const state = meaningKnowledgeState(card);
    expect(state.level).toBe('learned');
    expect(state.review).toBe('refresh');
  });

  it('requires spaced SRS evidence for current Mastered and records the permanent achievement', () => {
    let card = baseCard();
    card = prove(card, 'recall', 100, 2);
    card = prove(card, 'reading', 100, 2);
    card = prove(card, 'listening', 100, 2);
    card = recordMeaningProof(card, 'recall', 4, 100 + MASTERY_MIN_SPAN_MS);
    card = recordMeaningProof(card, 'reading', 4, 100 + MASTERY_MIN_SPAN_MS);
    expect(isMeaningMastered(card)).toBe(true);
    expect(card.knowledgeEvidence.everMasteredAt).toBeTruthy();
  });

  it('backfills historic mastered records without erasing them and merges proof additively', () => {
    const historic = { recall: { repetitions: 7 }, reading: { repetitions: 7 }, listening: { repetitions: 7 } };
    const migrated = backfillKnowledgeEvidence(historic, 123);
    expect(isMeaningLearned(migrated)).toBe(true);
    expect(migrated.knowledgeEvidence.everMasteredAt).toBe(123);

    const left = prove(baseCard(), 'recall', 1);
    const right = prove(baseCard(), 'reading', 2);
    const merged = mergeKnowledgeEvidence(left.knowledgeEvidence, right.knowledgeEvidence);
    expect(Object.keys(merged.skills).sort()).toEqual(['reading', 'recall']);
  });
});
