// Mock-exam → skill truth. Kept OUT of learnerTruth.js on purpose: mockExam.js
// pulls the large measureWords corpus, and learnerTruth is imported from Home /
// Today / Tone Gym. Loading that chunk on every Sounds or Today visit was
// crashing (or OOMing) production clients.

import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { gradeItem, allItems } from './mockExam.js';
import { softRateSkill } from './learnerTruth.js';

const EXAM_SECTION_SKILL = {
  listening: 'listening',
  reading: 'reading',
  writing: 'writing',
};

const EXAM_CREDIT_CAP = 24;

/**
 * After a finished mock exam, soft-rate each answered item's anchor word.
 * Wrong MC with a foil wordId grows confusedWith. Returns the count of answered
 * exam items that carried valid skill evidence; callers can count those as daily
 * cards for deliberate mock-exam sittings.
 */
export function creditMockExamEvidence(exam, responses = {}) {
  if (!exam?.sections) return { credited: 0 };
  let credited = 0;
  for (const item of allItems(exam)) {
    if (credited >= EXAM_CREDIT_CAP) break;
    const response = responses[item.id];
    if (response == null) continue; // unanswered — no evidence either way
    const ok = gradeItem(item, response);
    const skill = EXAM_SECTION_SKILL[item.section] || 'reading';
    const wordId = item.wordId;
    if (!wordId || !VOCAB_BY_ID[wordId]) continue;

    const options = {};
    if (!ok && Array.isArray(item.options)) {
      const opts = item.options;
      const idx = (response && typeof response === 'object')
        ? opts.indexOf(response)
        : response;
      const picked = opts[idx];
      const foilId = picked?.wordId;
      if (foilId && foilId !== wordId) options.confusedWithId = foilId;
    }

    softRateSkill(wordId, skill, ok ? 'good' : 'again', options);
    credited += 1;
  }
  return { credited };
}
