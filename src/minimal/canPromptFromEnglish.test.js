import { describe, expect, it } from 'vitest';
import {
  canPromptFromEnglish, canRenderStudyMode, L1_PRODUCE_STUDY_MODES, primaryGloss,
} from './Study.jsx';

describe('primaryGloss', () => {
  it('keeps the interior of a pure parenthetical gloss', () => {
    // Look-alikes used to split on "(" and show Which character means ""?
    expect(primaryGloss('(plural marker)')).toBe('plural marker');
    expect(primaryGloss('(past tense)')).toBe('past tense');
  });

  it('takes the first sense and strips a trailing aside', () => {
    expect(primaryGloss('door')).toBe('door');
    expect(primaryGloss('to go, leave')).toBe('to go');
    expect(primaryGloss('to play (ball)')).toBe('to play');
  });

  it('returns empty for blank input', () => {
    expect(primaryGloss('')).toBe('');
    expect(primaryGloss(null)).toBe('');
  });
});

describe('canPromptFromEnglish', () => {
  it('accepts ordinary content words', () => {
    expect(canPromptFromEnglish({ english: 'to hit', type: 'verb' })).toBe(true);
    expect(canPromptFromEnglish({ english: 'friend', type: 'noun' })).toBe(true);
    expect(canPromptFromEnglish({ english: 'to play (ball)', type: 'verb' })).toBe(true);
    expect(canPromptFromEnglish({ english: 'and you?', type: 'phrase' })).toBe(true);
  });

  it('rejects measure words and particles by type', () => {
    expect(canPromptFromEnglish({ english: 'measure word for books', type: 'measure word', hanzi: '本' })).toBe(false);
    expect(canPromptFromEnglish({ english: 'question particle', type: 'particle', hanzi: '吗' })).toBe(false);
    // Even a short gloss is unusable when the type is meta.
    expect(canPromptFromEnglish({ english: 'yuan', type: 'measure word', hanzi: '元' })).toBe(false);
  });

  it('rejects meta glosses even when type is content-ish', () => {
    expect(canPromptFromEnglish({ english: 'noun suffix', type: 'noun', hanzi: '子' })).toBe(false);
    expect(canPromptFromEnglish({ english: '(ordinal prefix)', type: 'number', hanzi: '第' })).toBe(false);
    expect(canPromptFromEnglish({ english: '(past tense)', type: 'particle', hanzi: '了' })).toBe(false);
    expect(canPromptFromEnglish({ english: 'measure word for animals', type: 'noun', hanzi: '只' })).toBe(false);
    expect(canPromptFromEnglish({ english: 'easy to (prefix)', type: 'adverb', hanzi: '好' })).toBe(false);
  });

  it('rejects empty / missing English', () => {
    expect(canPromptFromEnglish({ english: '', type: 'noun' })).toBe(false);
    expect(canPromptFromEnglish({ type: 'noun' })).toBe(false);
    expect(canPromptFromEnglish(null)).toBe(false);
  });
});

describe('L1 produce modes honour the gate', () => {
  const meta = { id: '本', hanzi: '本', english: 'measure word for books', type: 'measure word' };
  const ok = { id: '朋友', hanzi: '朋友', english: 'friend', type: 'noun' };

  it('blocks every L1→Chinese study mode for meta glosses', () => {
    for (const mode of L1_PRODUCE_STUDY_MODES) {
      expect(canRenderStudyMode(meta, mode), mode).toBe(false);
    }
  });

  it('still allows recognition / measure-word style drills for those words', () => {
    // Hanzi→meaning recall is fine — the gloss is the answer, not the prompt.
    expect(canRenderStudyMode(meta, 'recall')).toBe(true);
  });

  it('allows L1 modes for speakable cues (assemble needs multi-char)', () => {
    expect(canRenderStudyMode(ok, 'production')).toBe(true);
    expect(canRenderStudyMode(ok, 'recall-produce')).toBe(true);
    expect(canRenderStudyMode(ok, 'assemble-word')).toBe(true);
  });
});
