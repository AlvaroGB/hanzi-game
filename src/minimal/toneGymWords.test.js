import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import WORDS from '../constants/toneGymWords.json';
import { SYLLABLES, TONE_PAIRS } from '../constants/toneDrills.js';
import {
  syllableWord, syllableWordCandidates, shortGloss, trialHasSoundOnly,
  optionReveal, pairTrialWord,
} from './toneGymWords.js';
import { buildToneTrial, buildSoundTrial, buildPairTrial } from './ToneGym.jsx';

const ROOT = path.resolve(__dirname, '../..');
const VOCAB = [1, 2, 3].flatMap((l) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/vocab-hsk${l}.json`), 'utf8')));
const BY_ID = new Map(VOCAB.map((v) => [v.id, v]));
const norm = (s) => String(s).normalize('NFC').toLowerCase().replace(/\s+/g, '');

describe('toneGymWords data (generated, never invented)', () => {
  it('every candidate is a real app-bank (HSK 0–3) single-character word with the exact tone-marked pinyin', () => {
    for (const [id, cands] of Object.entries(WORDS.syllables)) {
      expect(SYLLABLES[id], id).toBeTruthy();
      for (const c of cands) {
        const v = BY_ID.get(c.id);
        expect(v, `${id} → ${c.id}`).toBeTruthy();
        expect(v.hsk).toBeGreaterThanOrEqual(0);
        expect(v.hsk).toBeLessThanOrEqual(3);
        expect([...v.hanzi]).toHaveLength(1);
        expect(norm(v.pinyin)).toBe(norm(SYLLABLES[id].pinyin));
        expect(c.english).toBe(v.english);
      }
    }
  });

  it('pair-word glosses are the word\'s own vocab entry', () => {
    for (const w of TONE_PAIRS) {
      const e = WORDS.pairs[w.id];
      if (!e) continue; // e.g. 你好 has no vocab entry → hanzi + pinyin only
      expect(BY_ID.get(e.id)?.hanzi).toBe(w.hanzi);
    }
  });

  it('is in sync with the vocab bank (re-run scripts/generate-tone-gym-words.mjs)', () => {
    for (const [id, syl] of Object.entries(SYLLABLES)) {
      const any = VOCAB.some((v) => v.hsk <= 3 && [...v.hanzi].length === 1 && norm(v.pinyin) === norm(syl.pinyin));
      expect(!!WORDS.syllables[id], `${id} ${syl.pinyin}`).toBe(any);
    }
  });
});

describe('syllableWord — real word vs sound only', () => {
  it('real: mǎ is 马 horse; shū is 书 book (audio-source hanzi first)', () => {
    expect(syllableWord('ma3')).toMatchObject({ real: true, hanzi: '马', pinyin: 'mǎ' });
    expect(syllableWord('shu1')).toMatchObject({ real: true, hanzi: '书' });
    expect(shortGloss(syllableWord('shu1').entry)).toBe('book');
  });

  it('sound only: má / mà are not app words', () => {
    expect(syllableWord('ma2')).toEqual({ real: false, id: 'ma2', pinyin: 'má' });
    expect(syllableWord('ma4').real).toBe(false);
    expect(syllableWordCandidates('ma4')).toEqual([]);
  });

  it('prefers a learner-known meaning when one sound maps to several words', () => {
    const cands = syllableWordCandidates('he2');
    expect(cands.length).toBeGreaterThan(1);
    const second = cands[1];
    const w = syllableWord('he2', { isKnown: (id) => id === second.id });
    expect(w.hanzi).toBe(second.hanzi);
    expect(w.known).toBe(true);
    expect(syllableWord('he2', { isKnown: () => false }).entry.id).toBe(cands[0].id);
  });

  it('shortGloss keeps one sense, drops parenthetical notes, honours Spanish', () => {
    expect(shortGloss({ english: 'mom (informal address)' })).toBe('mom');
    expect(shortGloss({ english: 'to see, to look' })).toBe('to see');
    expect(shortGloss({ english: '(BA construction marker)' })).toBe('BA construction marker');
    expect(shortGloss({ english: 'book', spanish: 'libro' }, 'spanish')).toBe('libro');
    expect(shortGloss({ english: 'book' }, 'spanish')).toBe(''); // no cross-language fallback
    expect(shortGloss(null)).toBe('');
  });

  it('trialHasSoundOnly flags syllable trials with a non-word option, never pair trials', () => {
    expect(trialHasSoundOnly({ kind: 'tone', options: ['ma1', 'ma2'], target: 'ma1' })).toBe(true);
    expect(trialHasSoundOnly({ kind: 'tone', options: ['ma1', 'ma3'], target: 'ma1' })).toBe(false);
    expect(trialHasSoundOnly(buildPairTrial(4))).toBe(false);
  });
});

describe('optionReveal — the revealed meaning belongs to exactly one tile', () => {
  const tone = { kind: 'tone', target: 'ma3', options: ['ma1', 'ma2', 'ma3', 'ma4'] };

  it('nothing is revealed before a pick', () => {
    for (const o of tone.options) {
      const r = optionReveal(tone, o, null);
      expect(r.role).toBe('pending');
      expect(r.showWord).toBe(false);
    }
  });

  it('after a wrong pick: target = heard, pick = picked, others = other; each real tile shows ITS OWN word', () => {
    const roles = Object.fromEntries(tone.options.map((o) => [o, optionReveal(tone, o, 'ma1')]));
    expect(roles.ma3.role).toBe('heard');
    expect(roles.ma1.role).toBe('picked');
    expect(roles.ma2.role).toBe('other');
    expect(roles.ma4.role).toBe('other');
    expect(roles.ma3.word.hanzi).toBe('马');
    expect(roles.ma1.word.hanzi).toBe('妈');
    expect(roles.ma2.word.real).toBe(false);
    expect(roles.ma4.word.real).toBe(false);
    // Distinct tiles never share a revealed word.
    const shown = Object.values(roles).filter((r) => r.word?.real).map((r) => r.word.hanzi);
    expect(new Set(shown).size).toBe(shown.length);
  });

  it('after a right pick only one tile is heard and none is "picked"', () => {
    const rs = tone.options.map((o) => optionReveal(tone, o, 'ma3'));
    expect(rs.filter((r) => r.role === 'heard')).toHaveLength(1);
    expect(rs.filter((r) => r.role === 'picked')).toHaveLength(0);
  });

  it('pair trials attach the heard word to the correct pattern tile only', () => {
    for (let i = 0; i < 30; i++) {
      const t = buildPairTrial(4);
      const wrong = t.options.find((o) => o !== t.target);
      for (const o of t.options) {
        const r = optionReveal(t, o, wrong);
        if (o === t.target) {
          expect(r.role).toBe('heard');
          expect(r.word.hanzi).toBe(t.hanzi);
          expect(r.word).toEqual(pairTrialWord(t));
        } else {
          expect(r.word).toBeNull();
          expect(r.showWord).toBe(false);
        }
      }
    }
  });

  it('every built syllable trial option classifies (real with hanzi, or sound only)', () => {
    for (let i = 0; i < 60; i++) {
      for (const t of [buildToneTrial(4), buildSoundTrial()]) {
        for (const o of t.options) {
          const w = optionReveal(t, o, t.target).word;
          expect(typeof w.real).toBe('boolean');
          if (w.real) expect(w.hanzi).toBeTruthy();
        }
      }
    }
  });
});
