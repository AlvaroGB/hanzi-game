/* @vitest-environment jsdom */
// Meaning-comprehension drills must not offer a foil that is a COMPONENT of the
// answer's own written form.
//
// Reported bug: "In context" showed 他在楼下干什么？ with the highlighted word
// 干什么 ("do what") and offered "what", "do what", "to do (colloquial)". Two of
// the three options were the glosses of 干什么's own characters (什么 = "what",
// 干 = "to do") — sub-pieces of the correct answer's meaning, so the card could
// not test comprehension at all.
//
// The fix is scoped, not global: `isComponentOverlap` + the opt-in
// `excludeComponentsOf` / `meaningFoils` flags. The SAME overlap is a GOOD, harder
// foil for a writing/recognition drill (PickCharacterCard renders bare hanzi, so
// sharing characters with the answer is exactly what forces the learner to read
// the whole written word). These tests pin both halves of that contract.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
  speakPhoneticsFoil: vi.fn(),
  hasPhoneticsFoil: () => false,
}));

const { InContextCard, PickCharacterCard } = await import('./drillCards.jsx');
const { clozeSample } = await import('./Study.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;

const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
const byId = (id) => vocab.find(v => v.id === id);

// Render a card and return the text of every option button.
function optionTexts(element) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => { root.render(element); });
  const texts = [...host.querySelectorAll('button')].map(b => b.textContent.trim());
  act(() => { root.unmount(); });
  host.remove();
  return texts;
}

// The bug is a probabilistic draw (rank-weighted sampling over the bank), so a
// single render could pass by luck. Collect the union over many independent
// builds — a component foil that CAN be drawn will show up.
function optionTextsOverManyRenders(build, runs = 40) {
  const seen = new Set();
  for (let i = 0; i < runs; i++) for (const t of optionTexts(build())) seen.add(t);
  return seen;
}

describe('InContextCard — component foils are excluded (meaning comprehension)', () => {
  // The reported case. 干什么's bank entry contains BOTH 什么 ("what") and 干_do
  // ("to do (colloquial)"), plus genuinely distinct foils (为什么 "why", 怎么办
  // "what to do", 怎么了 "what's wrong") that should be picked instead.
  it('干什么 never offers 什么 or 干 as a meaning option', () => {
    const word = byId('干什么');
    expect(word).toBeTruthy();
    expect(clozeSample(word)).toBeTruthy(); // card actually renders (not the fallback)

    const shown = optionTextsOverManyRenders(() => <InContextCard word={word} onDone={() => {}} />);

    // The correct answer is always present...
    expect(shown).toContain(word.english);
    // ...and neither component's gloss ever is.
    expect(shown.has(byId('什么').english)).toBe(false);   // "what"
    expect(shown.has(byId('干_do').english)).toBe(false);  // "to do (colloquial)"
  });

  // Same shape, different words: both have a component tagged same-radical /
  // semantic-neighbour in the bank that used to leak through.
  it.each([
    ['听到', '听'],   // "to hear" vs its own 听 "to listen"
    ['来到', '来'],   // "to arrive (here)" vs its own 来 "to come"
  ])('%s never offers its component %s as a meaning option', (targetId, componentId) => {
    const word = byId(targetId);
    const component = byId(componentId);
    expect(word && component).toBeTruthy();
    if (!clozeSample(word)) return; // no in-level sentence → card can't render at all

    const shown = optionTextsOverManyRenders(() => <InContextCard word={word} onDone={() => {}} />);
    expect(shown).toContain(word.english);
    expect(shown.has(component.english)).toBe(false);
  });

  // Guard against over-filtering: the card must still build three options, so the
  // fallback (same word-type, then any word) has to survive the extra filter.
  it('still renders three distinct options after filtering', () => {
    const word = byId('干什么');
    const texts = optionTexts(<InContextCard word={word} onDone={() => {}} />);
    // 3 option buttons + the tappable sentence button.
    const opts = texts.filter(t => t && t !== word.hanzi);
    expect(new Set(opts).size).toBeGreaterThanOrEqual(3);
  });

  it('不 never offers don’t against not', () => {
    const word = byId('不');
    expect(word).toBeTruthy();
    expect(clozeSample(word)).toBeTruthy();

    const shown = optionTextsOverManyRenders(() => <InContextCard word={word} onDone={() => {}} />, 80);

    expect(shown).toContain('not');
    expect(shown.has("don't")).toBe(false);
  });

  // Meaning foils must not be near-synonyms of the answer: "glad" vs "happy"
  // for 高兴 both read as correct English, so the MC cannot test comprehension.
  it('高兴 never offers happy against glad', () => {
    const word = byId('高兴');
    expect(word).toBeTruthy();
    expect(clozeSample(word)).toBeTruthy();

    const shown = optionTextsOverManyRenders(() => <InContextCard word={word} onDone={() => {}} />, 80);

    expect(shown).toContain(word.english); // "glad"
    expect([...shown].some((t) => /^happy\b/i.test(t))).toBe(false);
  });
});

describe('PickCharacterCard — component foils are still allowed (writing/recognition)', () => {
  // The counterpart contract. This card shows the ENGLISH prompt and bare hanzi
  // options, so a foil sharing characters with the answer is the whole point: it
  // tests whether the learner knows the full written word, not just a piece.
  it('干什么 can still offer 什么 / 干 as hanzi options', () => {
    const word = byId('干什么');
    const shown = optionTextsOverManyRenders(
      () => <PickCharacterCard word={word} onDone={() => {}} />,
    );
    const componentShown = shown.has('什么') || shown.has('干');
    expect(componentShown).toBe(true); // NOT filtered — writing drills want the overlap
  });
});
