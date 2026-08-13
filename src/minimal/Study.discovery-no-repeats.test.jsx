/* @vitest-environment jsdom */
// The Final trial must not replay a sentence the session already showed.
//
// buildSentenceDiscovery only ever deduped among its OWN picks (a local usedZh
// Set), so a word practised mid-session on a cloze / reading / in-context card
// could have that exact line resurface as the Smart Mix finale — the one card
// whose whole job is to feel like new Chinese.
//
// The fix is deterministic rather than tracked at runtime: every sentence-bearing
// card resolves its line through one pure, session-salted helper, and
// sessionShownSentenceZh walks the finished pool calling those SAME helpers with
// the same arguments the runner hands the cards. That only holds while the two
// stay in lock-step, which is what the first block below pins — if someone
// re-inlines a pick inside a card, or changes a `variety` tag on one side only,
// these tests fail rather than the bug silently coming back.
import { describe, expect, it } from 'vitest';

import {
  sessionShownSentenceZh,
  wordExampleSentence,
  readingSample,
  listenSentenceSample,
  clozeSample,
  speedReadingSample,
  sentenceBuilderSample,
} from './Study.jsx';
import { buildSentenceDiscovery } from './sentenceDiscovery.js';
import { rerollSentenceVariety } from '../utils/srs.js';
import sentences from '../example-sentences.json';
import vocabAll from '../hsk-vocabulary.json';

const withPool = (min) => vocabAll.filter(v => (sentences[v.id]?.length || 0) >= min);
const poolOf = (mode, words) => words.map(word => ({ word, mode }));

describe('sessionShownSentenceZh — resolves what each card actually showed', () => {
  // Each entry: the mode, and the helper the card of that mode renders from.
  // Keep this table in step with the render switch in Study.jsx.
  const MODES = [
    ['recall', (w, s) => wordExampleSentence(w, s)],
    ['recall-produce', (w, s) => wordExampleSentence(w, s)],
    ['listening', (w, s) => wordExampleSentence(w, s)],
    ['reading', (w, s) => readingSample(w, s)],
    ['listen-sentence', (w, s) => listenSentenceSample(w, s)],
    ['speed-reading', (w, s) => speedReadingSample(w, s)],
    ['cloze', (w, s) => clozeSample(w, s)],
    ['context', (w, s) => clozeSample(w, s)],
    ['sentence-builder', (w, s) => sentenceBuilderSample(w, s)?.sample],
  ];

  it.each(MODES)('mode %s reports the card’s own pick', (mode, cardPick) => {
    rerollSentenceVariety(7);
    const words = withPool(2).slice(0, 30);
    const studied = new Set(words.map(w => w.id));
    const shown = sessionShownSentenceZh(poolOf(mode, words), studied);

    let asserted = 0;
    for (const w of words) {
      const zh = cardPick(w, studied)?.zh;
      if (!zh) continue; // this word can't host this drill — nothing was shown
      expect(shown.has(zh)).toBe(true);
      asserted += 1;
    }
    expect(asserted).toBeGreaterThan(0); // guard: the fixture must exercise the mode
  });

  it('reports nothing for cards that show no sentence at all', () => {
    rerollSentenceVariety(11);
    const words = withPool(2).slice(0, 20);
    for (const mode of ['antonym', 'synonym', 'writing', 'production', 'char-pick',
      'phonetics', 'measure-word', 'dictation', 'radical-quiz']) {
      expect(sessionShownSentenceZh(poolOf(mode, words), new Set()).size).toBe(0);
    }
  });

  it('also excludes the teach card’s example for a first-encounter word', () => {
    rerollSentenceVariety(13);
    const w = withPool(2)[0];
    // A word outside introducedAtStart opens on IntroCard, which shows
    // wordExampleSentence whatever the card's own mode is.
    const shown = sessionShownSentenceZh(
      [{ word: w, mode: 'antonym' }], new Set(), { introducedIds: new Set() },
    );
    const introSample = wordExampleSentence(w, new Set());
    if (introSample?.zh) expect(shown.has(introSample.zh)).toBe(true);
    else expect(shown.size).toBe(0);
    // Already introduced → no teach card, and antonym shows no sentence.
    const known = sessionShownSentenceZh(
      [{ word: w, mode: 'antonym' }], new Set(), { introducedIds: new Set([w.id]) },
    );
    expect(known.size).toBe(0);
  });

  it('tolerates an empty / malformed pool', () => {
    expect(sessionShownSentenceZh([]).size).toBe(0);
    expect(sessionShownSentenceZh(null).size).toBe(0);
    expect(sessionShownSentenceZh([null, {}, { word: {} }]).size).toBe(0);
  });
});

describe('buildSentenceDiscovery — honours the session exclusion', () => {
  const fixture = () => {
    const words = withPool(2).filter(w => w.hsk <= 3).slice(0, 12);
    return { words, studied: new Set(words.map(w => w.id)) };
  };

  it('never serves a sentence the session already showed', () => {
    for (let salt = 0; salt < 6; salt++) {
      rerollSentenceVariety(salt);
      const { words, studied } = fixture();
      // A realistic mix: the sentence-heavy modes the bug was reported against.
      const pool = words.map((word, i) => ({
        word, mode: ['cloze', 'reading', 'context', 'recall', 'listen-sentence'][i % 5],
      }));
      const shown = sessionShownSentenceZh(pool, studied, { introducedIds: studied });
      expect(shown.size).toBeGreaterThan(0); // guard: the pool did show sentences

      const items = buildSentenceDiscovery(pool, studied, { excludeZh: shown });
      for (const item of items) expect(shown.has(item.zh)).toBe(false);
    }
  });

  it('still finds a finale for a normal Smart Mix pool', () => {
    rerollSentenceVariety(2024);
    const { words, studied } = fixture();
    const pool = words.map((word, i) => ({ word, mode: i % 2 ? 'cloze' : 'reading' }));
    const items = buildSentenceDiscovery(pool, studied, {
      excludeZh: sessionShownSentenceZh(pool, studied, { introducedIds: studied }),
    });
    expect(items.length).toBeGreaterThan(0);
  });

  it('excluding an item’s own sentence pushes the pick elsewhere', () => {
    rerollSentenceVariety(555);
    const { words, studied } = fixture();
    const pool = words.map(word => ({ word, mode: 'antonym' })); // shows no sentences
    const base = buildSentenceDiscovery(pool, studied);
    expect(base.length).toBeGreaterThan(0);

    const excluded = buildSentenceDiscovery(pool, studied, {
      excludeZh: new Set(base.map(i => i.zh)),
    });
    for (const item of excluded) {
      expect(base.some(b => b.zh === item.zh)).toBe(false);
    }
  });

  it('ignores a null / absent exclusion set (unchanged legacy behaviour)', () => {
    rerollSentenceVariety(88);
    const { words, studied } = fixture();
    const pool = words.map(word => ({ word, mode: 'recall' }));
    const a = buildSentenceDiscovery(pool, studied);
    const b = buildSentenceDiscovery(pool, studied, { excludeZh: null });
    expect(b.map(i => i.zh)).toEqual(a.map(i => i.zh));
  });
});
