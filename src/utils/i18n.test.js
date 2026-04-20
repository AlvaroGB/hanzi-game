import { describe, expect, it } from 'vitest';
import vocab from '../hsk-vocabulary.json';
import { getWordTranslation, getSentenceTranslation } from './i18n.js';

describe('translation compliance', () => {
  it('uses a Spanish gloss for 那 that matches its example-sentence usage', () => {
    const word = vocab.find((entry) => entry.id === '那');
    const sentence = {
      zh: '那个人。',
      spanish: 'Esa persona.',
    };

    expect(getWordTranslation(word, 'spanish')).toBe('esa');
    expect(getSentenceTranslation(sentence, 'spanish', word)).toBe('Esa persona.');
  });

  it('keeps 北京 aligned with the localized sentence translation', () => {
    const word = vocab.find((entry) => entry.id === '北京');
    const sentence = {
      zh: '我在北京。',
      spanish: 'Estoy en Pekín.',
    };

    expect(getWordTranslation(word, 'spanish')).toBe('Pekín');
    expect(getSentenceTranslation(sentence, 'spanish', word)).toBe('Estoy en Pekín.');
  });

  it('uses carácter chino consistently for 字', () => {
    const word = vocab.find((entry) => entry.id === '字');
    const sentence = {
      zh: '这个字很难。',
      spanish: 'Este carácter chino es difícil.',
    };

    expect(getWordTranslation(word, 'spanish')).toBe('carácter chino');
    expect(getSentenceTranslation(sentence, 'spanish', word)).toBe('Este carácter chino es difícil.');
  });

  it('does not leave slash glosses on word cards', () => {
    const offenders = vocab.filter((entry) => /[;,/]/.test(entry.displaySpanish || entry.spanish || ''));
    expect(offenders).toEqual([]);
  });
});
