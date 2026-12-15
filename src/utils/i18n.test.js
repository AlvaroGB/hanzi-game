import { describe, expect, it } from 'vitest';
// `../hsk-vocabulary.json` is a frozen one-time TSV import snapshot (see
// scripts/convert-hsk-vocab.mjs) — nothing at runtime reads it, the app loads
// vocab from src/data/vocab-hsk{1,2,3}.json via constants/vocabData.js. This
// suite used to import the stale snapshot, so its "no slash glosses" check was
// silently validating data nobody ships; a real compliance regression in the
// live vocab could pass here while shipping broken glosses. Use the live
// ALL_VOCAB the app (and every other content test) actually reads.
import { ensureHskLevels, ALL_VOCAB } from '../constants/vocabData.js';
import { getWordTranslation, getSentenceTranslation } from './i18n.js';

await ensureHskLevels([1, 2, 3]);
const vocab = ALL_VOCAB;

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

describe('Spanish UI strings for previously untranslated copy', () => {
  it.each([
    ['Show all characters', 'Mostrar todos los caracteres'],
    ['Next word', 'Siguiente palabra'],
    ['Clear marks', 'Borrar marcas'],
  ])('translates %s', async (key, es) => {
    const { t } = await import('./i18n.js');
    expect(t('spanish', key)).toBe(es);
  });

  it('interpolates pin labels', async () => {
    const { t } = await import('./i18n.js');
    expect(t('spanish', 'Pin {drill}', { drill: 'Smart Mix' })).toBe('Fijar Smart Mix');
  });
});
