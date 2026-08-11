/* @vitest-environment jsdom */
// Gate + interaction guards for the Tone marks drill (phonetics: give each
// character in the written word its tone).
//
// Two things are worth pinning. The GATE, because the whole drill rests on a
// clean 1:1 character↔syllable map — neutral tones, erhua and unsegmentable
// pinyin must drop out of the pool rather than produce an ungradeable card. And
// the all-or-nothing GRADE, because one wrong tone is a mispronounced word, not
// a partially-right one, so a multi-character card must not pass on a near miss.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
  speakPhoneticsFoil: vi.fn(),
  hasPhoneticsFoil: () => false,
}));

const { ToneMarksCard } = await import('./drillCards.jsx');
const { toneMarkSyllables, canRenderStudyMode, modeToSkill, SELF_GRADED_MODES } = await import('./Study.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;

const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
const byHanzi = (h) => vocab.find(v => v.hanzi === h);

describe('toneMarkSyllables (renderability gate)', () => {
  it('maps each character to its own syllable and tone', () => {
    expect(toneMarkSyllables({ hanzi: '学习', pinyin: 'xuéxí' })).toEqual([
      { char: '学', syllable: 'xué', tone: 2, spokenTone: 2, sandhi: null, accepts: [2] },
      { char: '习', syllable: 'xí', tone: 2, spokenTone: 2, sandhi: null, accepts: [2] },
    ]);
    expect(toneMarkSyllables({ hanzi: '汉语', pinyin: 'hànyǔ' })).toEqual([
      { char: '汉', syllable: 'hàn', tone: 4, spokenTone: 4, sandhi: null, accepts: [4] },
      { char: '语', syllable: 'yǔ', tone: 3, spokenTone: 3, sandhi: null, accepts: [3] },
    ]);
  });

  it('handles single characters', () => {
    expect(toneMarkSyllables({ hanzi: '好', pinyin: 'hǎo' })).toEqual([
      { char: '好', syllable: 'hǎo', tone: 3, spokenTone: 3, sandhi: null, accepts: [3] },
    ]);
  });

  it('rejects neutral-tone words — the card only offers tones 1–4', () => {
    expect(toneMarkSyllables({ hanzi: '爸爸', pinyin: 'bàba' })).toBe(null);
    expect(toneMarkSyllables({ hanzi: '朋友', pinyin: 'péngyou' })).toBe(null);
    expect(toneMarkSyllables({ hanzi: '杯子', pinyin: 'bēizi' })).toBe(null);
  });

  it('rejects erhua, where characters and syllables do not line up', () => {
    expect(toneMarkSyllables({ hanzi: '这儿', pinyin: 'zhèr' })).toBe(null);
    expect(toneMarkSyllables({ hanzi: '一点儿', pinyin: 'yīdiǎnr' })).toBe(null);
  });

  it('rejects missing / malformed pinyin and non-Han glyphs instead of crashing', () => {
    expect(toneMarkSyllables({ hanzi: '学习', pinyin: '' })).toBe(null);
    expect(toneMarkSyllables({ hanzi: '学习', pinyin: 'xué' })).toBe(null);
    expect(toneMarkSyllables({ hanzi: 'AA制', pinyin: 'AAzhì' })).toBe(null);
    expect(toneMarkSyllables({})).toBe(null);
    expect(toneMarkSyllables(null)).toBe(null);
  });

  it('caps at three characters so the columns fit the card reserve', () => {
    expect(toneMarkSyllables({ hanzi: '一二三四', pinyin: 'yīèrsānsì' })).toBe(null);
  });

  it('never throws on any HSK 1–3 word, and covers most of the corpus', () => {
    let eligible = 0;
    for (const w of vocab) {
      const got = toneMarkSyllables(w);
      if (got) {
        eligible++;
        expect([...w.hanzi].length, w.hanzi).toBe(got.length);
        for (const s of got) expect(s.tone).toBeGreaterThanOrEqual(1);
      }
    }
    // Guards against a parser/data regression quietly emptying the pool.
    expect(eligible / vocab.length).toBeGreaterThan(0.8);
  });

  // speak() is keyed on hanzi → audio always plays sandhi. Grading accepts only
  // the spoken tone (one correct option); the debrief teaches written vs said.
  it('一: spoken tone only — rising before 4th, falling before the rest', () => {
    const qi = toneMarkSyllables({ hanzi: '一起', pinyin: 'yīqǐ' });   // 起 = 3rd → yì
    expect(qi[0]).toEqual({ char: '一', syllable: 'yī', tone: 1, spokenTone: 4, sandhi: 'yi', accepts: [4] });
    const ding = toneMarkSyllables({ hanzi: '一定', pinyin: 'yīdìng' }); // 定 = 4th → yí
    expect(ding[0]).toEqual({ char: '一', syllable: 'yī', tone: 1, spokenTone: 2, sandhi: 'yi', accepts: [2] });
  });

  it('不: rises before a 4th tone only (spoken is the sole accept)', () => {
    const yong = toneMarkSyllables({ hanzi: '不用', pinyin: 'bùyòng' }); // 用 = 4th → bú
    expect(yong[0]).toEqual({ char: '不', syllable: 'bù', tone: 4, spokenTone: 2, sandhi: 'bu', accepts: [2] });
    const cuo = toneMarkSyllables({ hanzi: '不错', pinyin: 'bùcuò' });
    expect(cuo[0].sandhi).toBe('bu');
    expect(cuo[0].accepts).toEqual([2]);
    // Before a non-4th tone 不 keeps its written tone, so there is nothing to flag.
    const dan = toneMarkSyllables({ hanzi: '不但', pinyin: 'bùdàn' });
    expect(dan[0].sandhi).toBe('bu');
    expect(dan[0].accepts).toEqual([2]); // 但 is 4th → bú
    const bx = toneMarkSyllables({ hanzi: '不多', pinyin: 'bùduō' }); // 多 = 1st → stays bù
    expect(bx[0]).toEqual({ char: '不', syllable: 'bù', tone: 4, spokenTone: 4, sandhi: null, accepts: [4] });
  });

  it('composes 一 and 不 right-to-left: 不一定 is bù-yí-dìng', () => {
    const s = toneMarkSyllables({ hanzi: '不一定', pinyin: 'bùyīdìng' });
    expect(s[2].spokenTone).toBe(4);            // 定 unchanged
    expect(s[1].spokenTone).toBe(2);            // 一 rises before a 4th tone
    expect(s[1].accepts).toEqual([2]);
    // 不 now sits before a RISING tone, so it does NOT shift.
    expect(s[0].spokenTone).toBe(4);
    expect(s[0].sandhi).toBe(null);
    expect(s[0].accepts).toEqual([4]);
  });

  it('3-3: accepts the spoken rising tone; citation is debrief-only', () => {
    const s = toneMarkSyllables({ hanzi: '水果', pinyin: 'shuǐguǒ' });
    expect(s[0]).toEqual({ char: '水', syllable: 'shuǐ', tone: 3, spokenTone: 2, sandhi: 'third', accepts: [2] });
    expect(s[1].sandhi).toBe(null);
  });

  it('every syllable has exactly one accepted tone', () => {
    for (const w of vocab) {
      const got = toneMarkSyllables(w);
      if (!got) continue;
      for (const s of got) {
        expect(s.accepts, w.hanzi).toEqual([s.spokenTone]);
        expect(s.accepts).toHaveLength(1);
      }
    }
  });

  it('trusts the corpus when it already stores the shifted spelling', () => {
    const s = toneMarkSyllables({ hanzi: '一定', pinyin: 'yídìng' });
    expect(s[0].tone).toBe(2);
    expect(s[0].sandhi).toBe(null);   // written form already matches the spoken one
    expect(s[0].accepts).toEqual([2]);
  });

  it('gates the drill through canRenderStudyMode and grades phonetics', () => {
    expect(canRenderStudyMode(byHanzi('学习'), 'tone-marks', null)).toBe(true);
    expect(canRenderStudyMode({ hanzi: '爸爸', pinyin: 'bàba' }, 'tone-marks', null)).toBe(false);
    expect(modeToSkill('tone-marks')).toBe('phonetics');
    expect(SELF_GRADED_MODES.has('tone-marks')).toBe(true);
  });
});

const WORD = byHanzi('学习');
const ARROWS = { 1: '→', 2: '↗', 3: '↺', 4: '↘' };

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (word, onDone) => act(() => root.render(<ToneMarksCard word={word} onDone={onDone} />));
const click = (el) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const toneButton = (char, tone) =>
  container.querySelector(`button[aria-label="Tone ${tone} for ${char}"]`);
const continueButton = () =>
  [...container.querySelectorAll('button')].find(b => /continue/i.test(b.textContent));

describe('ToneMarksCard', () => {
  it('offers exactly the four tone arrows under every character', () => {
    render(WORD, vi.fn());
    const chars = [...WORD.hanzi];
    for (const char of chars) {
      for (const tone of [1, 2, 3, 4]) {
        expect(toneButton(char, tone), `${char}/${tone}`).toBeTruthy();
        expect(toneButton(char, tone).textContent.trim()).toBe(ARROWS[tone]);
      }
      expect(toneButton(char, 0)).toBe(null); // neutral is never offered
    }
  });

  it('does not grade until every character is answered', () => {
    const onDone = vi.fn();
    render(WORD, onDone);
    click(toneButton('学', 2));
    expect(continueButton()).toBeFalsy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('passes when every character gets its real tone', () => {
    const onDone = vi.fn();
    render(WORD, onDone);
    click(toneButton('学', 2));
    click(toneButton('习', 2));
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('fails the whole card when a single tone is wrong (all-or-nothing)', () => {
    const onDone = vi.fn();
    render(WORD, onDone);
    click(toneButton('学', 2));  // right
    click(toneButton('习', 4));  // wrong — 习 is xí
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(false);
  });

  it('lets an unsolved pick be taken back by tapping the same tone again', () => {
    const onDone = vi.fn();
    render(WORD, onDone);
    click(toneButton('学', 3));  // wrong first instinct
    click(toneButton('学', 3));  // take it back
    click(toneButton('学', 2));  // corrected
    click(toneButton('习', 2));
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('reveals every character’s true syllable after grading', () => {
    render(WORD, vi.fn());
    click(toneButton('学', 1));
    click(toneButton('习', 1));
    expect(container.textContent).toContain('xué');
    expect(container.textContent).toContain('xí');
  });

  it('grades a single-character word on its one tone', () => {
    const onDone = vi.fn();
    render(byHanzi('好'), onDone);
    click(toneButton('好', 3));
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('emphasises a missed syllable by weight, never by success-green', () => {
    render(WORD, vi.fn());
    click(toneButton('学', 2));  // right
    click(toneButton('习', 4));  // wrong
    const line = (text) => [...container.querySelectorAll('span.mn-mono')]
      .find(s => s.textContent.trim() === text);
    // Green means "this tone is right" on the buttons — it must not also mean
    // "you missed this" on the syllable underneath.
    expect(line('xí').style.fontWeight).toBe('600');
    expect(line('xí').style.color).not.toContain('success');
    expect(line('xué').style.fontWeight).toBe('400');
    expect(line('xué').style.color).not.toContain('success');
  });
});

// The keyboard path is the desktop equivalent of tapping (TILE_MODES): 1–4 fills
// the next unanswered character, Backspace pops the last one, Enter advances.
describe('ToneMarksCard — keyboard', () => {
  const key = (k) => act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })));
  const pressedTones = () => [...container.querySelectorAll('button[aria-label^="Tone "]')]
    .filter(b => b.getAttribute('aria-pressed') === 'true')
    .map(b => b.getAttribute('aria-label'));

  it('digits fill characters left to right and Backspace pops the last', () => {
    render(WORD, vi.fn());
    key('2');
    expect(pressedTones()).toEqual(['Tone 2 for 学']);
    key('3');
    expect(pressedTones()).toEqual(['Tone 2 for 学', 'Tone 3 for 习']);
    // Graded on that last fill, so Backspace is inert once solved.
    expect(continueButton()).toBeTruthy();
  });

  it('Backspace takes back the last fill while unsolved', () => {
    render(WORD, vi.fn());
    key('2');
    key('Backspace');
    expect(pressedTones()).toEqual([]);
    expect(continueButton()).toBeFalsy();
  });

  it('digits past the four tones do nothing', () => {
    render(WORD, vi.fn());
    key('7');
    expect(pressedTones()).toEqual([]);
  });

  it('Enter reports the grade once the card is solved', () => {
    const onDone = vi.fn();
    render(WORD, onDone);
    key('2');
    key('2');
    expect(onDone).not.toHaveBeenCalled();
    key('Enter');
    expect(onDone).toHaveBeenCalledWith(true);
  });
});

describe('ToneMarksCard — tone sandhi', () => {
  it('rejects the written tone of 一 and explains the shift', () => {
    const onDone = vi.fn();
    render(byHanzi('一起'), onDone);   // written yīqǐ, said yìqǐ
    click(toneButton('一', 1));        // citation only — wrong
    click(toneButton('起', 3));
    expect(container.textContent).toMatch(/Written/);
    expect(container.textContent).toMatch(/said/);
    expect(container.textContent).toMatch(/一 is written/);
    expect(container.textContent).not.toMatch(/either tone counts/i);
    // Only the spoken tone should light green — not the written one.
    expect(toneButton('一', 4).className).toMatch(/mn-opt-correct/);
    expect(toneButton('一', 1).className).toMatch(/mn-opt-wrong/);
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(false);
  });

  it('accepts only the spoken reading of 一', () => {
    const onDone = vi.fn();
    render(byHanzi('一起'), onDone);
    click(toneButton('一', 4));        // the tone the audio actually plays
    click(toneButton('起', 3));
    expect(container.textContent).toMatch(/一 is written/);
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('rejects a tone that is neither written nor spoken', () => {
    const onDone = vi.fn();
    render(byHanzi('一起'), onDone);
    click(toneButton('一', 2));
    click(toneButton('起', 3));
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(false);
  });

  it('3-3: requires the spoken rising tone and names the shift', () => {
    const onDone = vi.fn();
    render(byHanzi('水果'), onDone);
    click(toneButton('水', 2));        // spoken sandhi form — correct
    click(toneButton('果', 3));
    expect(container.textContent).toMatch(/Two 3rd tones in a row/);
    expect(container.textContent).toMatch(/said rising/);
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('3-3: rejects citation 3rd when sandhi applies', () => {
    const onDone = vi.fn();
    render(byHanzi('水果'), onDone);
    click(toneButton('水', 3));        // written form — wrong
    click(toneButton('果', 3));
    click(continueButton());
    expect(onDone).toHaveBeenCalledWith(false);
  });

  it('says nothing about sandhi on a word that has none', () => {
    render(WORD, vi.fn());
    click(toneButton('学', 2));
    click(toneButton('习', 2));
    expect(container.textContent).not.toMatch(/said|shift|Written/i);
  });
});
