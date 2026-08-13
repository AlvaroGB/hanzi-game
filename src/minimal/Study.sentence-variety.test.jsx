/* @vitest-environment jsdom */
// Example-sentence variety — the "I already remember this example" bug.
//
// Every sentence picker used to end on a `a.i - b.i` tiebreak, and the cards that
// merely SHOW an example read `sentences[word.id][0]` outright. Among candidates
// the scorer rates equally — the common case, and the only case before the
// comprehensible-input index loads — array index 0 therefore won forever, so a
// word's example was the same string in every session. Growing the pool from 2 to
// 5 sentences per meaning doesn't help while that tiebreak stands.
//
// Two properties are load-bearing and pull in opposite directions, which is what
// these tests pin:
//
//   VARIETY   — across sessions (each session re-seeds via pickPool), a word with
//               several comparable sentences must serve more than one of them.
//   STABILITY — within one session, every call site that asks for a given word's
//               sentence must get the SAME one: the pool-building renderability
//               gate, the card that renders it, and the runner's
//               cardExampleSentence (which feeds the E-key audio fallback). If
//               these drifted, a card would speak a sentence it isn't showing, or
//               re-pick on every render.
//
// The picks are driven by a session salt (srs.js), so "a session" here is one
// rerollSentenceVariety() call.
import { describe, expect, it } from 'vitest';

import { clozeSample, wordExampleSentence, sentenceBuilderSample, pickPool, pickZeroLevelSentence, readingSample } from './Study.jsx';
import { rerollSentenceVariety, getSentenceVarietySalt } from '../utils/srs.js';
import sentences from '../example-sentences.json';
import vocabAll from '../hsk-vocabulary.json';

// Real vocabulary entries whose sentence pool actually offers a choice. The pool
// is mid-migration from 2 → 5 sentences per meaning, so nothing here may assume a
// specific pool length — only that "more than one" exists.
const withPool = (min) => vocabAll.filter(v => (sentences[v.id]?.length || 0) >= min);

const SALTS = 40;

describe('wordExampleSentence — the shown-alongside example (recall / listening / intro)', () => {
  it('serves more than one sentence across sessions when the word has a choice', () => {
    const words = withPool(2).slice(0, 25);
    expect(words.length).toBeGreaterThan(0); // guard: fixture must be meaningful

    const variedCount = words.filter((w) => {
      const seen = new Set();
      for (let salt = 0; salt < SALTS; salt++) {
        rerollSentenceVariety(salt);
        seen.add(wordExampleSentence(w)?.zh);
      }
      return seen.size > 1;
    }).length;

    // Every one of them should vary — they're all neutral-scored, hence fully
    // comparable — so require the whole sample, not a majority.
    expect(variedCount).toBe(words.length);
  });

  it('is identical across repeated calls within one session (card ↔ E-key audio)', () => {
    rerollSentenceVariety(99);
    for (const w of withPool(2).slice(0, 40)) {
      const first = wordExampleSentence(w);
      expect(wordExampleSentence(w)).toBe(first); // same object, not just same text
      expect(wordExampleSentence(w)).toBe(first); // …and again, as on every re-render
    }
    expect(getSentenceVarietySalt()).toBe(99); // reading a pick never consumes the salt
  });

  it('returns null for a word with no sentences at all', () => {
    const none = vocabAll.find(v => !sentences[v.id]?.length && !sentences[v.hanzi]?.length);
    if (!none) return; // every word has a sentence — nothing to assert
    expect(wordExampleSentence(none)).toBeNull();
  });
});

describe('clozeSample — the blanked sentence (gate ↔ card agreement)', () => {
  // clozeSample is called three separate times for one card: canRenderMode's
  // gate during pickPool, ClozeCard's render, and cardExampleSentence. They must
  // agree or the drill blanks one sentence and speaks another.
  it('is identical across repeated calls within one session', () => {
    rerollSentenceVariety(4242);
    const words = vocabAll.filter(w => clozeSample(w)).slice(0, 40);
    expect(words.length).toBeGreaterThan(0);
    for (const w of words) {
      const gate = clozeSample(w);
      expect(clozeSample(w)).toBe(gate);   // the card's own call
      expect(clozeSample(w)).toBe(gate);   // cardExampleSentence's call
    }
  });

  it('varies across sessions for at least some words with several blankable sentences', () => {
    const words = withPool(2).slice(0, 60).filter(w => clozeSample(w));
    const varied = words.filter((w) => {
      const seen = new Set();
      for (let salt = 0; salt < SALTS; salt++) {
        rerollSentenceVariety(salt);
        seen.add(clozeSample(w)?.zh);
      }
      return seen.size > 1;
    });
    // Not every word can host a blank in more than one of its sentences, so this
    // is a "the rotation reaches cloze at all" check, not an every-word claim.
    expect(varied.length).toBeGreaterThan(0);
  });

  it('never returns a sentence the blanker cannot host', () => {
    // The rotation walks the pool rather than taking the head, so landing on an
    // unblankable sentence must fall through to a usable one, not drop the drill.
    for (let salt = 0; salt < 8; salt++) {
      rerollSentenceVariety(salt);
      for (const w of vocabAll.slice(0, 120)) {
        const s = clozeSample(w);
        if (s) expect(s.zh).toBeTruthy();
      }
    }
  });
});

describe('sentenceBuilderSample — gate ↔ card agreement', () => {
  it('is identical across repeated calls within one session', () => {
    rerollSentenceVariety(31337);
    const words = vocabAll.filter(w => sentenceBuilderSample(w)).slice(0, 30);
    expect(words.length).toBeGreaterThan(0);
    for (const w of words) {
      const gate = sentenceBuilderSample(w);
      const card = sentenceBuilderSample(w);
      expect(card.sample).toBe(gate.sample);
      expect(card.tiles).toEqual(gate.tiles);
    }
  });

  it('walking the pool never renders a sentence that fails the tile constraints', () => {
    for (let salt = 0; salt < 6; salt++) {
      rerollSentenceVariety(salt);
      for (const w of vocabAll.slice(0, 150)) {
        const built = sentenceBuilderSample(w);
        if (!built) continue;
        expect(built.tiles.length).toBeGreaterThanOrEqual(3);
        expect(built.tiles.length).toBeLessThanOrEqual(8);
        expect(built.tiles.join('')).toBe(built.sample.zh.replace(built.trailing, ''));
      }
    }
  });
});

describe('pickPool re-seeds the rotation once per session', () => {
  it('changes the salt when a session starts', () => {
    rerollSentenceVariety(0);
    pickPool([1], {}, 12);
    // A fresh random salt: astronomically unlikely to land back on 0.
    expect(getSentenceVarietySalt()).not.toBe(0);
  });

  it('leaves the salt alone while the session runs', () => {
    pickPool([1], {}, 12);
    const salt = getSentenceVarietySalt();
    const w = withPool(2)[0];
    wordExampleSentence(w);
    clozeSample(w);
    sentenceBuilderSample(w);
    expect(getSentenceVarietySalt()).toBe(salt);
  });
});

describe('pickZeroLevelSentence', () => {
  it('returns null when the word has no example bank', () => {
    expect(pickZeroLevelSentence({ id: '__nope__', hanzi: '𠀀', hsk: 1 })).toBeNull();
  });

  it('never returns a line longer than 6 hanzi', () => {
    const you = vocabAll.find((v) => v.id === '你');
    if (!you) return;
    const sample = pickZeroLevelSentence(you, new Set());
    if (!sample) return;
    const hanzi = [...sample.zh].filter((ch) => /\p{Script=Han}/u.test(ch)).length;
    expect(hanzi).toBeLessThanOrEqual(6);
  });

  it('wordExampleSentence stays varied when studiedIds is omitted (mature default)', () => {
    const w = withPool(2)[0];
    const seen = new Set();
    for (let salt = 0; salt < SALTS; salt++) {
      rerollSentenceVariety(salt);
      seen.add(wordExampleSentence(w)?.zh);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('wordExampleSentence with a studied set refuses unknown companions', () => {
    const you = vocabAll.find((v) => v.id === '你');
    if (!you) return;
    const sample = wordExampleSentence(you, new Set());
    if (!sample) return;
    // Empty knowledge → only starter glue + the headword itself.
    const hanzi = [...sample.zh].filter((ch) => /\p{Script=Han}/u.test(ch)).length;
    expect(hanzi).toBeLessThanOrEqual(6);
  });
});

describe('readingSample — zero-level refuses opaque companions', () => {
  it('matches pickZeroLevelSentence when the learner has no studied set size yet', async () => {
    const { preloadSentenceVocab } = await import('../utils/sentenceVocab.js');
    await preloadSentenceVocab();
    const empty = new Set();
    const words = withPool(1).filter((w) => w.hsk === 1).slice(0, 80);
    expect(words.length).toBeGreaterThan(10);
    let sawBaby = 0;
    let sawBlocked = 0;
    for (const w of words) {
      const shown = readingSample(w, empty);
      expect(shown).toEqual(pickZeroLevelSentence(w, empty));
      if (shown) sawBaby += 1;
      else if ((sentences[w.id] || sentences[w.hanzi] || []).length) sawBlocked += 1;
    }
    // Some HSK-1 words have a starter-only line; others have only opaque ones.
    expect(sawBaby).toBeGreaterThan(0);
    expect(sawBlocked).toBeGreaterThan(0);
  });

  it('shows an otherwise-opaque line only after its companions are studied', async () => {
    const { preloadSentenceVocab, getLoadedSentenceVocab } = await import('../utils/sentenceVocab.js');
    await preloadSentenceVocab();
    const empty = new Set();
    const opaque = withPool(1).find((w) => (
      w.hsk === 1
      && !pickZeroLevelSentence(w, empty)
      && (sentences[w.id] || sentences[w.hanzi] || []).length
    ));
    expect(opaque).toBeTruthy();
    const byId = sentences[opaque.id];
    const headword = byId ? opaque.id : opaque.hanzi;
    const entries = byId || sentences[opaque.hanzi] || [];
    const studied = new Set();
    entries.forEach((_, i) => {
      const cov = getLoadedSentenceVocab(headword, i);
      for (const id of cov?.ids || []) studied.add(id);
    });
    vocabAll.filter((v) => v.hsk === 1).slice(0, 20).forEach((v) => studied.add(v.id));
    expect(readingSample(opaque, studied)?.zh).toBeTruthy();
  });
});
