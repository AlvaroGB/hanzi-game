// Pure helpers for the Writing drill (WritingCard.jsx): what the front asks for,
// whether this device writes by touch, and how a finished hanzi-writer quiz grades.
import { splitPinyinSyllables } from './pinyinTone.js';

/** hanzi-writer shows its own stroke hint after this many misses on ONE stroke. */
export const WRITING_QUIZ_HINT_AFTER = 3;
/** Give up waiting for the stroke data after this long and self-grade instead. */
export const WRITING_DATA_TIMEOUT_MS = 8000;

/**
 * Grade a finished writing quiz. 0 mistakes = good; 1–3 = hard; a hint (the
 * learner asked to be shown, or hanzi-writer hinted after repeated misses on a
 * stroke) or 4+ mistakes = again.
 * @param {{ mistakes?: number, hinted?: boolean }} r
 * @returns {'good'|'hard'|'again'}
 */
export function gradeWritingQuiz({ mistakes = 0, hinted = false } = {}) {
  if (hinted) return 'again';
  const n = Math.max(0, Number(mistakes) || 0);
  if (n >= 4) return 'again';
  if (n >= 1) return 'hard';
  return 'good';
}

/**
 * Does this device write with a finger/stylus? Primary pointer coarse = phone /
 * tablet. Read at call time (not module load) so tests and resizes see the truth.
 */
export function prefersTouchQuiz() {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)')?.matches;
  } catch {
    return false;
  }
}

/**
 * What the front asks for: the traced glyph (first character), its own syllable,
 * and whether it sits inside a longer word. Pure; never shows the glyph itself.
 */
export function writingPrompt(word) {
  const chars = [...(word?.hanzi || '')];
  const syllables = splitPinyinSyllables(word?.pinyin || '');
  return {
    char: chars[0] || '',
    syllable: chars.length > 1 ? (syllables[0] || '') : (word?.pinyin || ''),
    isMultiChar: chars.length > 1,
  };
}

// One calm line for the quiz result. English keys; t() supplies the Spanish.
export function writingQuizFeedback({ mistakes = 0, hinted = false } = {}) {
  const grade = gradeWritingQuiz({ mistakes, hinted });
  if (hinted) return { grade, key: 'You needed a hint — it comes back soon', vars: {} };
  if (grade === 'good') return { grade, key: 'Clean — no slips', vars: {} };
  if (mistakes === 1) return { grade, key: '1 slip — nearly there', vars: {} };
  if (grade === 'hard') return { grade, key: '{n} slips — nearly there', vars: { n: mistakes } };
  return { grade, key: '{n} slips — it comes back soon', vars: { n: mistakes } };
}
