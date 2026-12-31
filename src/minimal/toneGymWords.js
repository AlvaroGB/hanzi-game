// ── Tone Gym: real word vs "sound only" ─────────────────────────────────────
// Tone Gym options are bare syllables (mā / má / mǎ / mà, bā / pā …). Some of
// those sounds are words the learner can meet in the app (妈 mom, 马 horse),
// others are not an HSK 1–3 word at all (má, mà). Without a label the learner
// can't tell which tiles "should" mean something — the owner-reported confusion.
//
// This module answers, purely, for every option on a trial:
//   • is it a real word?  → hanzi + short meaning (learner-known meaning first)
//   • or just a sound?    → `real: false` (UI tags it "sound only")
// and which option the revealed answer belongs to (the heard tile vs the
// learner's wrong pick), so the meaning is rendered ON that tile, never as a
// detached line.
//
// Data: src/constants/toneGymWords.json, generated from the vocab bank by
// scripts/generate-tone-gym-words.mjs (exact tone-marked pinyin, single
// character, HSK 0–3 only). No meanings are invented here.

import { glossForLang } from '../utils/glossLang.js';
import WORDS from '../constants/toneGymWords.json';
import { SYLLABLES } from '../constants/toneDrills.js';

const SYLLABLE_WORDS = WORDS.syllables || {};
const PAIR_WORDS = WORDS.pairs || {};

/** Ranked vocab candidates that sound exactly like syllable `id` ([] = sound only). */
export function syllableWordCandidates(id) {
  return SYLLABLE_WORDS[id] || [];
}

/**
 * Short meaning for a tile: first sense only, parenthetical notes dropped
 * ("mom (informal address)" → "mom"). A gloss that is ONLY a parenthetical
 * keeps its inner text so it never renders empty.
 */
export function shortGloss(entry, lang = 'en') {
  if (!entry) return '';
  const raw = glossForLang(entry, lang);
  const first = raw.split(/[;,/]/)[0].trim();
  const stripped = first.replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (stripped) return stripped;
  return first.replace(/^[([]\s*|\s*[)\]]$/g, '').trim();
}

/**
 * Classify one syllable option.
 * @param {string} id  syllable id (e.g. 'ma3')
 * @param {{ isKnown?: (vocabId: string) => boolean }} [opts]
 * @returns {{ real: true, id, pinyin, hanzi, entry, known } | { real: false, id, pinyin }}
 */
export function syllableWord(id, { isKnown = null } = {}) {
  const syl = SYLLABLES[id];
  const pinyin = syl?.pinyin || id;
  const cands = syllableWordCandidates(id);
  if (!cands.length) return { real: false, id, pinyin };
  const known = typeof isKnown === 'function' ? cands.find((c) => isKnown(c.id)) : null;
  const entry = known || cands[0];
  return { real: true, id, pinyin, hanzi: entry.hanzi, entry, known: !!known };
}

/** The heard word for a tone-pair trial ({hanzi, pinyin, entry|null}). */
export function pairTrialWord(trial) {
  if (!trial || trial.kind !== 'pair') return null;
  return { real: true, hanzi: trial.hanzi, pinyin: trial.pinyin, entry: PAIR_WORDS[trial.wordId] || null };
}

/** Does any option on this (syllable) trial have no word behind it? */
export function trialHasSoundOnly(trial) {
  if (!trial || trial.kind === 'pair') return false;
  return (trial.options || []).some((id) => !syllableWordCandidates(id).length);
}

/**
 * Per-option reveal state. Before a pick every option is `pending`; after a
 * pick the target is `heard`, a wrong pick is `picked`, the rest `other`.
 * `word` is what the tile shows under itself after the reveal:
 *   • syllable trials → every option's own word (or real:false = sound only)
 *   • pair trials     → only the heard tile carries the word (foils are tone
 *                       patterns, not words), so the meaning can't be misread
 *                       as belonging to another pattern.
 */
export function optionReveal(trial, opt, picked, opts = {}) {
  const isTarget = opt === trial?.target;
  const role = picked == null ? 'pending' : isTarget ? 'heard' : picked === opt ? 'picked' : 'other';
  let word = null;
  if (trial?.kind === 'pair') {
    word = isTarget ? pairTrialWord(trial) : null;
  } else {
    word = syllableWord(opt, opts);
  }
  return { role, word, showWord: role !== 'pending' && !!word };
}
