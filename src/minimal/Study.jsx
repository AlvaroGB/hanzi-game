import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_VOCAB as vocab, ensureHskLevels, isHskLevelLoaded } from '../constants/vocabData.js';

import sentences from '../example-sentences.json';
import { rateWord, markSeen } from './data.js';
import { speak, speakSentence, stopSpeaking, SLOW_RATE, whenSentenceIdle, prefetchSentence, cancelSentencePrefetch } from './audio.js';
import { SKILLS } from './data.js';
import { makeMultiTonePair, stripTones, splitPinyinSyllables, parseSyllable } from './pinyinTone.js';
import { elementStatus, recordSuggestion } from './phoneticsLedger.js';
import { SOUND_SETS as PHONETIC_SOUND_SETS, SYLLABLES as PHONETIC_SYLLABLES, CANONICAL_INITIAL_CONTRAST, TRIVIAL_SOUND_SET_IDS } from '../constants/toneDrills.js';
import { isGrammarWordDue, GRAMMAR_SESSION_CAP, focusedGrammarStudyCards, rateGrammarEvidence } from './grammarTruth.js';
import {
  weakIds, refreshIds, getSessionLength, drillSkillPrefs, getItemsStudied, getDailyGoal,
  isStudied, isWordSeen, isWordLearned, everStudied,
  learningStockStats, maxFreshForSession, nearLearnedScore,
} from './data.js';
import { getDrill, getDrillByMode, liveModesForSkill, DRILLS, isDrillUnlocked, drillSkillColor } from './drills.js';
import { pickCharFrontierWords, resolveLaunchWord } from './charFrontier.js';
import { creditCharsFromGrade, buildStatusMap } from './charLedger.js';
import { pickModeForSkill, recordModeServed, markStudyDay } from './modeMix.js';
import { endlessPendingReturn, selectEndlessWords } from './endlessPool.js';
import { collectLearnedPairs, nemesisPartnerIds } from '../systems/ErrorPatternEngine.js';
import { isDrillNew, markDrillPractised } from './notifications.js';
import { allowedHskLevels, isHskLevelLocked } from './plan.js';
import { applyExtraGate } from './extraGate.js';
import DrillHeading, { StudyDrillHeadProvider, DrillHeadChrome } from './DrillHeading.jsx';
import WordChainCard from './WordChainCard.jsx';
import { WORD_CHAINS } from './wordChainBank.js';
import WordMeta from './WordMeta.jsx';
import { useViewport } from './useViewport.js';
import { isAudioAdmin, isFlagged, toggleFlag, flagList } from './audioFlags.js';
import { getDailyTier, GOAL_TIER, DAILY_TIERS } from './dailyTiers.js';
import { recordBeltWin } from './belts.js';
import { getDailyWordProgress, incrementDailyWordCount } from '../utils/streak.js';
import {
  pickComprehensibleSentence, orderComprehensibleSentences, rerollSentenceVariety, buildStudiedIdSet,
  sessionVarietyHash, isComponentOverlap, bankDistractors,
} from '../utils/srs.js';
import { preloadSentenceVocab, getLoadedSentenceVocab, isSentenceVocabLoaded } from '../utils/sentenceVocab.js';
import { blankAnchorTokens } from '../utils/blankAnchor.js';
import { highlightWordInSentence } from '../utils/highlightWord.js';
import {
  CARD_AUTOPLAY_MS,
  CARD_REVEAL_AUTOPLAY_MS,
  CARD_REVEAL_EXPAND_MS,
} from './cardTiming.js';
import RevealBlock from './RevealBlock.jsx';
import { FeedbackTrigger } from './FeedbackFab.jsx';
import SessionCrest, { runMilestone } from './SessionCrest.jsx';
import CardSwap from './CardSwap.jsx';
import SessionResults from './SessionResults.jsx';
import DrillIntroCurtain, { sessionWantsDrillIntro, sessionAllowsEndlessMode } from './DrillIntroCurtain.jsx';


import Kbd from './keyboard/Kbd.jsx';
import KbdBar from './keyboard/KbdBar.jsx';
import { usePressedKeyFlash } from './keyboard/usePressedKeyFlash.js';
import { playUiSfx, playGradeSfx } from './uiSfx.js';
// Re-export for tests / cards that import the expand shell from Study.
export { default as RevealBlock } from './RevealBlock.jsx';

// Kick off the comprehensible-input index load when the study module mounts so
// the reading / listen-sentence pickers below have a live sync index by the time
// the learner reaches those cards. Fire-and-forget: until it resolves, zero-level
// reading fails closed (headword-only lines still pass). Mature pickers still
// fall back to any example.
preloadSentenceVocab().catch(() => {});

// The reading-skill drills whose antonym/synonym variants Smart Mix folds in —
// each must be unlocked before it can surface, so a beginner's Smart Mix sticks
// to plain reading until they've earned the variants.
const VARIANT_DRILL_BY_MODE = {
  antonym: DRILLS.find(d => d.mode === 'antonym'),
  synonym: DRILLS.find(d => d.mode === 'synonym'),
};
// The generative meaning→Chinese variant Smart Mix folds into recall reps once
// earned — the active-recall direction (see RecallProduceCard). Gated so a
// brand-new learner builds recognition first, then starts producing.
const RECALL_PRODUCE_DRILL = DRILLS.find(d => d.mode === 'recall-produce');
// The sentence-listening variant Smart Mix folds into listening reps once earned
// — hear a whole sentence (connected speech) instead of an isolated word. Gated,
// and only for words that have an example sentence to play.
const LISTEN_SENTENCE_DRILL = DRILLS.find(d => d.mode === 'listen-sentence');
// The listening-discrimination variant ("which word did you hear") Smart Mix
// folds into listening reps once earned — pick the heard word from sound-alike
// foils. Gated, and only for words that have ≥2 confusable foils to offer.
const LISTEN_CHOICE_DRILL = DRILLS.find(d => d.mode === 'listen-choice');
const CHAR_DISC_DRILL = DRILLS.find(d => d.mode === 'char-disc');
const LOOKALIKE_MATCH_DRILL = DRILLS.find(d => d.mode === 'lookalike-match');
// The dictation variant Smart Mix folds into listening reps once earned — hear
// the word (no text) and spell it out from character tiles. Gated to multi-
// character words (a single char would just be "pick the character").
const DICTATION_DRILL = DRILLS.find(d => d.mode === 'dictation');
// The Stroke Order (writing) drill Smart Mix folds into the recall fallback slot
// once earned — trace the character by hand. It renders for any word with a
// hanzi, but drillSkillPrefs only surfaces a skill whose track has already been
// started (repetitions > 0), so without this a writing card would be trapped on
// the 2-3 chars that happen to have a started writing track instead of spreading
// across every studied word. Folding it into the always-available recall slot
// (probability-gated) lets it rotate in naturally, like the other variants.
const WRITING_DRILL = DRILLS.find(d => d.mode === 'writing');
const GRAMMAR_DRILL = DRILLS.find(d => d.mode === 'grammar');
import { ANTONYM_MAP, SYNONYM_MAP, VOCAB_BY_ID, FAMILY_MAP, HANZI_TO_IDS } from '../constants/vocabData.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { NOUN_MW } from '../constants/measureWords.js';
import { COLLOCATION_PAIRS } from '../constants/collocations.js';
import RADICAL_DEFS, { getRadicalsForChar } from '../constants/radicals.js';
import { getConfusablesForWord, CONFUSABLE_MAP } from '../constants/confusables.js';
import { CHAR_BY_GLYPH } from '../constants/charFrequency.js';
import { loadGame } from '../utils/saveLoad.js';
import { resolveWordGrammar, normalizeGrammarRule, splitTeachingTip, annotateGrammarTip } from '../constants/wordGrammarResolve.js';
import WritingCard from './WritingCard.jsx';
import { prefersTouchQuiz } from './writingQuiz.js';
import MeetCheckCard from './MeetCheckCard.jsx';
import { PickedMeaningNote } from './FeedbackLines.jsx';
import { TypedPinyinBox, TypedPinyinVerdict } from './TypedPinyin.jsx';
import { taleLedFreshRank, keepNewcomerOnHsk1 } from './taleOrder.js';
import { grammarSummary } from './grammarSummary.js';
import { batchSession, reskinFamily } from './batchMix.js';
import { ComebackContext, previewComebackDays, comebackLine, ratingCaption } from './comeback.js';
import { withMeetChecks, meetCheckOptions, gradeWritesSrs, MEET_CHECK_MODE } from './meetCheck.js';
import ProductionCard from './ProductionCard.jsx';
import ChineseTargetLengthHint from './ChineseTargetLengthHint.jsx';
import { REGISTER_PAIRS } from '../constants/registerPairs.js';
// Reviewed alternate tile orders for the sentence builder, keyed by exact `zh`.
// Static import on purpose: small (~20KB at full population), and an async index
// that hasn't loaded yet would silently mean strict grading — the very bug this fixes.
import SENTENCE_ALT_ORDERS from '../constants/sentenceAltOrders.json';
import { segmentSentence } from '../utils/segmentSentence.js';
import { NUMBER_TIME_CATEGORY, NUMBER_TIME_DIGITS } from '../utils/numberDictation.js';
import { STARTER_WORD_IDS, starterIdsForLevels } from '../constants/starterWords.js';
import { buildGrammarApplyCards, GRAMMAR_APPLY_COUNT } from './grammarApply.js';
import { buildGrammarRuleSession, grammarRuleSessionLabel, findGrammarIndexEntry } from './grammarRuleSession.js';
import { peekGrammarRule, clearGrammarRule, armGrammarRule } from './grammarRuleHandoff.js';
import {
  ListenChoiceCard, PhoneticsCard, AntonymCard, SynonymCard, MeasureWordCard,
  InContextCard, CollocationCard, SpotRadicalCard, WordFamilyCard, LookAlikesCard,
  LookAlikeMatchCard, PickCharacterCard, AssembleWordCard, ComponentBuildCard, DictationCard,
  NumberTimeCard, SentenceBuilderCard, RegisterCard, ToneMarksCard,
  optFeedbackClass, useGradedAdvance, useAdvanceOnKey,
} from './drillCards.jsx';
import {
  glossFamilyId, isNearSynonymGloss, compileGlossBlock, clashesWithAny,
} from './meaningFoils.js';
import {
  selectMeasureWordSession, thinGeCandidates, measureWordMixAllowed,
} from './measureWordPick.js';
import { useUiLanguage } from './useUiLanguage.js';
import { bloomTasteFor, pickBloomTasteSeed } from './cardJob.js';

// ── Phonetics diagnosis (Tone Gym reinforcement bridge) ──────────────────────
// Precompute, per Tone Gym contrast set, which initials and finals it involves
// (parsed from its option syllables) — mirrors the phonetics ledger's own
// soundMapModel involvement logic, but for BOTH the initial and final so a missed
// word can be traced to any contrast that trains one of its sounds.
const PHONETIC_SET_INVOLVEMENT = (Array.isArray(PHONETIC_SOUND_SETS) ? PHONETIC_SOUND_SETS : []).map(set => {
  const initials = new Set();
  const finals = new Set();
  const frames = Array.isArray(set.frames) && set.frames.length
    ? set.frames
    : (set.options ? [set.options] : []);
  for (const id of frames.flat()) {
    const syl = PHONETIC_SYLLABLES[id];
    if (!syl) continue;
    const p = parseSyllable(syl.pinyin || syl.base || '');
    if (p.initial) initials.add(p.initial);
    if (p.final) finals.add(p.final);
  }
  return { id: set.id, initials, finals };
});

// Phonetic element keys a word exercises (tones + sound contrasts). Used by
// Home "Reinforce" rows even when nothing is ledger-weak yet.
export function phoneticKeysForWord(word) {
  if (!word || !word.pinyin) return [];
  let syls;
  try { syls = splitPinyinSyllables(word.pinyin); } catch { return []; }
  const related = new Set();
  const trivial = new Set(TRIVIAL_SOUND_SET_IDS);
  for (const syl of syls) {
    const { initial, final, tone } = parseSyllable(syl);
    if (tone >= 1 && tone <= 4) related.add(`tone:${tone}`);
    const canonical = initial && CANONICAL_INITIAL_CONTRAST[initial];
    if (canonical && !trivial.has(canonical)) related.add(`c:${canonical}`);
    for (const inv of PHONETIC_SET_INVOLVEMENT) {
      if (inv.finals?.size >= 2 && final && inv.finals.has(final) && !trivial.has(inv.id)) {
        related.add(`c:${inv.id}`);
      }
    }
  }
  return [...related];
}

// Diagnose a word the learner just missed (in listening/phonetics) down to its
// phonetic elements: split its pinyin, parse each syllable, gather the ledger
// elements it exercises (tone:N for each tone; every c:<setId> whose contrast
// involves one of its initials/finals), and record a reinforce SUGGESTION for any
// element the ledger currently rates 'weak'. Pure ledger write — no SRS change, no
// UI. Returns the element keys it recorded (for testing). Exported so it can be
// unit-tested directly rather than through a full card render.
export function diagnoseWordComponents(word) {
  const related = phoneticKeysForWord(word);
  const recorded = [];
  for (const key of related) {
    if (elementStatus(key) === 'weak') { recordSuggestion(key, word.id); recorded.push(key); }
  }
  return recorded;
}

/**
 * Tone Gym focus for a pure tone-discrimination miss (phonetics drill).
 * Uses the tones that actually differ between the real pinyin and the foil —
 * never an unrelated initial/final contrast the word happens to contain.
 */
export function trainEarFocusForTonePair(correctPy, foilPy) {
  if (!correctPy || !foilPy) return null;
  let a = [];
  let b = [];
  try {
    a = splitPinyinSyllables(correctPy).map((s) => parseSyllable(s).tone);
    b = splitPinyinSyllables(foilPy).map((s) => parseSyllable(s).tone);
  } catch { return null; }
  const differing = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      if (a[i] >= 1 && a[i] <= 4) differing.push(a[i]);
      if (b[i] >= 1 && b[i] <= 4 && b[i] !== a[i]) differing.push(b[i]);
    }
  }
  const uniq = [...new Set(differing)];
  if (!uniq.length) return null;
  for (const t of uniq) {
    if (elementStatus(`tone:${t}`) === 'weak') return `tone:${t}`;
  }
  // Prefer the real word's differing tone (what they should lock in).
  return `tone:${uniq[0]}`;
}

/**
 * Tone Gym focus when the learner confused two real words (listen-choice).
 * Prefer a contrast set that involves segments that DIFFER between the pair,
 * not every contrast either word happens to touch (e.g. f–b for 边).
 */
export function trainEarFocusForConfusion(target, wrong) {
  if (!target?.pinyin) return null;
  if (!wrong?.pinyin) return trainEarFocusForWord(target);

  let tSyls = [];
  let wSyls = [];
  try {
    tSyls = splitPinyinSyllables(target.pinyin).map((s) => parseSyllable(s));
    wSyls = splitPinyinSyllables(wrong.pinyin).map((s) => parseSyllable(s));
  } catch {
    return trainEarFocusForWord(target);
  }

  const diffInitials = new Set();
  const diffFinals = new Set();
  const diffTones = new Set();
  for (let i = 0; i < Math.min(tSyls.length, wSyls.length); i++) {
    const t = tSyls[i];
    const w = wSyls[i];
    if (t.initial !== w.initial) {
      if (t.initial) diffInitials.add(t.initial);
      if (w.initial) diffInitials.add(w.initial);
    }
    if (t.final !== w.final) {
      if (t.final) diffFinals.add(t.final);
      if (w.final) diffFinals.add(w.final);
    }
    if (t.tone !== w.tone) {
      if (t.tone >= 1 && t.tone <= 4) diffTones.add(t.tone);
      if (w.tone >= 1 && w.tone <= 4) diffTones.add(w.tone);
    }
  }

  // Sound sets whose BOTH sides of the contrast are among the differing initials.
  const initialCandidates = [];
  for (const inv of PHONETIC_SET_INVOLVEMENT) {
    const set = inv; // { id, initials, finals }
    if (set.initials?.size >= 2) {
      const sides = [...set.initials];
      if (sides.every((ini) => diffInitials.has(ini))) {
        initialCandidates.push(`c:${set.id}`);
      }
    }
  }
  // Final contrasts: set's finals both appear in the differing finals.
  const finalCandidates = [];
  for (const inv of PHONETIC_SET_INVOLVEMENT) {
    if (inv.finals?.size >= 2) {
      const sides = [...inv.finals];
      if (sides.every((f) => diffFinals.has(f))) {
        finalCandidates.push(`c:${inv.id}`);
      }
    }
  }

  const ranked = [
    ...initialCandidates,
    ...finalCandidates,
    ...[...diffTones].map((t) => `tone:${t}`),
  ];
  if (!ranked.length) {
    // Only tone differed on multi-syllable with same segments, or parse miss.
    if (diffTones.size) return `tone:${[...diffTones][0]}`;
    return trainEarFocusForWord(target);
  }
  for (const key of ranked) {
    if (elementStatus(key) === 'weak') return key;
  }
  return ranked[0];
}

/**
 * Prefer weak tones the word exercises, then any of its tones, then weak
 * sound contrasts, then any related contrast. Tones outrank initials so a
 * multi-syllable word with 边 doesn't send people to "f vs b" after a tone miss.
 */
export function trainEarFocusForWord(word) {
  const related = phoneticKeysForWord(word);
  if (!related.length) return null;
  const tones = related.filter((k) => k.startsWith('tone:'));
  const sounds = related.filter((k) => k.startsWith('c:'));
  for (const key of tones) {
    if (elementStatus(key) === 'weak') return key;
  }
  if (tones.length) return tones[0];
  for (const key of sounds) {
    if (elementStatus(key) === 'weak') return key;
  }
  return sounds[0] || related[0];
}

// Words this word has a resolvable opposite for — gates the antonym drill.
export function antonymsFor(word) {
  return (ANTONYM_MAP.get(word.id) || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
}

// The single character the char-meaning drill quizzes, and its gloss. A
// single-character word IS its own character (meaning = the word's primary
// gloss); a multi-character word uses its first curated component (from
// WORD_BREAKDOWN). Null when neither applies — that gates the drill.
function charMeaningTarget(word) {
  const h = word.hanzi || '';
  if (h.length === 1) {
    return { char: h, meaning: primaryGloss(word.english), parts: null };
  }
  const parts = WORD_BREAKDOWN[h];
  if (parts && parts.length) return { char: parts[0].char, meaning: parts[0].meaning, parts };
  return null;
}

// Grammar explanation for a particle / preposition — teaching-style tip from
// HSK Grammar rules when linked (see wordGrammarResolve.js).
function grammarInfoFor(word) {
  if (word?._grammarRule?.data) {
    return normalizeGrammarRule(word._grammarRule.data, {
      kind: word._grammarRule.kind || word._grammarType || 'hsk',
      ruleId: word._grammarRule.id || word._grammarSrsId || null,
    });
  }
  return resolveWordGrammar(word?.hanzi) || null;
}

function grammarExampleIsGrounded(ex, studiedIds, targetHanzi) {
  if (!ex?.zh) return false;
  const allowed = new Set(STARTER_WORD_IDS);
  const studied = asStudiedSet(studiedIds);
  if (studied) for (const id of studied) allowed.add(id);
  const tokens = segmentSentence(ex.zh);
  for (const tok of tokens) {
    if (tok.type === 'punct') continue;
    if (tok.type === 'unknown') return false;
    if (tok.text === targetHanzi) continue;
    const ids = tok.vocabIds || [];
    if (!ids.length) return false;
    if (!ids.some((id) => allowed.has(id))) return false;
  }
  return true;
}

function corpusExamplesForHanzi(hanzi, limit, alreadyZh) {
  if (!hanzi || limit <= 0) return [];
  const have = new Set(alreadyZh || []);
  const bucket = sentences[hanzi] || sentences[hanzi?.id] || [];
  const out = [];
  for (const s of bucket) {
    if (!s?.zh || have.has(s.zh)) continue;
    out.push({ zh: s.zh, py: s.py || '', en: s.en || '' });
    have.add(s.zh);
    if (out.length >= limit) break;
  }
  return out;
}

export function pickGroundedGrammarExamples(word, studiedIds = null, limit = 2) {
  const g = grammarInfoFor(word);
  const bank = [...(g?.examples || [])];
  if (bank.length < limit) {
    bank.push(...corpusExamplesForHanzi(word?.hanzi, limit - bank.length, bank.map((e) => e.zh)));
  }
  if (g?.drillPrompt?.example?.zh && !bank.some((e) => e.zh === g.drillPrompt.example.zh)) {
    bank.unshift(g.drillPrompt.example);
  }
  if (!bank.length) return [];
  const grounded = studiedIds == null
    ? bank.slice()
    : bank.filter((ex) => grammarExampleIsGrounded(ex, studiedIds, word?.hanzi));
  const picked = [];
  const seen = new Set();
  for (const ex of [...grounded, ...bank]) {
    if (!ex?.zh || seen.has(ex.zh)) continue;
    seen.add(ex.zh);
    picked.push(ex);
    if (picked.length >= limit) break;
  }
  return picked;
}

function isGrammarRuleWord(word) {
  return word?._grammarSynthetic === true;
}

// The component breakdown of a multi-char word, but only when its parts are all
// single characters that concatenate back to the word exactly — so the assembled
// tiles can reconstruct it. Gates the build-word drill.
export function buildWordParts(word) {
  const parts = WORD_BREAKDOWN[word.hanzi];
  if (!parts || parts.length < 2) return null;
  const chars = parts.map(p => p.char);
  if (chars.some(c => [...c].length !== 1) || chars.join('') !== word.hanzi) return null;
  return parts; // [{ char, meaning }]
}

// Character tiles for Assemble word (English → build Chinese). Multi-char only;
// single-character words have nothing to assemble. Returns the grapheme list or null.
export function assembleWordChars(word) {
  const chars = [...(word?.hanzi || '')];
  if (chars.length < 2) return null;
  return chars;
}

// ── Tone marks drill gate ────────────────────────────────────────────────────
// "Mark the tone of every character in this word" needs a clean 1:1 map from
// hanzi CHARACTER to pinyin SYLLABLE, and a tone that is genuinely one of the
// four the drill offers. A word that can't give that is excluded from the pool
// rather than guessed at:
//   • neutral tone (爸爸 bà·ba, 朋友 péng·you) — the card offers 1–4 only, and
//     the corpus marks neutral inconsistently (péngyou vs péngyǒu), so a
//     "wrong" answer would often be the data's fault, not the learner's;
//   • erhua (一点儿 yīdiǎnr, 这儿 zhèr) — 3 characters, 2 syllables;
//   • anything whose pinyin doesn't segment to exactly one syllable per
//     character (missing / malformed pinyin), or that carries a non-Han glyph.
// Capped at 3 characters so the per-character columns stay inside the card's
// height reserve (HSK 1–3 is overwhelmingly 1–2 characters anyway).
//
// TONE SANDHI. Three rules make a character's SPOKEN tone differ from the tone
// its pinyin is written with. The card grades the SPOKEN tone only — one correct
// option per syllable — because `speak()` is keyed on hanzi and always plays the
// sandhi form. The debrief names the rule (written vs said) so the learner learns
// *why* the mark they know from dictionaries isn't what they hear:
//   • 一 — written yī, but said yí (rising) before a 4th tone and yì (falling)
//     before a 1st/2nd/3rd. 15 HSK 1–3 words (一起, 一样, 一定, 一些 …).
//   • 不 — written bù, but said bú (rising) before a 4th tone. 14 words
//     (不用, 不客气, 不对, 不错 …).
//   • 3-3 — two 3rd tones in a row shift the first to rising. 59 instances.
// `accepts` is always a single tone: `[spokenTone]`. Citation/`tone` is kept so
// the debrief can print "Written … · said …".
//
// Pure; returns per character
//   { char, syllable, tone, spokenTone, sandhi: null|'yi'|'bu'|'third', accepts: number[] }
// or null → drill gated.
export function toneMarkSyllables(word) {
  const chars = [...(word?.hanzi || '')];
  if (!chars.length || chars.length > 3) return null;
  if (chars.some(c => !/^\p{Script=Han}$/u.test(c))) return null;
  const pinyin = String(word?.pinyin || '').trim();
  if (!pinyin) return null;
  let syllables;
  try { syllables = splitPinyinSyllables(pinyin); } catch { return null; }
  if (syllables.length !== chars.length) return null;
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    const { tone } = parseSyllable(syllables[i]);
    if (!(tone >= 1 && tone <= 4)) return null; // neutral / unparseable
    out.push({ char: chars[i], syllable: syllables[i], tone, spokenTone: tone, sandhi: null, accepts: [tone] });
  }

  // 一 / 不 first, RIGHT TO LEFT, so a 一/不 sees its neighbour's already-shifted
  // tone — 不一定 is bù-yí-dìng: 定(4) shifts 一 to rising, and 不 then sits
  // before a rising tone, so 不 itself does NOT shift.
  for (let i = out.length - 2; i >= 0; i--) {
    const c = out[i].char;
    if (c !== '一' && c !== '不') continue;
    out[i].spokenTone = out[i + 1].spokenTone === 4 ? 2 : 4;
    // If the corpus already stored the shifted spelling there's nothing to flag.
    if (out[i].spokenTone !== out[i].tone) {
      out[i].sandhi = c === '一' ? 'yi' : 'bu';
      out[i].accepts = [out[i].spokenTone]; // spoken only — one correct option
    }
  }
  // Then 3-3, read off the spoken tones so the two rules compose.
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].spokenTone === 3 && out[i + 1].spokenTone === 3) {
      out[i].spokenTone = 2;
      out[i].sandhi = 'third';
      out[i].accepts = [2]; // said rising; citation 3 is the teaching contrast only
    }
  }
  return out;
}

// ── L1 → Chinese prompt gate ─────────────────────────────────────────────────
// Drills that start from native-tongue English ("Say X in Chinese", pick hanzi
// for a meaning, assemble from meaning) need a *speakable cue*, not a meta
// description. "measure word for books" / "question particle" / "(past tense)"
// are fine Library glosses and fine for hanzi→meaning recall — they break
// production prompts. Gate those words out of L1→Chinese modes; they still
// surface in recognition, grammar, and measure-word drills.
const L1_META_TYPES = new Set(['measure word', 'particle']);
const L1_META_GLOSS_RE =
  /measure\s*word|\bMW\b:?|\bparticle\b|\bsuffix\b|\bprefix\b|\bclassifier\b|aspect\s*marker|ordinal\s*prefix|plural\s*marker|adverbial\s*marker|experiential|ongoing\s*state/i;
/** Modes that show English as the prompt and ask for Chinese. */
export const L1_PRODUCE_STUDY_MODES = new Set([
  'production', 'recall-produce', 'char-pick', 'assemble-word',
]);

/**
 * First usable sense from a vocab english gloss.
 * Critical: do NOT split on `(` as a sense delimiter — many HSK particles are
 * stored as pure parentheticals like "(plural marker)", and
 * `split(/[,;(]/)[0]` yields "" (empty prompt on Look-alikes).
 */
export function primaryGloss(en) {
  const raw = String(en || '').trim();
  if (!raw) return '';
  // Whole gloss is a grammar note in parens — use the interior.
  const wrapped = raw.match(/^\((.+)\)$/);
  if (wrapped) return wrapped[1].trim();
  // First sense before comma / semicolon; drop a trailing "(…)" aside.
  const head = raw.split(/[,;]/)[0].trim();
  const stripped = head.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return stripped || head;
}

/**
 * True when `word.english` is a usable native-tongue cue for L1→Chinese drills.
 * Pure — no vocab imports beyond the word object.
 */
export function canPromptFromEnglish(word) {
  const en = String(word?.english || '').trim();
  if (!en) return false;
  const type = String(word?.type || '').toLowerCase();
  if (L1_META_TYPES.has(type)) return false;
  // Pure parenthetical grammar notes: "(past tense)", "(suggestion particle)".
  if (/^\([^)]+\)$/.test(en)) return false;
  if (L1_META_GLOSS_RE.test(en)) return false;
  return true;
}

// The example sentence the cloze drill blanks — one the segment-aware blanking
// can host cleanly (standalone token(s), not a substring of a compound, not an
// all-blank prompt). Raw includes() used to accept 想一想 / 中国-for-中 and leak
// or mis-blank the answer. Null gates the drill.
//
// The pool is walked in variety order (see orderComprehensibleSentences), not
// array order, so a word with five usable sentences doesn't blank the same one
// forever — and because the order is a pure function of the session salt, the
// renderability gate, this card and cardExampleSentence all land on the SAME
// sentence. No studiedIds here on purpose: the three call sites don't all have
// the set, and disagreeing would let the card show one sentence and speak
// another. Neutral scores make the whole pool one comparable group → pure
// variety. Walking (rather than taking the head) means a rotation that lands on
// an unblankable sentence still finds a usable one instead of dropping the drill.
export function clozeSample(word, studiedIds = null) {
  const entries = groundedExamples(word, studiedIds);
  const byId = sentences[word.id];
  const ordered = orderComprehensibleSentences(entries, {
    headword: byId ? word.id : word.hanzi,
    targetHanzi: word.hanzi,
    studiedIds: asStudiedSet(studiedIds) || undefined,
    variety: 'cloze',
  });
  return ordered.find(s => s.zh && blankAnchorTokens(s.zh, word.hanzi)) || null;
}

// EXISTENCE GATE ONLY for the sentence-listening drill — its truthiness answers
// "does this word have a sentence to play", which is all canRenderMode consumes.
// The sentence actually played is chosen inside SentenceListeningCard (with the
// learner's studied set, which isn't available here), so deliberately no variety
// rotation: rotating a value nobody displays would only invite the two to be
// mistaken for each other.
function listeningSentence(word) {
  const arr = sentences[word.id] || sentences[word.hanzi] || [];
  if (!arr.length) return null;
  return arr.find(s => s.zh && s.zh.includes(word.hanzi)) || arr[0];
}

// Focus drills whose pickPool path returns a fixed set before word selection
// (no live Endless schedule applies). See liveEndless in the runner.
const LEGACY_ENDLESS_DRILLS = new Set(['grammar', 'grammar-apply', 'next-word', 'char-discover']);

// Aimed-practice eligibility: taught in study, or graded at least once (covers
// restores that lost the `introduced` flag). Tale-seen-only words stay out.
export function isFocusDrillEligible(card) {
  return !!card && (card.introduced === true || isStudied(card));
}

// Same renderability bar pickPool uses for focused drills — shared so the picker
// can lock a drill until at least one eligible word would actually render a card.
export function canRenderStudyMode(w, mode, studiedSet) {
  // Radical exercises are retired. Parts on character cards stay; these modes
  // are never scheduled, even if an old path step still names them.
  if (mode === 'radical-quiz' || mode === 'radical-spot') return false;
  const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
  // L1→Chinese modes share the speakable-English gate (see canPromptFromEnglish).
  if (L1_PRODUCE_STUDY_MODES.has(mode) && !canPromptFromEnglish(w)) return false;
  return (
    // Near-zero: only a sentence whose other tokens are starters or studied.
    // Mature: any example. readingSample encodes that split.
    mode === 'reading'   ? !!readingSample(w, studiedSet) :
    mode === 'antonym'   ? antonymsFor(w).length > 0 :
    mode === 'synonym'   ? synonymsFor(w).length > 0 :
    mode === 'phonetics' ? !!makeMultiTonePair(w.pinyin) :
    mode === 'tone-marks' ? !!toneMarkSyllables(w) :
    mode === 'writing'   ? !!(w.hanzi && w.hanzi.length > 0) :
    mode === 'char-meaning' ? !!charMeaningTarget(w) :
    mode === 'char-discover' ? !!(w.hanzi && [...w.hanzi].length === 1) :
    mode === 'cloze'     ? !!clozeSample(w, studiedSet) :
    mode === 'measure-word' ? isMeasureWordTarget(w) :
    mode === 'context'   ? !!clozeSample(w, studiedSet) :
    mode === 'collocation' ? collocationPairsFor(w).length > 0 :
    mode === 'word-family' ? !!wordFamilyFor(w) :
    mode === 'char-disc' ? !!confusableFoilFor(w) :
    mode === 'lookalike-match' ? !!lookAlikeMatchSet(w, null, { studiedIds: studiedSet }) :
    mode === 'char-pick' ? !!pickCharDistractors(w) :
    mode === 'assemble-word' ? !!assembleWordChars(w) :
    mode === 'component-build' ? !!buildWordParts(w) :
    mode === 'grammar'   ? !!grammarInfoFor(w) :
    mode === 'grammar-apply' ? !!w?._grammarApply :
    mode === 'listen-sentence' ? !!listenSentenceSample(w, studiedSet) :
    mode === 'listen-choice' ? soundAlikeFoils(w).length >= 2 :
    mode === 'dictation' ? !!dictationChars(w) :
    mode === 'number-time' ? (isNumberTimeAnchor(w) && numberTimePrereqsStudied(w, studiedSet)) :
    mode === 'sentence-builder' ? !!sentenceBuilderSample(w, studiedSet) :
    mode === 'word-chain' ? true :
    mode === 'sentence-shadow' ? !!sentenceShadowSample(w, studiedSet) :
    mode === 'speed-reading' ? !!speedReadingSample(w, studiedSet) :
    mode === 'register' ? registerItemsFor(w).length > 0 :
    mode === 'meet-check' ? !!meetCheckOptions(w) :
    // production / recall-produce / recall / listening / … — L1 modes already
    // passed canPromptFromEnglish above; everything else defaults open.
    true
  );
}

// True when a focused launch of this study drill would serve ≥1 card. Standalone
// surfaces (bloom / tones) are always content-ready. Used by the picker so a
// drill stays locked until it has something to show — never an empty session.
export function studyDrillHasContent(drill, srsMap, hskLevels = [1, 2, 3]) {
  if (!drill || drill.launch !== 'study' || !drill.mode) return true;
  if (!srsMap) return false;
  const allowed = allowedHskLevels(hskLevels);
  if (!allowed.length) return false;
  if (drill.id === 'char-discover') {
    return pickCharFrontierWords(srsMap, { limit: 1, allowedHsk: allowed }).length > 0;
  }
  // Next word uses a fixed chain bank, so it can open before any word is studied.
  if (drill.id === 'next-word') return true;
  if (drill.mode === 'grammar') {
    return focusedGrammarStudyCards(getItemsStudied(srsMap), allowed, 1).length > 0;
  }
  const levels = new Set(allowed);
  const studiedSet = buildStudiedIdSet(srsMap);
  for (const w of vocab) {
    if (!levels.has(w.hsk)) continue;
    if (!isFocusDrillEligible(srsMap[w.id])) continue;
    if (canRenderStudyMode(w, drill.mode, studiedSet)) return true;
  }
  return false;
}

// The example a card shows ALONGSIDE its headword — recall, recall-produce,
// listening and the intro teach card, where the sentence is supporting context
// rather than the thing being drilled. Was a flat `sentences[word.id][0]`, i.e.
// the same sentence for that word forever; now rotates with the session salt.
//
// Deliberately takes no studiedIds: this exact function is called both by those
// cards (which only receive `word`) and by the runner's cardExampleSentence
// (which drives the E-key audio fallback), and the two MUST agree or a card
// would speak a sentence it isn't showing. Neutral scores also mean the whole
// pool is comparable, so every sentence gets its turn.
const ZERO_LEVEL_HANZI_MAX = 6;

function hanziContentLen(zh) {
  let n = 0;
  for (const ch of String(zh || '')) {
    if (/\p{Script=Han}/u.test(ch)) n += 1;
  }
  return n;
}

function studiedIdCount(studiedIds) {
  if (!studiedIds) return null;
  if (studiedIds instanceof Set) return studiedIds.size;
  if (Array.isArray(studiedIds)) return studiedIds.length;
  return null;
}

function asStudiedSet(studiedIds) {
  if (!studiedIds) return null;
  return studiedIds instanceof Set ? studiedIds : new Set(studiedIds);
}

/**
 * Baby-simple example for a zero / near-zero learner: HSK-1, starter or
 * already-studied tokens, one short clause. Returns null when nothing qualifies
 * — the card should then show pinyin + audio + gloss only.
 */
/**
 * Example lines whose non-target tokens are already known (studied or starter
 * glue). `studiedIds == null` returns the raw bank (tests / audio audit).
 */
export function groundedExamples(word, studiedIds = null, { maxHanzi = null } = {}) {
  if (!word) return [];
  const byId = sentences[word.id];
  const entries = byId || sentences[word.hanzi] || [];
  if (!entries.length) return [];
  const headword = byId ? word.id : word.hanzi;
  if (studiedIds == null) return entries.filter((s) => s?.zh);
  const allowed = new Set(STARTER_WORD_IDS);
  const studied = asStudiedSet(studiedIds);
  if (studied) for (const id of studied) allowed.add(id);
  allowed.add(word.id);
  const ok = [];
  entries.forEach((s, i) => {
    if (!s?.zh) return;
    const hanziLen = hanziContentLen(s.zh);
    if (maxHanzi != null && hanziLen > maxHanzi) return;
    const coverage = getLoadedSentenceVocab(headword, i);
    if (!coverage) {
      if (hanziLen <= (word.hanzi?.length || 1)) ok.push(s);
      return;
    }
    if ((coverage.unknownCount || 0) > 0) return;
    // Index lists every sense of a form; knowing any one reads it.
    // Every sense of the drilled word is exempt.
    const byHead = new Map();
    for (const id of coverage.ids) {
      const hw = VOCAB_BY_ID[id]?.hanzi ?? String(id).split('_')[0];
      if (hw === word.hanzi) continue;
      const bucket = byHead.get(hw);
      if (bucket) bucket.push(id);
      else byHead.set(hw, [id]);
    }
    for (const ids of byHead.values()) {
      if (!ids.some((id) => allowed.has(id))) return;
    }
    ok.push(s);
  });
  return ok;
}

export function pickGroundedSentence(word, studiedIds = null, {
  variety = 'grounded',
  maxHanzi = null,
  preferContains = false,
} = {}) {
  const ok = groundedExamples(word, studiedIds, { maxHanzi });
  if (!ok.length) return null;
  const byId = sentences[word.id];
  return pickComprehensibleSentence(ok, {
    headword: byId ? word.id : word.hanzi,
    targetHanzi: word.hanzi,
    studiedIds: asStudiedSet(studiedIds) || undefined,
    preferContains,
    variety,
  });
}

export function pickZeroLevelSentence(word, studiedIds = null) {
  return pickGroundedSentence(word, studiedIds, {
    variety: 'zero-level',
    maxHanzi: ZERO_LEVEL_HANZI_MAX,
  });
}

export function wordExampleSentence(word, studiedIds = null) {
  if (!word) return null;
  const n = studiedIdCount(studiedIds);
  if (n != null && n < NEWCOMER_ITEMS_STUDIED_MAX) {
    return pickZeroLevelSentence(word, studiedIds);
  }
  return pickGroundedSentence(word, studiedIds, { variety: 'example' });
}

/**
 * End-of-session "real Chinese" payoff: one example sentence from a word just
 * practiced. Prefers session words that have corpus examples; uses a stable
 * variety tag so the same session pool doesn't reshuffle on re-render.
 * Returns { word, sample } or null.
 */
export function pickSessionPayoff(pool, studiedIds) {
  if (!Array.isArray(pool) || !pool.length) return null;
  const seen = new Set();
  const words = [];
  for (const card of pool) {
    const w = card?.word;
    if (!w?.id || seen.has(w.id)) continue;
    seen.add(w.id);
    words.push(w);
  }
  // Prefer multi-character words (richer sentences) then any with examples.
  const ranked = [...words].sort((a, b) => (b.hanzi?.length || 0) - (a.hanzi?.length || 0));
  for (const w of ranked) {
    const byId = sentences[w.id];
    const entries = byId || sentences[w.hanzi] || [];
    if (!entries.length) continue;
    const sample = pickComprehensibleSentence(entries, {
      headword: byId ? w.id : w.hanzi,
      targetHanzi: w.hanzi,
      studiedIds: studiedIds || undefined,
      variety: 'payoff',
    }) || wordExampleSentence(w);
    if (sample?.zh) return { word: w, sample };
  }
  return null;
}

// Gates whether the current card shows the "E play sentence" hint: returns a
// representative example for the mode, else null. It only decides HINT
// VISIBILITY — the E key itself plays whatever sentence the card registered via
// useCardAudio. For most modes that's the same sentence; for reading /
// listen-sentence the card may display a comprehensibility-picked sentence that
// differs from this arr[0], so treat the return value as "does an example exist
// for this mode," not "the exact sentence E will play." Null when the card shows
// no example (E is a no-op there). ONLY the modes whose cards register a sentence
// return one here; every MC / writing / character card that shows no sentence
// falls through to null so the E hint stays hidden.
// number-time's utterance is GENERATED in-card (not drawn from the sentence
// store), so there's no stored sample to hand back — but the card DOES register
// replayable sentence audio, and the E/R keys + their chips only light when
// cardExampleSentence is truthy (they AND on it). This marker is that truthiness
// signal: a stable object with NO `.zh`, so the store-fallback branches
// (`else if (sample.zh) …`) stay inert and the actual playback always routes
// through the card's registered audio.sentence / audio.slow. AdminAudioFlag is
// now fed this same value (see its call site) for every mode except reading /
// listen-sentence, where the card's actual (studiedIds-aware) pick isn't
// available at this scope — that one divergence predates this helper.
const NUMBER_TIME_AUDIO_MARKER = { generated: true };
function cardExampleSentence(word, mode, isIntro, studiedIds = null) {
  if (!word) return null;
  if (isIntro) return wordExampleSentence(word, studiedIds); // same pick IntroCard renders
  switch (mode) {
    case 'cloze':
    case 'context':
      return clozeSample(word, studiedIds);
    case 'number-time':
      return NUMBER_TIME_AUDIO_MARKER;
    case 'grammar':
      return pickGroundedGrammarExamples(word, studiedIds, 1)[0] || null;
    case 'grammar-apply':
      return word?._grammarApply?.example || null;
    // recall / recall-produce / listening render exactly this pick, so the E key
    // and its hint stay in sync with the sentence on screen. reading and
    // listen-sentence choose their own (i+1, studied-set aware) sentence and
    // register it as card audio — here they only need the truthiness, as the
    // block comment above spells out.
    case 'recall':
    case 'recall-produce':
    case 'listening':
      return wordExampleSentence(word, studiedIds);
    case 'listen-sentence':
    case 'reading':
    case 'speed-reading':
    case 'sentence-shadow':
      return wordExampleSentence(word, studiedIds);
    default:
      return null; // char-meaning and all MC/writing/production cards: no example
  }
}

// Toneless base pinyin (letters only) for sound-similarity comparison.
function tonelessPinyin(py) {
  return stripTones(py).replace(/[^a-zü]/g, '');
}

// Edit distance between two short strings — used to rank sound-alike foils.
function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = a[i - 1] === b[j - 1]
        ? prev[j - 1]
        : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[n];
}

// Sound-confusable words for the listening-discrimination drill: same syllable
// count, near-identical toneless pinyin that differs SEGMENTALLY — a 1–2 edit
// difference in consonants/vowels (n/l, s/sh, -n/-ng, a single-segment swap),
// never a tone-only difference. The toneless base must actually differ
// (d >= 1): a tone-only foil (e.g. 马 mǎ vs 吗 ma, 门 mén vs 们 men) is
// unsolvable here — the drill plays one isolated word with no reference to judge
// tone against, so the audio has to uniquely identify the answer by its
// segments. Also excludes self, identical hanzi, identical audio (same full
// pinyin) and same-meaning synonyms. Closest first. Gates the drill.
export function soundAlikeFoils(word) {
  const base = tonelessPinyin(word.pinyin);
  if (!base) return [];
  const len = [...word.hanzi].length;
  const fullPy = (word.pinyin || '').toLowerCase().replace(/\s+/g, '');
  const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  const myMeaning = norm(word.english);
  const seenHanzi = new Set([word.hanzi]);
  const scored = [];
  for (const v of vocab) {
    if (v.id === word.id) continue;
    if (seenHanzi.has(v.hanzi)) continue;
    if ([...v.hanzi].length !== len) continue;
    if ((v.pinyin || '').toLowerCase().replace(/\s+/g, '') === fullPy) continue; // identical audio → unfair
    if (norm(v.english) === myMeaning) continue; // a synonym could also be "correct"
    const t = tonelessPinyin(v.pinyin);
    if (!t) continue;
    const d = editDistance(base, t);
    // d >= 1 drops tone-only twins (identical toneless base) — unsolvable for
    // isolated word audio; require an audible segmental difference of 1–2 edits.
    if (d >= 1 && d <= 2) {
      seenHanzi.add(v.hanzi);
      scored.push({ word: v, d });
    }
  }
  const nemesis = new Set(nemesisPartnerIds(word.id));
  scored.sort((a, b) => {
    const na = nemesis.has(a.word.id) ? 1 : 0;
    const nb = nemesis.has(b.word.id) ? 1 : 0;
    if (nb !== na) return nb - na;
    return a.d - b.d;
  });
  return scored.map(s => s.word);
}

// The word split into individual characters for the audio-only dictation drill.
// Only multi-character words — a single char would collapse to "pick the
// character". Null gates the drill.
export function dictationChars(word) {
  const chars = [...(word.hanzi || '')];
  return chars.length >= 2 ? chars : null;
}

// Some HSK entries are nominal-looking locations/units/direction words rather
// than countable nouns. They may be typed as noun in the source data, or may
// receive a generated 个 fallback, but asking “which classifier?” for them is
// not a solvable learner task.
const NON_COUNTABLE_MEASURE_TARGETS = new Set([
  '中',
  '前',
  '左',
  '右',
  '最后',
  '国外',
  '楼上',
  '楼下',
  '零下',
  '公里',
  '底下',
  '背后',
  '前后',
]);

function rawMeasureWordKeys(word) {
  return word?.id ? (NOUN_MW[word.id] || []) : [];
}

export function isMeasureWordTarget(word) {
  if (!word || word.type !== 'noun') return false;
  if (NON_COUNTABLE_MEASURE_TARGETS.has(word.id) || NON_COUNTABLE_MEASURE_TARGETS.has(word.hanzi)) return false;
  return rawMeasureWordKeys(word).length > 0;
}

// Measure-word keys assigned to a countable noun (first = most common), or [] —
// gates the measure-word drill, which only makes sense for nouns that take a
// classifier.
export function measureWordKeys(word) {
  return isMeasureWordTarget(word) ? rawMeasureWordKeys(word) : [];
}

// Curated collocation pairs where this word is the word that BELONGS in the
// blank (vs a plausible near-synonym foil). Gates the collocation drill.
export function collocationPairsFor(word) {
  return COLLOCATION_PAIRS.filter(p => p.correctHanzi === word.hanzi);
}

// Near-synonym families (glad / happy, learn / study, already / long since) and
// the shared meaning-option clash rule live in ./meaningFoils.js so plain .js
// builders (mockExam, PlacementCheck) share them. Re-exported here for callers
// that import them from Study.jsx.
export { glossFamilyId, isNearSynonymGloss };

/**
 * Foils that make a pick-the-character card ambiguous:
 * - Same primary English gloss (existing rule)
 * - Near-synonym English (learn / study) so both glyphs "feel" right
 * - Component-overlap (学 ⊂ 学习) *and* related meaning — without this the
 *   learner is asked to match "to learn" between 学 and 学习 with no context
 */
export function isAmbiguousCharPickFoil(target, foil) {
  if (!target || !foil || target.id === foil.id) return true;
  const norm = (s) => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  if (norm(target.english) === norm(foil.english)) return true;
  if (isNearSynonymGloss(target.english, foil.english)) return true;
  // Shared glyph of the same type is the classic 学/学习 trap even when the
  // families miss a fringe gloss.
  if (isComponentOverlap(target.hanzi, foil.hanzi)) {
    if (target.type && foil.type && target.type === foil.type) return true;
  }
  return false;
}

// Three meaning-distinct distractor words for a pick-the-character MC, preferring
// the same type and character length so the options read as parallel choices.
// Null if we somehow can't find three (effectively never). Pure-ish: the seed is
// the word, so it's stable per word across a session via useMemo.
export function pickCharDistractors(word) {
  const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  const len = [...word.hanzi].length;
  const usedEn = new Set([norm(word.english)]);
  const out = [];
  const tiers = [
    vocab.filter(v => v.id !== word.id && v.type === word.type && [...v.hanzi].length === len),
    vocab.filter(v => v.id !== word.id && [...v.hanzi].length === len),
    vocab.filter(v => v.id !== word.id),
  ];
  for (const pool of tiers) {
    for (const v of [...pool].sort(() => Math.random() - 0.5)) {
      const k = norm(v.english);
      if (usedEn.has(k) || isAmbiguousCharPickFoil(word, v)) continue;
      usedEn.add(k); out.push(v);
      if (out.length >= 3) return out;
    }
  }
  return out.length >= 3 ? out : null;
}

// A confusable (look-alike) foil for a single-character word, with its pinyin/
// meaning where known. Gates the look-alikes drill (single chars only, so the
// two options compare like-for-like).
export function confusableFoilFor(word) {
  if ([...(word.hanzi || '')].length !== 1) return null;
  const info = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
  const entry = info.find(e => e.char === word.hanzi && e.confusables.length);
  if (!entry) return null;
  const withPy = entry.confusables.filter(c => c.pinyin);
  const pool = withPy.length ? withPy : entry.confusables;
  const nemesis = new Set(nemesisPartnerIds(word.id));
  const preferred = pool.find(c => c.id && nemesis.has(c.id));
  return preferred || pool[0]; // { char, pinyin, english, id }
}

// ── Match twins (lookalike-match) ────────────────────────────────────────────
// The look-alike CLUSTER behind the Match-twins drill: a single-character word
// plus up to three of its confusable neighbours, each carrying the label the
// learner has to hand back to it. Two variants, because a cluster that can't
// field distinct English glosses can often still field distinct readings:
//   'pinyin'  → labels are readings   ('mǎi' / 'mài')
//   'meaning' → labels are glosses    ('buy' / 'sell')
// Ask for one variant to build exactly that; ask for none and it returns the
// first viable one, which is all canRenderMode needs (truthy = some variant
// works). The card asks for both and picks between the viable ones, so the same
// word can come back as either question.
//
// Labels inside a cluster must be DISTINCT: two members reading `jì` would make
// an all-or-nothing grade unwinnable by knowledge alone, so a duplicate-label
// foil is dropped rather than shown.
//
// Familiarity: known foils (studied / seen vocab, or Characters-map status) are
// preferred. A single unknown foil is OK for a 1v1 pair, but once any known foil
// is available we never pad the grid with strangers — 4 tabs of which you only
// know 1 is frustrating, not pedagogical.
export const LOOKALIKE_MATCH_VARIANTS = ['pinyin', 'meaning'];
export const LOOKALIKE_MATCH_MAX = 4;

// Cap meaning labels so a long gloss ("measure word for mountains") doesn't
// wrap five lines under a ~80px CharTile column. Pinyin never hits this.
const LOOKALIKE_MEANING_MAX_LEN = 16;

const LOOKALIKE_KNOWN_STATUSES = new Set(['exposed', 'learning', 'learned']);

// The one short label a cluster member shows for a variant (first sense only —
// "buy; purchase" would swamp a tab), or null when that member can't be labelled.
function lookAlikeLabel(member, variant) {
  const raw = variant === 'pinyin' ? member?.pinyin : member?.english;
  const label = (variant === 'pinyin'
    ? (raw || '').split(/[,;(]/)[0].trim()
    : primaryGloss(raw)) || null;
  if (!label) return null;
  if (variant === 'meaning' && label.length > LOOKALIKE_MEANING_MAX_LEN) return null;
  return label;
}

function lookAlikeFoilKnown(foil, { srsMap, statusMap, studiedIds } = {}) {
  if (!foil) return false;
  if (foil.id && studiedIds?.has?.(foil.id)) return true;
  if (foil.id && srsMap) {
    const card = srsMap[foil.id];
    if (isStudied(card) || isWordSeen(card)) return true;
  }
  if (statusMap) {
    const st = statusMap.get(foil.char);
    if (LOOKALIKE_KNOWN_STATUSES.has(st)) return true;
  }
  // No learner context at all (unit tests): vocab-backed foils count as known
  // enough to build a full cluster; bare components do not. An empty studiedIds
  // Set is still learner context — do not treat strangers as known.
  if (!srsMap && !statusMap && studiedIds == null && foil.id && VOCAB_BY_ID[foil.id]) {
    return true;
  }
  return false;
}

/**
 * @param {object} word
 * @param {string|null} [variant]
 * @param {{ srsMap?: object, statusMap?: Map, studiedIds?: Set }} [opts]
 */
export function lookAlikeMatchSet(word, variant = null, opts = {}) {
  const hanzi = word?.hanzi || '';
  if ([...hanzi].length !== 1) return null;             // single characters only
  const entry = getConfusablesForWord(hanzi, VOCAB_BY_ID).find(e => e.char === hanzi);
  if (!entry?.confusables?.length) return null;

  let srsMap = opts.srsMap;
  let statusMap = opts.statusMap;
  const studiedIds = opts.studiedIds;
  if (srsMap == null && studiedIds == null) {
    try { srsMap = loadGame()?.srsMap || null; } catch { srsMap = null; }
  }
  if (statusMap == null && srsMap) {
    try { statusMap = buildStatusMap(srsMap); } catch { statusMap = null; }
  }
  const knownOpts = { srsMap, statusMap, studiedIds };

  const nemesis = new Set(nemesisPartnerIds(word.id, srsMap));
  const foils = [...entry.confusables].sort((a, b) => {
    const na = a.id && nemesis.has(a.id) ? 1 : 0;
    const nb = b.id && nemesis.has(b.id) ? 1 : 0;
    if (nb !== na) return nb - na;
    const ka = lookAlikeFoilKnown(a, knownOpts) ? 1 : 0;
    const kb = lookAlikeFoilKnown(b, knownOpts) ? 1 : 0;
    if (kb !== ka) return kb - ka;
    return (CHAR_BY_GLYPH[b.char] ? 1 : 0) - (CHAR_BY_GLYPH[a.char] ? 1 : 0);
  });
  const gloss = lookAlikeLabel(word, 'meaning');
  for (const v of (variant ? [variant] : LOOKALIKE_MATCH_VARIANTS)) {
    const own = lookAlikeLabel(word, v);
    if (!own) continue;                                  // target itself unlabelled
    const usedChars = new Set([hanzi]);
    const usedLabels = new Set([own.toLowerCase()]);
    const chars = [{ char: hanzi, pinyin: word.pinyin || null, english: gloss, id: word.id, label: own }];
    let knownFoils = 0;
    let unknownFoils = 0;
    for (const f of foils) {
      if (chars.length >= LOOKALIKE_MATCH_MAX) break;
      const label = lookAlikeLabel(f, v);
      if (!label || usedChars.has(f.char) || usedLabels.has(label.toLowerCase())) continue;
      const known = lookAlikeFoilKnown(f, knownOpts);
      // Known foils always welcome. One unknown foil is OK only for a 1v1 pair
      // when no known neighbour exists yet — never pad a known cluster.
      if (!known) {
        if (knownFoils > 0 || unknownFoils >= 1) continue;
      }
      usedChars.add(f.char);
      usedLabels.add(label.toLowerCase());
      chars.push({
        char: f.char, pinyin: f.pinyin || null, english: lookAlikeLabel(f, 'meaning'),
        id: f.id || null, label,
      });
      if (known) knownFoils += 1;
      else unknownFoils += 1;
    }
    if (chars.length >= 2) return { chars, variant: v };
  }
  return null;
}

// Personal-confusion foils the learner has actually logged for this word (and the
// reverse direction — if A was confused for B, B is just as much a trap). Reads
// the same `confusedWith: { [otherVocabId]: count }` data the Library "Mixed-up"
// filter and rateWord use, sourced from the persisted save. Returns vocab ids
// ordered by miss-count (highest first). Empty when there's no logged confusion.
// Cheap localStorage read; callers run it once per word inside a useMemo([word.id]).
function loggedConfusedIdsFor(word) {
  let srsMap = null;
  try { srsMap = loadGame()?.srsMap || null; } catch { srsMap = null; }
  if (!srsMap) return [];
  const counts = new Map();
  const bump = (id, n) => { if (id && id !== word.id && n > 0) counts.set(id, (counts.get(id) || 0) + n); };
  // Forward: this word's own confusedWith map.
  const own = srsMap[word.id]?.confusedWith;
  if (own) for (const [otherId, n] of Object.entries(own)) bump(otherId, n);
  for (const id of nemesisPartnerIds(word.id, srsMap)) bump(id, 2);
  // Reverse: any other word that logged confusion *with* this word.
  for (const [id, entry] of Object.entries(srsMap)) {
    if (id === word.id) continue;
    const n = entry?.confusedWith?.[word.id];
    if (n > 0) bump(id, n);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

// Pick ONE confusable distractor for a multiple-choice question, so every MC drill
// doubles as passive look-alike training — without turning the whole question into
// a look-alike test (the cap is enforced by callers requesting a single foil).
// Priority: (a) the learner's own logged confusedWith foils for this word, then
// (b) curated look-alike characters from CONFUSABLE_MAP. Returns the chosen vocab
// entry, or null when no eligible confusable exists (caller keeps its random
// fallback). `exclude` is the set of ids already used (the correct answer(s), the
// word itself, and any answer-equivalents) — never returns one of those.
//
// Word-level drills only: options must be real, selectable vocab, so a foil that's
// a sub-character component (id:null in the confusable map) is skipped here. For
// char-level glyph drills (the Look-alikes drill), use confusableFoilFor instead —
// this helper is not stacked on top of that drill.
export function confusableVocabDistractor(word, exclude) {
  const ex = exclude instanceof Set ? exclude : new Set(exclude || []);
  const usedHanzi = new Set();
  for (const id of ex) { const v = VOCAB_BY_ID[id]; if (v) usedHanzi.add(v.hanzi); }
  usedHanzi.add(word.hanzi);

  // (a) Learner's logged personal confusions — must resolve to real vocab that
  // isn't excluded and isn't written identically to the prompt/answer.
  for (const id of loggedConfusedIdsFor(word)) {
    if (ex.has(id)) continue;
    const v = VOCAB_BY_ID[id];
    if (v && !usedHanzi.has(v.hanzi)) return v;
  }

  // (b) Curated look-alike characters for any character of the word. getConfusables
  // gives back each foil's matched vocab id (null for sub-character components,
  // which can't be a word option) — keep only those with a real id.
  const info = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
  const ranked = [];
  for (const e of info) {
    for (const cf of e.confusables) {
      if (!cf.id) continue;              // sub-character component → not a word option
      if (ex.has(cf.id)) continue;       // never the correct answer / already used
      const v = VOCAB_BY_ID[cf.id];
      if (!v || usedHanzi.has(v.hanzi)) continue;
      ranked.push(v);
    }
  }
  if (!ranked.length) return null;
  // Pick deterministically-randomly so order is stable inside the caller's
  // useMemo (the caller seeds randomness off word.id via its own shuffle).
  return ranked[Math.floor(Math.random() * ranked.length)];
}

// The first character of this word that maps to a known radical, with that
// radical's definition. Gates the radical-recall drill.
export function radicalForWord(word) {
  for (const ch of (word.hanzi || '')) {
    const keys = getRadicalsForChar(ch);
    if (keys.length && RADICAL_DEFS[keys[0]]) return { char: ch, def: RADICAL_DEFS[keys[0]] };
  }
  return null;
}

// A curated lexical family this word belongs to, with ≥3 resolvable members —
// enough to show 3 family members + 1 intruder. Gates the word-family drill.
export function wordFamilyFor(word) {
  for (const f of (FAMILY_MAP.get(word.id) || [])) {
    const members = f.members.map(id => VOCAB_BY_ID[id]).filter(Boolean);
    if (members.length >= 3) return { family: f, members };
  }
  return null;
}

// Variant forms with the same meaning (the "also written as" pairs) — gates the
// synonym drill.
export function synonymsFor(word) {
  return (SYNONYM_MAP.get(word.id) || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
}

// ── Numbers & time (number-time) ─────────────────────────────────────────────
// Anchor words that drive the number/time dictation drill, each with the OTHER
// words it needs studied before its rich category (time/date/price/weekday) can
// be generated. The category comes from numberDictation.js; the prereqs are
// layered on here (Study owns gating). The core digits gate every category — a
// number can't be read without them — and the richer categories add their own
// words (点 for time, 月+号 for a date, 块 for a price, 星期 for a weekday).
const NUMBER_TIME_PREREQ = {
  number: [],
  time: ['点_oclock'],
  date: ['月', '号_date'],
  price: ['块_mw'],
  weekday: ['星期'],
  year: ['年'],
  temperature: ['度_degree'],
  age: ['岁'],
};
const NUMBER_TIME_ANCHORS = new Map(
  Object.entries(NUMBER_TIME_CATEGORY).map(([id, category]) => [
    id,
    { category, prereqIds: [...NUMBER_TIME_PREREQ[category], ...NUMBER_TIME_DIGITS] },
  ]),
);
function isNumberTimeAnchor(word) {
  return NUMBER_TIME_ANCHORS.has(word.id);
}
// Are all of the anchor's prerequisite words (digits + its category words) among
// the learner's studied set? Gates the drill so a number is never dictated before
// the learner can read its digits, nor a date before 月/号 are known.
function numberTimePrereqsStudied(word, studiedSet) {
  const a = NUMBER_TIME_ANCHORS.get(word.id);
  if (!a || !studiedSet) return false;
  return a.prereqIds.every(id => studiedSet.has(id));
}

// ── Sentence builder (sentence-builder) ──────────────────────────────────────
// The word-order drill: a comprehensible sentence whose tokens segment into 3–8
// word tiles, with punctuation only at the end (an internal comma would make the
// "correct order" ambiguous). Punctuation is NEVER a tile — it's appended
// statically after the assembled words. Returns the chosen sentence, its ordered
// word tiles, and the trailing punctuation; null gates the drill.
// Walks the pool in variety order and returns the FIRST sentence that satisfies
// every tile constraint, rather than testing only the top-ranked one — so the
// rotation adds variety without ever costing the drill a word it used to be able
// to render. Gate and card call this identically, so they agree.
export function sentenceBuilderSample(word, studiedIds = null) {
  const entries = groundedExamples(word, studiedIds);
  const byId = sentences[word.id];
  const headword = byId ? word.id : word.hanzi;
  const ordered = orderComprehensibleSentences(entries, {
    headword, targetHanzi: word.hanzi, studiedIds, preferContains: true, variety: 'sentence-builder',
  });
  for (const sample of ordered) {
    if (!sample?.zh) continue;
    const tokens = segmentSentence(sample.zh);
    // Every non-punct token must be a real vocab word (no out-of-vocab tiles).
    if (tokens.some(t => t.type === 'unknown')) continue;
    const wordTokens = tokens.filter(t => t.type === 'word');
    if (wordTokens.length < 3 || wordTokens.length > 8) continue;
    // Punctuation must be trailing only — no word token may follow the first punct.
    const firstPunct = tokens.findIndex(t => t.type === 'punct');
    if (firstPunct !== -1 && tokens.slice(firstPunct).some(t => t.type === 'word')) continue;
    const trailing = tokens.filter(t => t.type === 'punct').map(t => t.text).join('');
    const tiles = wordTokens.map(t => t.text);
    return { sample, tiles, trailing, alternates: altOrdersFor(sample.zh, tiles) };
  }
  return null;
}

// True when two tile arrays hold exactly the same tile texts with the same
// multiplicities — i.e. one is a reordering of the other, nothing added or lost.
function sameTileMultiset(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const counts = new Map();
  for (const t of a) counts.set(t, (counts.get(t) || 0) + 1);
  for (const t of b) {
    const n = counts.get(t) || 0;
    if (n === 0) return false;
    counts.set(t, n - 1);
  }
  return true;
}

// Extra tile orders that are ALSO correct for this sentence. Chinese word order
// is genuinely flexible in places (a time adverbial may sit after the subject or
// be fronted before it), and the drill used to mark every such reordering wrong.
//
// These are looked up, never inferred: SENTENCE_ALT_ORDERS is offline-generated,
// human-reviewed static data keyed by the exact `zh` string. A runtime heuristic
// would risk crediting a genuinely ungrammatical reordering (fronting a duration
// complement in 我们放假三天。, or splitting the single NP subject 这个星期), and a
// wrong "Correct!" teaches bad grammar. zh-keying also fails CLOSED: edit a
// sentence's text and its entry simply orphans, reverting to strict grading.
//
// The multiset guard is the second half of failing closed: a stored alternate is
// only trusted when it is an exact permutation of the tiles this call actually
// produced, so drift between segmentSentence and the data generator's
// tokenization (or a bad data entry) discards the alternate instead of grading
// against tiles the learner never had.
// `table` is injectable for tests only — production always uses the shipped data.
export function altOrdersFor(zh, tiles, table = SENTENCE_ALT_ORDERS) {
  const stored = table[zh];
  if (!Array.isArray(stored)) return [];
  return stored.filter(alt => sameTileMultiset(alt, tiles));
}

// Grade a placed tile order against the correct order, plus any reviewed
// alternate orders that are also correct (see altOrdersFor). Returns:
//   correct   — the placement matched ANY accepted candidate exactly
//   misplaced — per-position mask for tinting the reveal, computed against the
//               CLOSEST candidate (fewest positional mismatches), so a near-miss
//               on a valid alternate tints fewer tiles than canonical-only would.
//               Canonical wins ties, so behaviour is unchanged without alternates.
//   matched   — 'canonical' | 'alternate' | null (null when not correct), so the
//               card can say "that order works too" instead of "one correct order".
// Exported for unit testing. `acceptedOrders` is optional — 2-arg callers keep
// today's strict behaviour.
export function gradeSentenceBuilder(placedTiles, correctTiles, acceptedOrders = []) {
  const placed = Array.isArray(placedTiles) ? placedTiles : [];
  const candidates = [correctTiles, ...(Array.isArray(acceptedOrders) ? acceptedOrders : [])]
    .filter(c => Array.isArray(c));
  let matched = null;
  let best = null;
  candidates.forEach((cand, ci) => {
    const misplaced = cand.map((t, i) => placed[i] !== t);
    // Count surplus placed tiles too, so an over-long placement can't look closer.
    const misses = misplaced.reduce((n, m) => n + (m ? 1 : 0), 0)
      + Math.max(0, placed.length - cand.length);
    if (misses === 0 && matched == null) matched = ci === 0 ? 'canonical' : 'alternate';
    if (best == null || misses < best.misses) best = { misses, misplaced };
  });
  return {
    correct: matched != null,
    misplaced: best ? best.misplaced : [],
    matched,
  };
}

// ── Sentence shadow (sentence-shadow) ────────────────────────────────────────
// Hear a whole sentence, repeat it aloud, self-rate speaking. Gated exactly like
// sentence-listening: a comprehensible sentence must exist for the word.
function sentenceShadowSample(word, studiedIds = null) {
  return pickGroundedSentence(word, studiedIds, {
    variety: 'sentence-shadow',
    preferContains: true,
  });
}

// Speed reading — flash a sentence on a timer; learner reads aloud (self-rate).
// Same content gate as reading / sentence-shadow; distinct variety salt.
export function speedReadingSample(word, studiedIds = null) {
  return pickGroundedSentence(word, studiedIds, {
    variety: 'speed-reading',
    preferContains: true,
  });
}

// ── Reading / sentence-listening picks ───────────────────────────────────────
// ReadingCard and SentenceListeningCard used to inline these picks in a useMemo,
// which meant there was no shared, callable answer to "which sentence did that
// card actually show?" — so nothing outside the card could reason about it.
// Extracted on the clozeSample / sentenceShadowSample pattern: the card and
// sessionShownSentenceZh call the SAME function with the same arguments, so the
// two can't drift. Behaviour is byte-for-byte what the cards did inline.

/** The sentence the reading drill puts on screen. */
export function readingSample(word, studiedIds = null) {
  if (!word) return null;
  const n = studiedIdCount(studiedIds);
  if (n != null && n < NEWCOMER_ITEMS_STUDIED_MAX) {
    return pickZeroLevelSentence(word, studiedIds);
  }
  return pickGroundedSentence(word, studiedIds, { variety: 'reading' });
}

/**
 * The sentence the sentence-listening drill plays: prefers one the learner
 * mostly knows (i+1) among those containing the target word.
 */
export function listenSentenceSample(word, studiedIds = null) {
  if (!word) return null;
  return pickGroundedSentence(word, studiedIds, {
    variety: 'listen-sentence',
    preferContains: true,
  });
}

/**
 * Every literal sentence string this session's cards actually put on screen.
 *
 * Records which example sentences this session actually put on screen.
 * Kept so a future level-relative hard mix can exclude lines already shown.
 *
 * Resolution is deterministic rather than tracked at runtime: every sentence-
 * bearing mode already funnels through one pure, session-salted helper
 * (wordExampleSentence / readingSample / listenSentenceSample /
 * sentenceShadowSample / speedReadingSample / clozeSample /
 * sentenceBuilderSample / grammarInfoFor), and this walks the pool calling those
 * same helpers with the same arguments the runner hands the cards. Modes that
 * show no sentence (every MC / writing / character card) contribute nothing.
 *
 * `introducedIds` is the runner's frozen introducedAtStart set: a word outside
 * it opens on a teach card, which shows wordExampleSentence whatever its own
 * mode is — so both are excluded for those words.
 *
 * @returns {Set<string>} zh strings already shown this session.
 */
export function sessionShownSentenceZh(pool, studiedIds = null, { introducedIds = null } = {}) {
  const shown = new Set();
  const add = (s) => { if (s?.zh) shown.add(s.zh); };
  for (const card of pool || []) {
    const w = card?.word;
    if (!w?.id) continue;
    const mode = card.mode;
    if (mode === 'char-discover' || (introducedIds && !introducedIds.has(w.id))) {
      add(wordExampleSentence(w, studiedIds)); // IntroCard's example, shown before the mode card
    }
    switch (mode) {
      case 'recall':
      case 'recall-produce':
      case 'listening':
        add(wordExampleSentence(w, studiedIds));
        break;
      case 'reading':
        add(readingSample(w, studiedIds));
        break;
      case 'listen-sentence':
        add(listenSentenceSample(w, studiedIds));
        break;
      case 'sentence-shadow':
        add(sentenceShadowSample(w, studiedIds));
        break;
      case 'speed-reading':
        add(speedReadingSample(w, studiedIds));
        break;
      case 'cloze':
      case 'context':
        add(clozeSample(w, studiedIds));
        break;
      case 'sentence-builder':
        add(sentenceBuilderSample(w, studiedIds)?.sample);
        break;
      case 'grammar':
        // Curated grammar examples live in their own corpus, but a duplicate
        // string would read as a repeat all the same.
        for (const ex of pickGroundedGrammarExamples(w, studiedIds)) add(ex);
        break;
      default:
        break;
    }
  }
  return shown;
}

/** Seconds to read aloud — scales with character count, clamped for mobile sessions. */
export function speedReadingSeconds(zh) {
  const n = typeof zh === 'string' ? [...zh].filter((ch) => /[\u3400-\u9fff]/.test(ch)).length : 0;
  return Math.min(12, Math.max(4, Math.round(3.2 + n * 0.38)));
}

// ── Register (register) ──────────────────────────────────────────────────────
// Curated "which near-synonym fits this situation?" items attached to this word
// as their anchor headword. Gates the register drill.
//
// NOTE the anchor is a HANZI, not a vocab id: every meaning-entry of a polysemous
// anchor (会_meet / 会_can / 会_will, 能_can / 能_energy, 号_number / 号_date) shares
// one item list. That is deliberate — the register distinction lives in the
// character, not the sense — but it means the pool, which is keyed by meaning id,
// must dedupe register cards per session (see registerItemsUsed in pickPool).
export function registerItemsFor(word) {
  return REGISTER_PAIRS.filter(p => p.anchorHanzi === word.hanzi);
}

// The ONE register item a word resolves to for the life of this session — the
// named resolver the gate, the card and the pool's dedup all call, so "which
// question did that card ask?" has a callable answer (same rule as the sentence
// resolvers above). Rotates on the session variety salt rather than Math.random()
// so it can't change between the pool's dedup pass and the card's render, and so
// an anchor with several items (两) shows a different one next session instead of
// re-rolling on every remount. Keyed by HANZI to match registerItemsFor: two
// meaning-entries of 会 must resolve to the same item or the dedup can't see them
// as the duplicate they are.
export function registerSample(word) {
  const items = registerItemsFor(word);
  if (!items.length) return null;
  if (items.length === 1) return items[0];
  return items[sessionVarietyHash(`register:${word.hanzi}`) % items.length];
}

// Pool selection mirrors the real app's Smart Mix at minimal scale.
// Priority is overdue cards, then any due, then fresh-but-studied, then new.
// Focusing (optional, mutually exclusive) narrows the card modes:
//   `focusDrill` — a drill id; forces every card to that one drill's mode.
//   `focusSkill` — a skill key; blends the live drills tagged to that skill
//                  (e.g. Reading mixes 'reading' and 'antonym'), so "Mixed
//                  Reading" still trains the whole skill, not just one drill.
// Either way, words where none of the focus modes can render are dropped.
// `weakOnly` (optional) restricts the pool to struggling words (isStruggling).
// `refreshOnly` (optional) restricts it to forgotten words (isWordForgotten) —
// the "To refresh" set, so the count Home shows and this session's pool agree.
// `singleWordId` (optional) builds a short multi-skill mini-drill on one word.
// Exported for unit testing (see Study.refresh-pool.test.jsx). The refreshOnly
// branch is the regression surface: a forgotten word has every track lapsed to
// reps 0, which the due/fresh blend structurally excludes.

// --- Smart Mix variety knobs (studied-due selection & writing pacing) ---
// A word graded within this window is DEMOTED (not excluded) in the studied-due
// ranking so back-to-back sessions don't re-serve what the learner just saw. SRS
// debt overrides it (see OVERDUE_MARGIN_MS): freshness never starves a real review.
const RECENT_SEEN_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours
// A word overdue by MORE than this margin is "genuinely overdue" — real SRS debt.
// Such words ignore the recently-seen cooldown and are force-included in the sample,
// so overdue reviews virtually always surface even if the learner touched them today.
const OVERDUE_MARGIN_MS = 12 * 60 * 60 * 1000; // 12 hours
// Widen the studied-due candidate window to this multiple of the per-session target,
// then sample the target from it biased toward most-overdue. Mirrors the writing
// bonus-batch window (srs.js) and the refreshOnly shuffle: a larger draw pool means
// consecutive sessions rotate through different due words instead of the same top-N.
const STUDIED_WINDOW_FACTOR = 1.75;
// At most this many writing cards per session, deduplicated by HANZI (never twice for
// the same character string — two meaning-entries of 好 would re-trace identical strokes).
const WRITING_PER_SESSION_CAP = 2;
// Odds a hanzi-bearing word with an unstarted writing track earns its first writing rep
// (lowered from 0.25 so writing spreads across more distinct characters; the cap bounds it).
const WRITING_PROMOTE_P = 0.15;

// --- Phonetics blend (Layer 2) knobs ---
// Word-anchored tone-pair practice folded LIGHTLY into Smart Mix. At most this many
// phonetics cards land per session via the blend: it caps the injected card (a plain,
// non-due studied card converted into one tone-pair card) and — for a newcomer only —
// also clamps naturally-due phonetics, so a run of due phonetics tracks can't flood a
// gentle session. A veteran's due phonetics reviews stay UNCAPPED (never demoted); a
// natural phonetics card simply consumes the cap and thereby pre-empts the injection.
const PHONETICS_PER_SESSION_CAP = 1;
// The blend stays OFF until the learner has this many distinct studied words, so brand-new
// accounts see no phonetics at all (gates both the newcomer pass-through and the injection).
const PHONETICS_MIN_STUDIED = 5;
// Odds a plain, non-due studied card is converted into the session's one phonetics card.
// Chosen so a newcomer with no phonetics reps still reliably meets tone pairs (the cap,
// not this probability, is what keeps it to a single card).
const PHONETICS_INJECT_P = 0.4;
// When a particle/prep can host GrammarCard, occasionally prefer it over another
// reading skin so patterns show up in Smart Mix without a separate GrammarSrs.
const GRAMMAR_INJECT_P = 0.45;

// --- Newcomer "slow lift-off" knobs (default Smart Mix only) ---
// Until the learner has this many distinct STUDIED items, the default Smart Mix runs a
// gentler flavour: curated fresh ordering, a hard cap on brand-new words per session,
// and only the three easiest skills (recall/reading/listening). At/above this threshold
// behaviour is byte-identical to the legacy path. Chosen ≤ 15 so it never trips the
// existing suites (which study 20–30 words) and stays within the first ~HSK-1 sitting.
// Full funnel policy: docs/LEARNING_FUNNEL.md (introduce → learning → learned).
const NEWCOMER_ITEMS_STUDIED_MAX = 15;
// Below this, the tightest new-word cap; between it and the max, the looser cap.
const NEWCOMER_RAMP_STEP = 6;
const NEWCOMER_FRESH_CAP_EARLY = 3; // itemsStudied < 6 → at most 3 brand-new words
const NEWCOMER_FRESH_CAP_MID = 5;   // 6 ≤ itemsStudied < 15 → at most 5 brand-new words
// A newcomer session is never shorter than this (a truly-zero account still gets a
// real first sitting even though its new-word cap is only 3). Studied/introduced words
// fill first; fresh words are allowed past the cap only to reach this floor.
const NEWCOMER_MIN_SESSION = 6;
// When Learning stock is elevated/overloaded, raise the studied share so digestion
// slots aren't eaten by the legacy 30% fresh fill (see learningStockStats).
const STUDIED_SHARE_HEALTHY = 0.7;
const STUDIED_SHARE_ELEVATED = 0.85;
const STUDIED_SHARE_OVERLOAD = 0.92;
// Legacy long extra mix. Today's path-complete CTA is endless + postPathExtra
// (Settings length, leftover time). These stay only for the unused extraSmartMix flag.
export const EXTRA_SMART_MIX_LENGTH = 80;
export const EXTRA_SMART_MIX_MIN = 50;
export const EXTRA_SMART_MIX_MAX = 100;
// Small chunks so each Endless top-up re-reads live progress. The runner keeps
// ~2 cards of headroom, so three is enough to refill without a long blind queue.
const ENDLESS_CHUNK = 3;
// The skills a newcomer's default Smart Mix may assign. The core three are always
// allowed; reading only when readingSample finds a line of known tokens (starters
// or studied). Phonetics is allowed too but only once the learner has a small footing
// (itemsStudied ≥ PHONETICS_MIN_STUDIED, enforced in the gate below) and is held to a
// hard per-session cap — see the phonetics blend (Layer 2). Production (Say it)
// is in the week-1 mix so the first sittings are not only recognition MC.
const NEWCOMER_MODES = new Set(['recall', 'reading', 'listening', 'phonetics', 'production']);

// Weighted shuffle (Efraimidis–Spirakis): higher weight → likelier to sort earlier.
// key = -ln(U)/w, ascending. Pure per call except for Math.random (the whole point —
// a fresh order each session). Used to bias the studied sample toward most-overdue.
function weightedShuffle(items, weightFn) {
  return items
    .map((x) => ({ x, key: -Math.log(Math.random() + 1e-9) / Math.max(1e-6, weightFn(x)) }))
    .sort((a, b) => a.key - b.key)
    .map((o) => o.x);
}

const NEMESIS_MODES = ['listen-choice', 'char-disc', 'lookalike-match'];
const NEMESIS_STEAL_SKILLS = new Set(['writing', 'production', 'phonetics']);

function skillTrackDue(srsMap, wordId, skill, now) {
  const sk = srsMap?.[wordId]?.[skill];
  return !!(sk && (sk.repetitions || 0) > 0 && sk.nextReview && sk.nextReview <= now);
}

/** Discrimination mode that can actually show `partnerId` as the foil. */
function nemesisModeForPair(word, partnerId, itemsStudied, studiedSet) {
  if (!word || !partnerId) return null;
  if (LISTEN_CHOICE_DRILL && isDrillUnlocked(LISTEN_CHOICE_DRILL, itemsStudied)
      && canRenderStudyMode(word, 'listen-choice', studiedSet)
      && soundAlikeFoils(word).some((f) => f.id === partnerId)) {
    return 'listen-choice';
  }
  if (CHAR_DISC_DRILL && isDrillUnlocked(CHAR_DISC_DRILL, itemsStudied)
      && canRenderStudyMode(word, 'char-disc', studiedSet)) {
    const foil = confusableFoilFor(word);
    if (foil?.id === partnerId) return 'char-disc';
    const info = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
    if (info.some((e) => e.confusables.some((c) => c.id === partnerId && c.pinyin))) {
      return 'char-disc';
    }
  }
  if (LOOKALIKE_MATCH_DRILL && isDrillUnlocked(LOOKALIKE_MATCH_DRILL, itemsStudied)
      && canRenderStudyMode(word, 'lookalike-match', studiedSet)) {
    const set = lookAlikeMatchSet(word, null, { studiedIds: studiedSet });
    if (set?.chars.some((c) => c.id === partnerId)) return 'lookalike-match';
  }
  return null;
}

/**
 * One confused-pair card per Smart Mix sitting. Reskins an in-pool member when
 * a due reading/listening track (or no competing due steal) can carry it;
 * otherwise swaps a non-overdue slot.
 */
export function injectNemesisCard(cards, {
  srsMap = {},
  itemsStudied = 0,
  now = Date.now(),
  studiedSet = null,
} = {}) {
  if (!Array.isArray(cards) || cards.length === 0) return cards;
  const pairs = collectLearnedPairs(srsMap);
  if (!pairs.length) return cards;
  const next = cards.slice();
  const byId = new Map(next.map((c, i) => [c.word.id, i]));

  const pick = (wordId, partnerId) => {
    const word = VOCAB_BY_ID[wordId];
    if (!word) return null;
    const mode = nemesisModeForPair(word, partnerId, itemsStudied, studiedSet);
    if (!mode) return null;
    for (const steal of NEMESIS_STEAL_SKILLS) {
      if (skillTrackDue(srsMap, wordId, steal, now)) return null;
    }
    const listeningDue = skillTrackDue(srsMap, wordId, 'listening', now);
    const readingDue = skillTrackDue(srsMap, wordId, 'reading', now);
    if (mode === 'listen-choice' && listeningDue) return { word, mode };
    if ((mode === 'char-disc' || mode === 'lookalike-match') && readingDue) return { word, mode };
    const recallDue = skillTrackDue(srsMap, wordId, 'recall', now);
    if (recallDue && !listeningDue && !readingDue) return null;
    return { word, mode };
  };

  for (const pair of pairs) {
    for (const [a, b] of [[pair.wordIdA, pair.wordIdB], [pair.wordIdB, pair.wordIdA]]) {
      const chosen = pick(a, b);
      if (!chosen) continue;
      const idx = byId.get(a);
      if (idx == null) continue;
      const currentSkill = modeToSkill(next[idx].mode);
      if (skillTrackDue(srsMap, a, currentSkill, now)
          && currentSkill !== modeToSkill(chosen.mode)
          && NEMESIS_STEAL_SKILLS.has(currentSkill)) {
        continue;
      }
      next[idx] = { word: chosen.word, mode: chosen.mode };
      return next;
    }
  }

  for (const pair of pairs) {
    for (const [a, b] of [[pair.wordIdA, pair.wordIdB], [pair.wordIdB, pair.wordIdA]]) {
      if (byId.has(a)) continue;
      const chosen = pick(a, b);
      if (!chosen) continue;
      const replaceAt = next.findIndex((c) => {
        if (NEMESIS_MODES.includes(c.mode) || c.mode === 'bloom-taste') return false;
        const card = srsMap[c.word.id];
        if (!card) return true;
        let minNext = Infinity;
        for (const s of SKILLS) {
          const sk = card[s.key];
          if (sk && sk.repetitions > 0 && sk.nextReview && sk.nextReview < minNext) {
            minNext = sk.nextReview;
          }
        }
        if (!Number.isFinite(minNext)) return true;
        return (now - minNext) <= OVERDUE_MARGIN_MS;
      });
      if (replaceAt < 0) continue;
      next[replaceAt] = { word: chosen.word, mode: chosen.mode };
      return next;
    }
  }
  return next;
}

export function pickPool(hskLevels, srsMap, count = 12, focusSkill = null, weakOnly = false, singleWordId = null, focusDrill = null, refreshOnly = false, options = {}) {
  // New session → new example-sentence rotation, so a word's example isn't the
  // one the learner already memorised. Re-seeded HERE, before any renderability
  // gate runs, and never again during the session: the gate below, the cards it
  // produces, and the runner's audio helpers all resolve a word to the same
  // sentence for as long as this pool is on screen. (The pool itself is built
  // once per session — see the frozen-snapshot useMemo in the runner.)
  // Endless top-ups pass options.endless and skip this: they run mid-session,
  // and a new salt would change sentences on cards already queued or on screen.
  if (!options.endless) rerollSentenceVariety();

  // Single-word focus: drill one word across its lightweight renderable skills
  // (recall always, + reading if it has a sentence, + listening, + phonetics if
  // a tone pair is possible). Heavier Writing/Production are left out to keep
  // the mini-session snappy.
  // Levels the user may actually study, honouring HSK selection + paywall.
  const allowed = allowedHskLevels(hskLevels);
  // Cumulative items studied drives which drills and grammar rules the learner has unlocked.
  const itemsStudied = getItemsStudied(srsMap);
  // A newcomer stays on HSK 1 even with HSK 1–3 selected (taleOrder.js): their
  // brand-new words and starters come from HSK 1 until the starters are met.
  const keepHsk1 = keepNewcomerOnHsk1(allowed, srsMap, itemsStudied, {
    starterIds: STARTER_WORD_IDS, newcomerMax: NEWCOMER_ITEMS_STUDIED_MAX,
  });
  const freshLevels = keepHsk1 ? [1] : allowed;
  const starterIds = starterIdsForLevels(freshLevels);
  const starterRank = new Map(starterIds.map((id, i) => [id, i]));
  const starterRankOf = (w) => (starterRank.has(w.id) ? starterRank.get(w.id) : Infinity);
  // After the starters, brand-new words follow the closest locked tale (taleOrder.js)
  // so each few sessions open a story. Built lazily: only sessions that draw fresh
  // words pay for the tale scan.
  let taleRank = null;
  const taleRankOf = (w) => {
    if (!taleRank) {
      taleRank = taleLedFreshRank(srsMap, {
        levels: freshLevels,
        isFresh: (id) => !srsMap?.[id] && freshLevels.includes(Number(VOCAB_BY_ID[id]?.hsk)),
      });
    }
    return taleRank.has(w.id) ? taleRank.get(w.id) : Infinity;
  };
  // Starter list first, then tale-led; Endless uses the same key (finite only).
  const freshRankOf = (w) => {
    const s = starterRankOf(w);
    if (Number.isFinite(s)) return s;
    const t = taleRankOf(w);
    return Number.isFinite(t) ? 100000 + t : Infinity;
  };

  if (singleWordId) {
    // Explicit tap (Characters Study next, Library row). Honour the request even
    // when the meaning sits outside the current HSK focus — never an empty
    // "No words to study yet" sitting. Paywall still blocks unpurchased bands.
    const w = resolveLaunchWord(singleWordId, options.wordHanzi)
      || vocab.find((v) => v.id === singleWordId)
      || null;
    if (!w) return [];
    if (isHskLevelLocked(w.hsk)) return [];
    // Path "Hear it" / "Recall" for a newcomer pass both wordId and focusDrill —
    // serve that one mode, not the Library multi-angle mini-session.
    if (focusDrill) {
      const mode = getDrill(focusDrill)?.mode;
      if (mode) return [{ word: w, mode }];
    }
    // Same render bar as the mix: a sentence only if the learner can parse the
    // other tokens (starters / studied). Existence of *any* example is not enough.
    const studiedForWord = buildStudiedIdSet(srsMap);
    const modes = ['recall'];
    if (readingSample(w, studiedForWord)) modes.push('reading');
    modes.push('listening');
    if (makeMultiTonePair(w.pinyin)) modes.push('phonetics');
    return modes.map(mode => ({ word: w, mode }));
  }

  // Character discovery: next high-frequency glyphs (unknown/exposed) with a
  // single-char meaning — not the usual "already introduced only" focus path.
  if (focusDrill === 'next-word') {
    const host = vocab.find((w) => allowed.includes(w.hsk) && w.id);
    if (!host) return [];
    return WORD_CHAINS.map((chain) => ({ word: host, mode: 'word-chain', chainId: chain.id }));
  }

  if (focusDrill === 'char-discover') {
    // This is cognitively heavy: keep it a compact meet set instead of a full
    // session-length dump of unknown characters.
    const discoverLimit = Math.min(count, 4);
    const words = pickCharFrontierWords(srsMap, {
      limit: discoverLimit,
      allowedHsk: allowed,
    });
    return words.map((w) => ({ word: w, mode: 'char-discover' }));
  }

  if (focusDrill === 'grammar' && options.ruleId) {
    // "Practise this pattern" (Knowledge → Grammar): one rule's question + its
    // Apply-it blanks; graded through the same GrammarSrs path as below.
    return buildGrammarRuleSession(options.ruleId, { studiedWordCount: itemsStudied, allowedHsk: allowed });
  }

  if (focusDrill === 'grammar' || focusDrill === 'grammar-apply') {
    const focusCount = Math.min(count, GRAMMAR_SESSION_CAP);
    const teach = focusedGrammarStudyCards(itemsStudied, allowed, focusCount)
      .map((w) => ({ word: w, mode: 'grammar' }));
    const quiz = buildGrammarApplyCards(teach.map((c) => c.word), GRAMMAR_APPLY_COUNT);
    if (focusDrill === 'grammar-apply') return quiz.length ? quiz : teach;
    return [...teach, ...quiz];
  }

  const levels = new Set(allowed);
  const studiedIds = new Set(Object.keys(srsMap || {}));
  // New words come from the selected HSK band. Already-studied words from any
  // band stay in the review pool so changing focus never hides existing memory.
  let all = vocab.filter(v => levels.has(v.hsk) || v.hsk === 0 || studiedIds.has(v.id));
  all = applyExtraGate(all, srsMap, vocab);
  if (weakOnly) {
    const weak = new Set(weakIds(srsMap));
    all = all.filter(v => weak.has(v.id));
  } else if (refreshOnly) {
    const refresh = new Set(refreshIds(srsMap));
    all = all.filter(v => refresh.has(v.id));
  }

  // Review Learning (Characters map): quiz only words that use Learning glyphs.
  // Never inject brand-new meanings — this is practice, not discovery.
  const reviewLearning = !!options.reviewLearning;
  if (reviewLearning) {
    let learningChars = new Set();
    try {
      const statusMap = buildStatusMap(srsMap);
      for (const [ch, st] of statusMap) {
        if (st === 'learning') learningChars.add(ch);
      }
    } catch { /* empty map → empty session */ }
    all = all.filter((v) => {
      if (!isFocusDrillEligible(srsMap[v.id])) return false;
      const hz = String(v.hanzi || '');
      for (const c of hz) {
        if (learningChars.has(c)) return true;
      }
      return false;
    });
  }

  // Studied-word set (lastSeen>0), closed over by the number-time gate below so a
  // number is never dictated before its digits/category words are known. Same set
  // the runner threads into the comprehensible-input cards.
  const studiedSet = buildStudiedIdSet(srsMap);

  // Can this word render as the given drill mode? Delegates to the shared
  // canRenderStudyMode so the picker lock and the session pool never disagree.
  const canRenderMode = (w, mode, sample) => {
    // `sample` is unused — existence is re-derived inside canRenderStudyMode so
    // picker readiness and pickPool share one implementation. Kept in the
    // signature so call sites stay readable.
    void sample;
    return canRenderStudyMode(w, mode, studiedSet);
  };

  // Smart-mix renderability is keyed by the SKILL that surfaced a card; reading
  // there folds in the antonym/synonym variants (reassigned to those modes below).
  // Near-zero must still pass readingSample (known companions) — a raw example
  // or an antonym pair is not a readable sentence.
  const canRender = (w, skill, sample) => {
    if (skill === 'reading') {
      if (canRenderMode(w, 'reading', sample)) return true;
      if (itemsStudied < NEWCOMER_ITEMS_STUDIED_MAX) return false;
      return antonymsFor(w).length > 0 || synonymsFor(w).length > 0;
    }
    return canRenderMode(w, skill, sample);
  };

  // Resolve the focus into a concrete set of allowed card modes. A specific
  // drill → just its mode; a skill → all of its UNLOCKED drill modes blended.
  const focusModes = focusDrill
    ? (getDrill(focusDrill)?.mode ? [getDrill(focusDrill).mode] : null)
    : focusSkill
      ? (liveModesForSkill(focusSkill, itemsStudied).length ? liveModesForSkill(focusSkill, itemsStudied) : [focusSkill])
      : null;

  // Funnel cap follows items studied. Mode softening (no writing/produce spice)
  // stays on the default Smart Mix only — a skill-spoke launch must still serve
  // that skill, but it may not dump a mature-sized pile of brand-new words.
  const newcomerStock = itemsStudied < NEWCOMER_ITEMS_STUDIED_MAX;
  const isNewcomer = newcomerStock
    && !focusModes && !weakOnly && !refreshOnly && !focusDrill && !reviewLearning;
  // The core Today path stays gentle for a brand-new learner, but once they have
  // completed that path and explicitly ask for an extra Smart Mix round, Settings'
  // session length should mean what it says. This only lifts the fresh-word cap;
  // the safe newcomer mode palette still applies.
  const fillNewcomerSession = !!options.fillNewcomerSession;
  const postPathExtra = !!options.postPathExtra;

  // For a focused session, restrict the candidate pool to words at least one
  // focus mode can render BEFORE sampling — otherwise a rare drill (synonyms,
  // opposites) filtered out of a 12-word sample yields a 1-card session.
  if (focusModes) {
    all = all.filter(w => {
      const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
      return focusModes.some(m => canRenderMode(w, m, sample));
    });
  }

  function dueScore(w) {
    const card = srsMap[w.id];
    if (!card) return null;
    // Lowest nextReview wins (most overdue first).  Skip skills the user hasn't started.
    let minNext = Infinity;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (sk && sk.repetitions > 0 && sk.nextReview) {
        if (sk.nextReview < minNext) minNext = sk.nextReview;
      }
    }
    return Number.isFinite(minNext) ? minNext : null;
  }

  const now = Date.now();

  const studiedWithDue = all
    .map(w => ({ w, due: dueScore(w) }))
    .filter(x => x.due !== null)
    .sort((a, b) => a.due - b.due); // most overdue first

  const fresh = all.filter(w => !srsMap[w.id] && (!keepHsk1 || w.hsk === 1));
  // New-word order, for every learner: curated starter list first (in list
  // order), then the closest locked tale's missing words (taleOrder.js), then the
  // rest at random. Shuffle first, then a STABLE sort by that rank — V8's sort is
  // stable, so unranked words keep their shuffled order at the back. (Before, only
  // newcomers got the starter order and everything else was random, so the first
  // full tale needed ~330 words.) The merged-pool shuffle below is skipped for
  // newcomers so their order also survives to the served cards.
  fresh.sort(() => Math.random() - 0.5);
  {
    const keyed = fresh.map((w) => ({ w, k: freshRankOf(w) }));
    keyed.sort((a, b) => (a.k === b.k ? 0 : a.k < b.k ? -1 : 1));
    fresh.splice(0, fresh.length, ...keyed.map((x) => x.w));
  }

  // Learning-in-progress: words that HAVE an srsMap entry (already met — a study
  // teach card was shown, or they were seen in a tale) but whose every skill track
  // is still at repetitions 0, so dueScore() returns null. These fall through BOTH
  // primary buckets — `studiedWithDue` (needs a reps>0 track) and `fresh` (needs NO
  // entry) — so before this they were orphaned: never re-served, never earning a
  // first graded rep. The daily ring / streak / "Studied" / "Due" counters therefore
  // never moved (they key off graded reps) while `discovered` (lastSeen>0) kept
  // climbing — exactly the post-reset report. We rescue them here and fold them into
  // the studied portion of the blend below so the learner consolidates met words
  // instead of endlessly discovering new ones. An `introduced===true` word is in
  // introducedAtStart, so it renders as a GRADED card (not a teach card); a merely
  // tale-seen word (lastSeen>0, introduced false) correctly still gets its first
  // teach card. Excludes weakOnly/refreshOnly, which own their own filtered pools.
  const introducedUngraded = (weakOnly || refreshOnly)
    ? []
    : all.filter(w => {
        const card = srsMap[w.id];
        return !!card && dueScore(w) === null
          && (card.introduced === true || (card.lastSeen || 0) > 0);
      });

  // A drill picked explicitly from the All-drills list is AIMED practice: only
  // words the learner already knows — see isFocusDrillEligible. Never inject
  // brand-new vocabulary here. Order due-first, then top up with known-but-not-
  // yet-due words so a short aimed session still fills out; if too few words
  // qualify the session is simply shorter (picker content-readiness should
  // prevent empty launches). focusSkill / Mixed keep the 70/30 studied+fresh blend.
  let merged;
  if (options.endless) {
    // Live Endless schedule — first in this chain so aimed / Weak / Refresh /
    // Review Learning top-ups skip the due-first `.slice(0, N)` branches (those
    // re-sample the same top-N every time). Order is the schedule; do not reshuffle.
    // Aimed practice (focusDrill / reviewLearning) = known words only. Weak /
    // Refresh / focus-render filters already applied to `all`. Review-only
    // sittings never introduce new words.
    const eligibleBase = (focusDrill || reviewLearning)
      ? all.filter((w) => isFocusDrillEligible(srsMap[w.id]))
      : all.filter((w) => !keepHsk1 || !!srsMap[w.id] || w.hsk === 1);
    // Endless measure words: thin the 个-answer nouns so the live schedule
    // leans on specific classifiers (measureWordPick.js).
    const baseCandidates = focusDrill === 'measure-word'
      ? thinGeCandidates(eligibleBase, measureWordKeys)
      : eligibleBase;
    // Score only the track this sitting is about: the aimed drill's own track
    // (Recall word → recall) or the launched skill. Ranking by another skill's
    // debt that this sitting never grades kept the same ~10 words "most
    // overdue" forever. Smart Mix leaves skills unset, so every track counts.
    const drillMode = focusDrill ? getDrill(focusDrill)?.mode : null;
    const endlessSkills = drillMode ? [modeToSkill(drillMode)]
      : focusSkill ? [focusSkill]
      : null;
    // A miss can drop the word out of this mode's entry filter (weak / refresh
    // / review-learning / aimed) before its one return is served. Put those
    // history ids back; bucket order does not depend on this append.
    const candidates = baseCandidates.slice();
    const candidateIds = new Set(candidates.map((w) => w.id));
    const pendingCtx = {
      now,
      sessionStartMs: options.endless.sessionStartMs,
      skills: endlessSkills || undefined,
    };
    const endlessHistory = options.endless.history;
    if (Array.isArray(endlessHistory)) {
      for (const item of endlessHistory) {
        const id = item && item.id;
        if (id == null || candidateIds.has(id)) continue;
        const word = VOCAB_BY_ID[id];
        if (!word) continue;
        if (!endlessPendingReturn(srsMap?.[id], pendingCtx)) continue;
        if (focusModes) {
          const sample = sentences[word.id]?.[0] || sentences[word.hanzi]?.[0];
          if (!focusModes.some((m) => canRenderMode(word, m, sample))) continue;
        }
        candidates.push(word);
        candidateIds.add(id);
      }
    }
    merged = selectEndlessWords({
      candidates,
      srsMap,
      now,
      sessionStartMs: options.endless.sessionStartMs,
      history: options.endless.history,
      count: options.endless.count ?? count,
      allowNew: !weakOnly && !refreshOnly && !focusDrill && !reviewLearning,
      freshRank: freshRankOf,
      skills: endlessSkills || undefined,
    });
  } else if (refreshOnly) {
    // Refresh CANNOT use the due/fresh blend below. A forgotten word (isWordForgotten)
    // is by definition everStudied && !mastered && !isStudied — i.e. EVERY skill track
    // has lapsed back to repetitions 0. dueScore only counts tracks with reps > 0, so it
    // returns null for every forgotten word → none survive `studiedWithDue`; and each
    // forgotten word HAS an srsMap entry → none survive `fresh` either. The blend would
    // yield an empty session despite a positive "To refresh" count. So take the forgotten
    // pool (`all`, already filtered to forgottenIds above) directly. Shuffle before the
    // slice so when there are more lapsed words than fit one session, a different subset
    // rotates in each time — the rest come back next session. Never top up with fresh
    // vocab: refresh is strictly "bring back what slipped".
    merged = [...all].sort(() => Math.random() - 0.5).slice(0, count);
  } else if (reviewLearning) {
    // Characters → Review Learning: quiz words built from Learning glyphs only.
    // Same due-first / no-fresh shape as aimed drills — never brand-new discovery.
    merged = all
      .map((w) => {
        const due = dueScore(w);
        const genuinelyOverdue = due !== null && (now - due) > OVERDUE_MARGIN_MS;
        const lastSeen = srsMap[w.id]?.lastSeen || 0;
        const demote = !genuinelyOverdue && (now - lastSeen) < RECENT_SEEN_COOLDOWN_MS;
        return { w, due, demote, jitter: Math.random() };
      })
      .sort((a, b) => (Number(a.demote) - Number(b.demote))
        || ((a.due ?? Infinity) - (b.due ?? Infinity))
        || (a.jitter - b.jitter))
      .slice(0, count)
      .map((x) => x.w);
  } else if (focusDrill) {
    // Grammar stays short regardless of the learner's Settings session length —
    // see GRAMMAR_SESSION_CAP.
    const focusCount = focusDrill === 'grammar' ? Math.min(count, GRAMMAR_SESSION_CAP) : count;
    // Due-first, but with the SAME freshness demotion the Smart Mix blend uses
    // (RECENT_SEEN_COOLDOWN_MS / OVERDUE_MARGIN_MS) plus a random tiebreak.
    // Without them this sort is effectively deterministic on a small aimed pool:
    // a curated-bank drill like Register has only ~15 anchor words, none of them
    // differentiated by due time, so a stable sort just replayed vocabulary order
    // and every back-to-back launch opened with the same words. SRS debt still
    // wins — a genuinely overdue word ignores the cooldown, exactly as in the blend.
    merged = all
      .filter(w => isFocusDrillEligible(srsMap[w.id]))
      .map(w => {
        const due = dueScore(w);
        const genuinelyOverdue = due !== null && (now - due) > OVERDUE_MARGIN_MS;
        const lastSeen = srsMap[w.id]?.lastSeen || 0;
        const demote = !genuinelyOverdue && (now - lastSeen) < RECENT_SEEN_COOLDOWN_MS;
        return { w, due, demote, jitter: Math.random() };
      })
      // `||` chain: an exact tie (0) AND the unstarted-vs-unstarted NaN case
      // (Infinity - Infinity) are both falsy, so each falls through to the jitter.
      .sort((a, b) => (Number(a.demote) - Number(b.demote))
        || ((a.due ?? Infinity) - (b.due ?? Infinity)) // due-first, unstarted last
        || (a.jitter - b.jitter))
      .map(x => x.w);
    // Measure words: specific-classifier nouns lead; 个-answer nouns are capped
    // (measureWordPick.js) and only fill when the specific ones run out.
    merged = focusDrill === 'measure-word'
      ? selectMeasureWordSession(merged, focusCount, measureWordKeys)
      : merged.slice(0, focusCount);
    if (merged.length < focusCount) {
      // Aimed practice may top up with starters so day-0 listening isn't empty,
      // but never more than the funnel's fresh cap — a full Settings-length dump
      // of new words is discovery, not practice.
      const stock = learningStockStats(srsMap);
      const newcomerCap = itemsStudied < NEWCOMER_RAMP_STEP
        ? NEWCOMER_FRESH_CAP_EARLY
        : NEWCOMER_FRESH_CAP_MID;
      const maxFresh = maxFreshForSession(focusCount, stock, {
        isNewcomer: itemsStudied < NEWCOMER_ITEMS_STUDIED_MAX,
        newcomerCap,
      });
      const have = new Set(merged.map((w) => w.id));
      let added = 0;
      // Aimed top-up keeps the level-based starter list (taleOrder's HSK 1 keep
      // shapes Smart Mix discovery, not what an aimed drill pads with).
      for (const id of starterIdsForLevels(allowed)) {
        if (merged.length >= focusCount || added >= maxFresh) break;
        const w = VOCAB_BY_ID[id];
        if (!w || have.has(w.id) || !allowed.includes(w.hsk)) continue;
        merged.push(w);
        have.add(w.id);
        added += 1;
      }
    }
  } else {
    // Studied + fresh blend. Due debt first, then consolidation of Learning words
    // (especially near-Learned), then a *stock-gated* trickle of brand-new.
    // docs/LEARNING_FUNNEL.md — newcomer hard caps; mature learners no longer get a
    // permanent 30% fresh flood while Learning piles up.
    const newcomerFreshCap = itemsStudied < NEWCOMER_RAMP_STEP
      ? NEWCOMER_FRESH_CAP_EARLY
      : NEWCOMER_FRESH_CAP_MID;
    const stock = learningStockStats(srsMap);
    const consolidateOnly = !!options.consolidateOnly
      || (postPathExtra && (isNewcomer || stock.level !== 'healthy'));
    const studiedShare = stock.level === 'overload' ? STUDIED_SHARE_OVERLOAD
      : stock.level === 'elevated' ? STUDIED_SHARE_ELEVATED
      : STUDIED_SHARE_HEALTHY;
    const studyTarget = newcomerStock
      ? Math.max(0, count - newcomerFreshCap)
      : Math.ceil(count * studiedShare);
    const maxFresh = maxFreshForSession(count, stock, {
      isNewcomer: newcomerStock,
      newcomerCap: newcomerFreshCap,
      consolidateOnly,
      fillNewcomerSession,
      postPathExtra,
      sessionNewCount: options.sessionNewCount || 0,
    });

    // Annotate each due candidate with its overdue depth and a soft freshness
    // demotion. genuinelyOverdue (debt beyond the margin) overrides the cooldown —
    // SRS debt always wins over freshness.
    const ranked = studiedWithDue.map(x => {
      const overdueMs = now - x.due;
      const genuinelyOverdue = overdueMs > OVERDUE_MARGIN_MS;
      const lastSeen = srsMap[x.w.id]?.lastSeen || 0;
      const recentlySeen = (now - lastSeen) < RECENT_SEEN_COOLDOWN_MS;
      const demote = recentlySeen && !genuinelyOverdue;
      const near = nearLearnedScore(srsMap[x.w.id]);
      return { ...x, overdueMs, genuinelyOverdue, demote, near };
    });
    // Order for the window: non-demoted before recently-seen, then most-overdue first.
    // studiedWithDue was already due-ascending, so this just sinks the cooled-down set.
    ranked.sort((a, b) => (Number(a.demote) - Number(b.demote)) || (a.due - b.due));

    // Widen the draw pool beyond the target so the sample has room to vary, but keep
    // it bounded (so we don't weight-shuffle the entire studied vocab every call).
    const windowSize = Math.min(
      ranked.length,
      Math.max(studyTarget, Math.ceil(studyTarget * STUDIED_WINDOW_FACTOR)),
    );
    const windowPool = ranked.slice(0, windowSize);

    // Overdue debt is force-included first (weight-shuffled among itself so which
    // overdue words lead varies), then the remaining slots are filled from the rest,
    // biased toward more-overdue and away from the recently-seen demotees.
    // Near-Learned Learning words get a boost so multi-skill proof can complete.
    const overdueDays = (x) => Math.max(0, x.overdueMs) / 86400000;
    const debt = windowPool.filter(x => x.genuinelyOverdue);
    const rest = windowPool.filter(x => !x.genuinelyOverdue);
    const chosen = [];
    // 1. Genuine overdue debt leads — real SRS debt always beats freshness.
    for (const x of weightedShuffle(debt, x => 1 + overdueDays(x))) {
      if (chosen.length >= studyTarget) break;
      chosen.push(x);
    }
    // 2. Learning-in-progress before new discovery. These met-but-ungraded words have
    //    no schedule, so they're effectively always available; serving them here (as
    //    part of the studied portion, ahead of brand-new `fresh`) is what earns them
    //    their first graded rep and stops the "study forever, nothing counts" orphan
    //    bug. Shuffled so a backlog rotates across sessions rather than always leading
    //    with the same ids. Only `.w` is read downstream, so a bare { w } wrapper is
    //    enough to match the { w, due, … } shape the debt/rest entries use.
    for (const w of [...introducedUngraded].sort(() => Math.random() - 0.5)) {
      if (chosen.length >= studyTarget) break;
      chosen.push({ w });
    }
    // 3. Remaining slots: not-yet-due studied reviews (served ahead of schedule),
    //    biased toward more-overdue, near-Learned, and away from demotees.
    for (const x of weightedShuffle(rest, x => {
      const base = x.demote ? 0.15 : 1 + overdueDays(x);
      return base * (1 + (x.near || 0) * 0.55);
    })) {
      if (chosen.length >= studyTarget) break;
      chosen.push(x);
    }

    const studiedPart = chosen.map(x => x.w);
    const usedIds = new Set(studiedPart.map((w) => w.id));
    const remainingSlots = Math.max(0, count - studiedPart.length);

    // Cap brand-new introductions; leftover slots → more Learning consolidation.
    let freshTake;
    if (isNewcomer && !fillNewcomerSession && !postPathExtra) {
      // Cap brand-new words at the ramp limit, but never yield a too-short session:
      // when studied/introduced can't fill the floor, allow fresh past the cap up to
      // NEWCOMER_MIN_SESSION (a truly-zero account thus gets ~6 gentle intro cards, not
      // an insultingly short one). Stock still caps if Learning already piled up.
      const floorNeed = NEWCOMER_MIN_SESSION - studiedPart.length;
      freshTake = Math.min(
        remainingSlots,
        Math.max(maxFresh, Math.min(floorNeed, remainingSlots)),
      );
      // If stock is overloaded, never exceed maxFresh even for the floor (prefer short
      // rather than flooding more new words into a full pipeline).
      if (stock.level === 'overload') freshTake = Math.min(freshTake, maxFresh);
    } else {
      freshTake = Math.min(remainingSlots, maxFresh);
    }

    const freshPart = fresh.slice(0, Math.max(0, freshTake));
    for (const w of freshPart) usedIds.add(w.id);

    // Top up with Learning (not Learned) words closest to multi-skill proof.
    let need = count - studiedPart.length - freshPart.length;
    const consolidate = need > 0
      ? all
        .filter((w) => {
          if (usedIds.has(w.id)) return false;
          const card = srsMap[w.id];
          if (!card || isWordLearned(card)) return false;
          return isStudied(card) || everStudied(card) || (card.lastSeen || 0) > 0;
        })
        .map((w) => ({
          w,
          near: nearLearnedScore(srsMap[w.id]),
          jitter: Math.random(),
        }))
        .sort((a, b) => (b.near - a.near) || (a.jitter - b.jitter))
        .slice(0, need)
        .map((x) => x.w)
      : [];

    if (isNewcomer && !fillNewcomerSession) {
      // Lead with curated fresh (when any) so easiest starters open the sitting.
      merged = [...freshPart, ...studiedPart, ...consolidate].slice(0, count);
    } else {
      merged = [...studiedPart, ...consolidate, ...freshPart].slice(0, count);
    }
  }
  // Light shuffle so we don't always lead with the most overdue — but a newcomer's
  // curated fresh-first order is preserved (skipping the shuffle) so easiest leads.
  // Endless order is the schedule from selectEndlessWords; do not reshuffle it.
  const shuffled = (isNewcomer || options.endless) ? merged : [...merged].sort(() => Math.random() - 0.5);

  // For focused sessions, keep only words at least one focus mode can render.
  // (The candidate pool was already pre-filtered above; this guards the sample.)
  const filteredForFocus = focusModes
    ? shuffled.filter(w => {
        const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
        return focusModes.some(m => canRenderMode(w, m, sample));
      })
    : shuffled;

  // Drive the drill from the skill that's actually DUE for each word (see
  // drillSkillPrefs), not a random split — so reviewing a word advances and
  // clears the skill that surfaced it. Interleave to avoid repeating a mode
  // back-to-back when the word offers another due/weak skill, but never demote
  // a due skill to recall just to break a streak (that was the old bug).
  let prev = null;
  // Writing pacing state, threaded through the sequential map: a per-session cap and
  // a per-HANZI dedup set so we never trace the same character twice (even across two
  // meaning-entries that share a hanzi). See WRITING_PER_SESSION_CAP / WRITING_PROMOTE_P.
  let writingCount = 0;
  const writingHanziSeen = new Set();
  const canWrite = (w) =>
    writingCount < WRITING_PER_SESSION_CAP && !!w.hanzi && !writingHanziSeen.has(w.hanzi);
  // Phonetics blend pacing: one shared per-session cap covers both the injected card
  // and (for a newcomer) a naturally-due phonetics card — see the assignment loop below.
  let phoneticsCount = 0;
  const canPhonetics = () => phoneticsCount < PHONETICS_PER_SESSION_CAP;
  // Register per-session dedup. The drill's unit of practice is the curated ITEM,
  // but the pool's unit is the vocab MEANING id — and registerItemsFor/registerSample
  // key by hanzi, so 会_meet, 会_can and 会_will all resolve to the identical question.
  // Before this, a 12-card Register session served only 8 distinct questions and
  // showed 会's context three times. Keyed by the item's `context` (content, not
  // index — an edited item orphans its key and simply stops deduping rather than
  // silently colliding with a neighbour's).
  const registerItemsUsed = new Set();
  const registerKey = (w) => registerSample(w)?.context || null;
  const registerFresh = (w) => {
    const k = registerKey(w);
    return !!k && !registerItemsUsed.has(k);
  };
  const claimRegister = (w) => { const k = registerKey(w); if (k) registerItemsUsed.add(k); };
  // Smart Mix mode budget: guest-star / cooldown / session diversity (modeMix.js).
  const sessionModesUsed = [];
  const sessionModeCounts = {};
  if (!focusModes) markStudyDay(now);

  const assigned = filteredForFocus.map((w) => {
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    // Focused session: pick a renderable mode from the focus set. With a single
    // drill that's its one mode; with a blended skill, rotate so the same drill
    // doesn't repeat back-to-back when another renders for this word.
    if (focusModes) {
      // In a blended skill session, a 个-answer noun only sometimes takes the
      // measure-word card; a single-drill session already balanced its words.
      const renderableAll = focusModes.filter(m => canRenderMode(w, m, sample)
        && (m !== 'measure-word' || focusModes.length === 1
          || measureWordMixAllowed(measureWordKeys(w))));
      // Drop register from the choices when this session already asked its question.
      const renderable = renderableAll.filter(m => m !== 'register' || registerFresh(w));
      // Register was this word's ONLY focus mode and it's a repeat → serve nothing
      // for it. A focused Register session therefore runs SHORT once the ~15 curated
      // anchors are exhausted, which is the correct behaviour: a short non-repetitive
      // session beats a full-length one padded with questions already answered.
      if (renderableAll.length && !renderable.length) return null;
      let mode = renderable[0] || 'recall';
      if (mode === prev && renderable.length > 1) mode = renderable[1];
      prev = mode;
      if (mode === 'register') claimRegister(w);
      return { word: w, mode };
    }
    // Newcomer gate: restrict the surfaced skill to recall/reading/listening so a
    // barely-started phonetics/writing/production track can't steal an early card.
    // Anything filtered out falls through to the always-renderable recall fallback.
    const prefs = drillSkillPrefs(srsMap[w.id], now)
      .filter(s => canRender(w, s, sample))
      .filter(s => !isNewcomer || (
        NEWCOMER_MODES.has(s)
        && (s !== 'reading' || !!readingSample(w, studiedSet))
        && (s !== 'phonetics' || itemsStudied >= PHONETICS_MIN_STUDIED)
      ));
    const renderableSkills = prefs.length ? prefs : ['recall'];
    let skill = renderableSkills[0];
    if (skill === prev && renderableSkills.length > 1) skill = renderableSkills[1];
    // Due writing track still respects per-session cap / per-hanzi dedup.
    if (skill === 'writing' && !canWrite(w)) {
      skill = renderableSkills.find(m => m !== 'writing') || 'recall';
    }
    if (skill === 'phonetics' && isNewcomer && !canPhonetics()) {
      skill = renderableSkills.find(m => m !== 'phonetics') || 'recall';
    }

    // Skill-first mode palette: unlocked modes for this skill that can render on
    // this word, weighted by guest-star / cooldown / session diversity (docs/PACING.md).
    // Newcomers stick to baseline skill modes (no variant spice yet).
    let mode;
    if (isNewcomer) {
      mode = skill;
    } else {
      const palette = liveModesForSkill(skill, itemsStudied);
      // Writing can fold into recall slots for stroke practice on unstarted hanzi.
      const extra = [];
      if (skill === 'recall' && canWrite(w) && isDrillUnlocked(WRITING_DRILL, itemsStudied)) {
        extra.push('writing');
      }
      const candidates = [...new Set([...palette, ...extra])]
        .filter(m => canRenderMode(w, m, sample)
          && (m !== 'measure-word' || measureWordMixAllowed(measureWordKeys(w))));
      mode = pickModeForSkill(skill, candidates.length ? candidates : [skill], {
        itemsStudied,
        sessionModes: sessionModesUsed,
        sessionModeCounts,
        prevMode: prev,
        now,
      });
    }

    // First writing rep for newly-learned hanzi when no overdue skill was stolen.
    if (!isNewcomer
        && mode !== 'writing' && mode !== 'recall-produce'
        && mode !== 'assemble-word' && mode !== 'char-pick'
        && canWrite(w)
        && isDrillUnlocked(WRITING_DRILL, itemsStudied)) {
      const wTrack = srsMap[w.id]?.writing;
      const writingStarted = (wTrack?.repetitions || 0) > 0;
      const surfacedDue = (() => {
        const sk = srsMap[w.id]?.[modeToSkill(mode)];
        return sk && (sk.repetitions || 0) > 0 && sk.nextReview && sk.nextReview <= now;
      })();
      if (!writingStarted && !surfacedDue && Math.random() < WRITING_PROMOTE_P) {
        mode = 'writing';
      }
    }
    // Phonetics blend (Layer 2): inject one tone-pair card when skill isn't overdue.
    // `tone-marks` is excluded alongside `phonetics`: it IS a phonetics card the
    // mix already chose (and whose renderability was validated for that mode), so
    // re-skinning it as Tone match would silently throw away the selected drill.
    if (mode !== 'phonetics' && mode !== 'tone-marks' && mode !== 'writing' && mode !== 'recall-produce'
        && mode !== 'assemble-word' && mode !== 'char-pick'
        && canPhonetics()
        && prev !== 'phonetics'
        && itemsStudied >= PHONETICS_MIN_STUDIED
        && !!makeMultiTonePair(w.pinyin)
        && (srsMap[w.id]?.introduced === true || isStudied(srsMap[w.id]))) {
      const surfacedDue = (() => {
        const sk = srsMap[w.id]?.[modeToSkill(mode)];
        return sk && (sk.repetitions || 0) > 0 && sk.nextReview && sk.nextReview <= now;
      })();
      if (!surfacedDue && Math.random() < PHONETICS_INJECT_P) {
        mode = 'phonetics';
      }
    }
    // Grammar blend: when this headword has a curated particle/prep card and the
    // drill is unlocked, occasionally skin the card as Grammar points. Prefer
    // patterns that are due in GrammarSrs so practice tracks pattern truth.
    if (mode !== 'grammar' && mode !== 'writing' && mode !== 'phonetics' && mode !== 'recall-produce'
        && mode !== 'assemble-word' && mode !== 'char-pick'
        && prev !== 'grammar'
        && isDrillUnlocked(GRAMMAR_DRILL, itemsStudied)
        && canRenderMode(w, 'grammar', sample)
        && (srsMap[w.id]?.introduced === true || isStudied(srsMap[w.id]))) {
      const surfacedDue = (() => {
        const sk = srsMap[w.id]?.[modeToSkill(mode)];
        return sk && (sk.repetitions || 0) > 0 && sk.nextReview && sk.nextReview <= now;
      })();
      let grammarDue = false;
      try { grammarDue = isGrammarWordDue(w); } catch { /* */ }
      if (!surfacedDue && (grammarDue || Math.random() < GRAMMAR_INJECT_P)) {
        mode = 'grammar';
      }
    }
    // Smart Mix can land two meaning-entries of the same anchor on register too.
    // Here the session is NOT register-focused, so shortening it for a register
    // reason would be wrong — demote the repeat to always-renderable recall instead.
    if (mode === 'register' && !registerFresh(w)) mode = 'recall';
    if (mode === 'register') claimRegister(w);
    if (mode === 'writing') {
      writingCount++;
      writingHanziSeen.add(w.hanzi);
    }
    // Every phonetics-skill card spends the session's phonetics budget, not just
    // Tone match — otherwise a session could serve a tone-marks card AND still
    // inject its full quota of tone-pair cards on top.
    if (modeToSkill(mode) === 'phonetics') phoneticsCount++;
    sessionModeCounts[mode] = (sessionModeCounts[mode] || 0) + 1;
    if (!sessionModesUsed.includes(mode)) sessionModesUsed.push(mode);
    // prev tracks skill family for back-to-back avoidance across variant modes.
    prev = modeToSkill(mode) || mode;
    return { word: w, mode };
  });
  // Nulls are register duplicates a focused session had no alternative mode for.
  let cards = assigned.filter(Boolean);
  // Endless keeps schedule order: no nemesis swap, no mode clumping, no cameo.
  if (!options.endless && !focusModes && !isNewcomer && !weakOnly && !refreshOnly && !reviewLearning) {
    cards = injectNemesisCard(cards, { srsMap, itemsStudied, now, studiedSet });
  }
  // Mini-batches (batchMix.js): one drill for ~3–5 cards, then a different one,
  // so a mixed session isn't a new task every card. Applies to Smart Mix and to
  // blended skill sessions; a single-drill session is one batch already.
  // Teach cards (first meeting of a word) keep their own rhythm between batches.
  if (!options.endless && (!focusModes || focusModes.length > 1)) {
    const bloom = cards.filter((c) => c.mode === 'bloom-taste');
    const rest = cards.filter((c) => c.mode !== 'bloom-taste');
    const isTeachCard = (c) => {
      if (c.mode === 'char-discover' || isGrammarRuleWord(c.word)) return true;
      const e = srsMap[c.word.id];
      return !(e && (e.introduced === true || isStudied(e)));
    };
    const dueSkillsOf = (c) => {
      const prefs = drillSkillPrefs(srsMap[c.word.id], now) || [];
      const own = modeToSkill(c.mode);
      return prefs.includes(own) ? prefs : [own, ...prefs];
    };
    const altsFor = (c) => {
      const fam = reskinFamily(c.mode);
      if (!fam) return [];
      const w = c.word;
      const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
      const modes = focusModes
        ? focusModes
        : isNewcomer
          ? ['recall', 'listening', 'reading', 'production']
          : [...new Set(dueSkillsOf(c).flatMap((sk) => liveModesForSkill(sk, itemsStudied)))];
      return modes.filter((m) => reskinFamily(m) === fam
        && canRenderMode(w, m, sample)
        && (m !== 'measure-word' || measureWordMixAllowed(measureWordKeys(w)))
        && (!isNewcomer || (m !== 'reading' || !!readingSample(w, studiedSet))));
    };
    cards = [...batchSession(rest, {
      isFixed: isTeachCard,
      altsFor,
      dueSkillsFor: focusModes ? null : dueSkillsOf,
      skillOf: modeToSkill,
    }), ...bloom];
  }
  // Mode-mix bookkeeping (guest-star hits, cooldown days) for what is actually served.
  if (!focusModes) {
    for (const c of cards) if (c.mode !== 'bloom-taste') recordModeServed(c.mode, now);
  }
  // Newcomer default Study: one Sentence Bloom cameo so the first sitting is
  // not only flip-cards. Not a path homework drill; not graded.
  if (!options.endless && isNewcomer && !fillNewcomerSession && !postPathExtra && !focusModes && !weakOnly && !refreshOnly) {
    const seed = pickBloomTasteSeed(cards.map((c) => c.word));
    if (seed && !cards.some((c) => c.mode === 'bloom-taste')) {
      cards.push({ word: seed, mode: 'bloom-taste' });
    }
  }
  return cards;
}

// Seed the skill tracks a teach card EXPOSES (Layer 2). Recall is always seeded — the
// word enters the Library and is marked introduced. Phonetics is seeded too when the
// word supports a tone pair, so the phonetics skill reads as "exposed" on the radar /
// Library without granting a rep. markSeen only ever stamps lastSeen (never repetitions),
// and the top-level lastSeen rollup deliberately excludes phonetics, so this can neither
// inflate studied / rank / streak nor make drillSkillPrefs surface phonetics (that still
// requires reps > 0). Idempotent: markSeen no-ops once a track is already seen + introduced.
function seedTeachSkills(word) {
  if (!word) return;
  markSeen(word.id, 'recall');
  if (makeMultiTonePair(word.pinyin)) markSeen(word.id, 'phonetics');
}

// Grade labels are human first. Under each label the runner prints the REAL next
// interval for that grade (comeback.js: "tomorrow", "3 days") — concrete numbers
// from the scheduler, unlike the old vague Soon / Days / Weeks copy.
// Keys stay again/hard/good/easy for the scheduler — only the face changes.
const RATINGS = [
  { key: 'again', label: 'Missed', color: 'var(--mn-danger)' },
  { key: 'hard',  label: 'Tough',  color: 'var(--mn-warn)' },
  // Blue = learning / solid progress; green = trained / easy — matches Characters/Sounds.
  { key: 'good',  label: 'Got it', color: 'var(--mn-tint)' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-success)' },
];

export const MODE_LABEL = {
  recall:     { eyebrow: 'Recall',     tint: 'var(--mn-skill-recall)', note: 'What does this word mean?' },
  'recall-produce': { eyebrow: 'Recall', tint: 'var(--mn-skill-recall)', note: 'Say the Chinese for this meaning' },
  listening:  { eyebrow: 'Word listening',  tint: 'var(--mn-skill-listening)', note: 'Hear the word, then pick the meaning' },
  'listen-sentence': { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)', note: 'Hear the sentence, then pick the meaning' },
  'listen-choice': { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)', note: 'Which word did you hear?' },
  dictation:  { eyebrow: 'Listening', tint: 'var(--mn-skill-listening)', note: 'Write what you hear' },
  reading:    { eyebrow: 'Reading',    tint: 'var(--mn-skill-reading)', note: 'Read the sentence, then check' },
  'speed-reading': { eyebrow: 'Speed reading', tint: 'var(--mn-skill-reading)', note: 'Read the sentence aloud before time runs out' },
  antonym:    { eyebrow: 'Opposite',   tint: 'var(--mn-skill-reading)' },
  synonym:    { eyebrow: 'Same meaning', tint: 'var(--mn-skill-reading)' },
  phonetics:  { eyebrow: 'Phonetics',  tint: 'var(--mn-skill-phonetics)' },
  'tone-marks': { eyebrow: 'Tone marks', tint: 'var(--mn-skill-phonetics)' },
  writing:    { eyebrow: 'Writing',    tint: 'var(--mn-skill-writing)' },
  production: { eyebrow: 'Say it out loud', tint: 'var(--mn-skill-production)' },
  'char-meaning': { eyebrow: 'Character', tint: 'var(--mn-skill-recall)' },
  'char-discover': { eyebrow: 'New character', tint: 'var(--mn-skill-writing)' },
  cloze:      { eyebrow: 'Cloze',      tint: 'var(--mn-skill-reading)' },
  'measure-word': { eyebrow: 'Measure word', tint: 'var(--mn-skill-recall)' },
  context:    { eyebrow: 'In context', tint: 'var(--mn-skill-reading)' },
  collocation: { eyebrow: 'Collocation', tint: 'var(--mn-skill-production)' },
  'word-family': { eyebrow: 'Word family', tint: 'var(--mn-skill-reading)' },
  'radical-quiz': { eyebrow: 'Radical', tint: 'var(--mn-skill-writing)' },
  'char-disc': { eyebrow: 'Look-alikes', tint: 'var(--mn-skill-reading)' },
  'lookalike-match': { eyebrow: 'Match twins', tint: 'var(--mn-skill-reading)' },
  'char-pick': { eyebrow: 'Pick character', tint: 'var(--mn-skill-writing)' },
  'assemble-word': { eyebrow: 'Assemble', tint: 'var(--mn-skill-production)' },
  'radical-spot': { eyebrow: 'Spot the radical', tint: 'var(--mn-skill-writing)' },
  'component-build': { eyebrow: 'Build the word', tint: 'var(--mn-skill-writing)' },
  grammar:    { eyebrow: 'Grammar',    tint: 'var(--mn-skill-reading)', note: 'Answer the bounded rule question, then reveal' },
  'grammar-apply': { eyebrow: 'Apply it', tint: 'var(--mn-skill-reading)', note: 'Pick the word that fits' },
  'number-time': { eyebrow: 'Numbers',  tint: 'var(--mn-skill-listening)' },
  'sentence-builder': { eyebrow: 'Build sentence', tint: 'var(--mn-skill-reading)' },
  'word-chain': { eyebrow: 'Next word', tint: 'var(--mn-skill-reading)', note: 'Only one of these can come next' },
  'sentence-shadow': { eyebrow: 'Shadow', tint: 'var(--mn-skill-production)' },
  register:   { eyebrow: 'Register',   tint: 'var(--mn-skill-production)' },
  'bloom-taste': { eyebrow: 'Grow', tint: 'var(--mn-skill-production)' },
  'meet-check': { eyebrow: 'Quick check', tint: 'var(--mn-teach)', note: 'Which meaning did you just meet?' },
};

// Quiet context line shown directly ABOVE the Again/Hard/Good/Easy row after a
// card is revealed, so the learner always knows WHICH dimension they're rating as
// Smart Mix interleaves drill types (did I recall the MEANING? hear it? get the
// STROKE ORDER?). Keyed by `mode` — the single source of truth for the reveal+rate
// prompt. Only reveal+rate modes need an entry; the self-graded MC modes never
// show this row, and the lookup stays TOTAL via RATING_QUESTION_FALLBACK. Keep
// each line ≤ ~40 chars and in the app's quiet tone.
// Each prompt is stored as segments — {pre, key, post} — so the renderer can BOLD
// the whole line and COLOUR just the assessed dimension (`key`) in the mode's
// tint. `key` is the one word that changes what's being rated (recall / ear /
// stroke order / say …). Keep pre+key+post ≤ ~40 chars and phrased as a plain,
// general-audience self-assessment question (no jargon like "produce").
const RATING_QUESTION_FALLBACK = { pre: 'How well did you ', key: 'know', post: ' it?' };
const MODE_RATING_QUESTION = {
  recall:            { pre: 'How well did you ', key: 'recall', post: ' the meaning?' },
  'recall-produce':  { pre: 'How well did you ', key: 'remember', post: ' the word?' },
  listening:         { pre: 'How well did you understand by ', key: 'ear', post: '?' },
  'listen-sentence': { pre: 'How well did you understand by ', key: 'ear', post: '?' },
  reading:           { pre: 'How well did you ', key: 'read', post: ' it?' },
  'speed-reading':   { pre: 'How well did you ', key: 'read aloud', post: '?' },
  cloze:             { pre: 'How well did you ', key: 'read', post: ' it?' },
  grammar:           { pre: 'How well did you know this ', key: 'pattern', post: '?' },
  writing:           { pre: 'How well did you know the ', key: 'stroke order', post: '?' },
  production:        { pre: 'How well did you ', key: 'say', post: ' it?' },
  'char-meaning':    { pre: 'How well did you know the ', key: 'character', post: '?' },
  'char-discover':   { pre: 'How well did you learn this ', key: 'character', post: '?' },
  'radical-quiz':    { pre: 'How well did you know the ', key: 'radical', post: '?' },
  'sentence-shadow': { pre: 'How close was your ', key: 'pronunciation', post: '?' },
};

// Segments for the reveal+rate context line — falls back for any mode without an
// explicit entry so the row never renders a blank prompt.
export function ratingQuestionParts(mode) {
  return MODE_RATING_QUESTION[mode] || RATING_QUESTION_FALLBACK;
}

// Total lookup — the full prompt string. Kept for callers/tests that want the
// whole line (length + phrasing guarantees live against this).
export function ratingQuestion(mode) {
  const { pre, key, post } = ratingQuestionParts(mode);
  return `${pre}${key}${post}`;
}

export function SpeakerGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6"
        stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// The headword hanzi IS the play-audio affordance: tapping the character replays
// its recording (no separate speaker icon — the drill's audio is reachable by
// tapping the hanzi or via the keyboard Q/W keys, and it auto-plays on present).
// Pass optional extra classes via `className`, or a custom `hanziStyle` for the
// smaller (non-hero) variants. Size class is derived here from grapheme count so
// callers can't mis-size with `.length` and cause a first-paint flicker.
export function HanziHero({ hanzi, onPlay, className, hanziStyle, speaking = false }) {
  const n = Math.min(5, Math.max(1, [...(hanzi || '')].length));
  // Strip any caller-supplied mn-hanzi-hero-N so grapheme size always wins.
  const extra = (className || '')
    .split(/\s+/)
    .filter((c) => c && c !== 'mn-hanzi-hero' && !/^mn-hanzi-hero-\d$/.test(c))
    .join(' ');
  const cls = [
    'mn-hanzi-hero',
    `mn-hanzi-hero-${n}`,
    extra,
    speaking ? 'mn-speaking' : '',
  ].filter(Boolean).join(' ');
  return (
    <button
      onClick={onPlay}
      aria-label={`Play pronunciation of ${hanzi}`}
      className={cls}
      // No inline background: let the .mn-speaking filled wash show through when
      // playing. The button reset already makes it transparent when not speaking.
      style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', ...hanziStyle }}
    >
      {hanzi}
    </button>
  );
}

// The headword pinyin as a plain (no-glyph) label — the play affordance now lives
// on the hanzi (see HanziHero), so this stays a quiet label. Still tappable to
// replay audio, but it no longer carries the only speaker icon on the card.
export function PinyinLabel({ hanzi, pinyin, onPlay, fontSize = 18 }) {
  return (
    <button
      onClick={onPlay || (() => speak(hanzi))}
      aria-label={`Play pronunciation of ${hanzi}`}
      className="mn-mono"
      style={{ background: 'transparent', color: 'var(--mn-text-2)', fontSize, fontWeight: 500 }}
    >
      {pinyin}
    </button>
  );
}

// An example-sentence line: tapping the HANZI (the line you read) plays the WHOLE
// sentence; the pinyin is a plain caption below. No speaker icon — the hanzi
// itself is the play affordance (and the sentence auto-plays / replays on the E
// key).
function SentenceLine({ zh, py, hanziStyle, style, onPlay, speaking = false }) {
  const { t } = useUiLanguage();
  return (
    <div style={style}>
      <button
        onClick={onPlay || (() => speakSentence(zh))}
        aria-label={t('Play sentence')}
        style={{ display: 'flex', alignItems: 'flex-start', background: 'transparent',
          textAlign: 'left', width: '100%', cursor: 'pointer' }}
      >
        <span className={`mn-hanzi${speaking ? ' mn-speaking' : ''}`} style={{ fontSize: 28, lineHeight: 1.45, ...hanziStyle }}>{zh}</span>
      </button>
      {py && (
        <div className="mn-mono" style={{ color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500, marginTop: 4 }}>{py}</div>
      )}
    </div>
  );
}

// The example-sentence box shared by the reveal panels (Recall, Recall word,
// Word listening, teach cards). On phones (tokens.css `.mn-sample-box`, up to
// 860px tall) it collapses to the one Chinese line with a chevron that
// expands pinyin + English; everywhere else the toggle is hidden and the box
// shows in full, exactly as before.
function SampleBox({ sample, onPlay, speaking = false, style }) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(false);
  if (!sample) return null;
  return (
    <div className={`mn-sample-box${open ? ' is-open' : ''}`} style={style}>
      <div className="mn-sample-box-row">
        <SentenceLine zh={sample.zh} py={sample.py} style={{ marginBottom: 4, minWidth: 0, flex: '1 1 auto' }}
          onPlay={onPlay} speaking={speaking} />
        <button
          type="button"
          className="mn-sample-box-toggle"
          aria-expanded={open}
          aria-label={open ? t('Hide pinyin and meaning') : t('Show pinyin and meaning')}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3 5.25 7 9.25 11 5.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <div className="mn-gloss">{sample.en}</div>
    </div>
  );
}

function Reveal({ word, sample, listening = false, hideSample = false, show = true, bare = false,
  onPlayWord, speakingWord = false, onPlaySentence, speakingSentence = false }) {
  const body = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {/* Listening reveal is the first place the hanzi appears, so the speaker
          affordance lives to its LEFT here. In the non-listening cards the prompt
          already shows a HanziHero above, so the reveal pinyin stays a plain label. */}
      {listening && (
        <HanziHero
          hanzi={word.hanzi}
          onPlay={onPlayWord || (() => speak(word.hanzi))}
          speaking={speakingWord}
          hanziStyle={{ fontSize: 88, fontWeight: 300, lineHeight: 1, fontFamily: 'var(--mn-font-hanzi)', color: 'var(--mn-text)' }}
        />
      )}
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} />
      <div className="mn-title-2">{word.english}</div>
      {sample && !hideSample && (
        <SampleBox sample={sample} onPlay={onPlaySentence} speaking={speakingSentence}
          style={{ marginTop: 18 }} />
      )}
    </div>
  );
  // bare: content only when a parent already owns the expand shell (e.g. Intro).
  if (bare) return body;
  // `mn-split-aside`: on wide desktops the answer panel docks to the RIGHT of the
  // prompt column instead of stacking under it (tokens.css "Split reveal").
  return <RevealBlock show={show} className="mn-split-aside">{body}</RevealBlock>;
}

function exactPinyinKey(pinyin) {
  return String(pinyin || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function exactPinyinStudiedMatches(word, studiedIds = null) {
  if (!word) return [];
  const key = exactPinyinKey(word.pinyin);
  if (!key) return [word].filter(Boolean);
  const studied = studiedIds instanceof Set ? studiedIds : new Set(studiedIds || []);
  const seen = new Set();
  const out = [];
  const add = (candidate) => {
    if (!candidate?.id || seen.has(candidate.id)) return;
    seen.add(candidate.id);
    out.push(candidate);
  };
  add(word);
  for (const candidate of vocab) {
    if (candidate.id === word.id) continue;
    if (!studied.has(candidate.id)) continue;
    if (exactPinyinKey(candidate.pinyin) !== key) continue;
    add(candidate);
  }
  return out;
}

export function RecallCard({ word, revealed, studiedIds = null }) {
  const { t } = useUiLanguage();
  // Rotates with the session salt (see wordExampleSentence) but is constant for
  // this card's lifetime, so the reveal text and the E-key audio never diverge
  // and nothing re-picks on re-render.
  const sample = wordExampleSentence(word, studiedIds);
  // No autoplay: the note says audio waits until you ask. Tap the hanzi to play.
  // Q still replays. There is no hint pill under the character.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: SLOW_RATE, wait: true }),
    slowTarget: 'word',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={t('Recall')} color="var(--mn-skill-recall)"
        note={t('What does this mean? No audio until you ask.')} />
      <HanziHero
        hanzi={word.hanzi}
        onPlay={audio.playWord}
        speaking={audio.playing === 'word'}
        className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
      />
      <Reveal show={revealed} word={word} sample={sample}
        onPlaySentence={audio.playSentence} speakingSentence={audio.playing === 'sentence'} />
    </div>
  );
}

// True when the learner has genuinely met this meaning in *study* (teach card,
// mark-known, or a graded rep) — NOT mere tale bulk-exposure or a top-level
// lastSeen rollup that includes Characters-map writing stamps. Used by the
// teach-card "you already know…" lines so we never claim knowledge of a word
// the learner has never actually been shown as a meaning.
export function metInStudy(card) {
  if (!card || typeof card !== 'object') return false;
  if (card.introduced === true) return true;
  if (card.everCorrect === true) return true;
  if (isStudied(card)) return true;
  return false;
}

// Given a word about to be taught, find an already-discovered sibling meaning —
// another vocabulary sense sharing the SAME hanzi that the learner has already
// met in study. Returns that sibling's entry (for its english gloss) or null if
// this character is wholly new. Used to reframe the teach card as "New meaning"
// instead of "New word".
export function priorMeaningOf(word, srsMap) {
  const ids = HANZI_TO_IDS[word.hanzi];
  if (!ids || ids.length < 2 || !srsMap) return null;
  for (const sibId of ids) {
    if (sibId === word.id) continue;
    const e = srsMap[sibId];
    // Require a real study encounter — tale soft-seen alone is not "you know it as…".
    if (e && metInStudy(e) && VOCAB_BY_ID[sibId]) return VOCAB_BY_ID[sibId];
  }
  return null;
}

// For the Writing card's "Appears in" panel: every word the learner has already
// met that contains `char` — the glyph being traced lives inside these, so the
// character is anchored in the words it actually builds. Prefer study encounters;
// fall back to meaning-facing isWordSeen (excludes writing-only char-map stamps)
// so a graded compound still anchors the stroke practice. The focus word is
// always first (it's on screen); the rest follow HSK then length. The card
// itself caps + randomises this list down to a 2×3 grid.
function seenWordsContaining(char, focusWord, srsMap) {
  const out = focusWord ? [focusWord] : [];
  if (!char) return out;
  const srs = srsMap || {};
  const seen = new Set(out.map(w => w.id));
  const others = [];
  for (const v of vocab) {
    if (seen.has(v.id)) continue;
    if (![...v.hanzi].includes(char)) continue;
    const e = srs[v.id];
    if (metInStudy(e) || isWordSeen(e)) others.push(v);
  }
  others.sort((a, b) => (a.hsk - b.hsk) || ([...a.hanzi].length - [...b.hanzi].length));
  return out.concat(others);
}

// ── Teach-card connective tissue ─────────────────────────────────────────────
// A first encounter is where encoding strength is set, so the teach card anchors
// the new word to structure the learner already has: a known-word anchor — a
// word they've already studied that shares a character. Pure and degrades to
// null (never an empty block).

// The single best already-studied word that shares a character with the new
// sibling vocab the learner has met *in study* (introduced teach card, mark-known,
// or a graded rep — not tale soft-seen alone), excluding same-hanzi sense-siblings
// (that's the "new meaning" framing, handled separately). Ranks by review depth
// (summed repetitions across skill tracks, then recency) and returns the strongest
// anchor, or null when there's no studied neighbour. Shape: { char, word } | null
export function knownWordAnchor(word, srsMap) {
  if (!srsMap) return null;
  const chars = [...(word.hanzi || '')];
  if (!chars.length) return null;
  const seenChars = new Set();
  let best = null;
  let bestScore = -1;
  for (const ch of chars) {
    if (seenChars.has(ch)) continue;
    seenChars.add(ch);
    for (const v of vocab) {
      if (v.id === word.id) continue;
      if (v.hanzi === word.hanzi) continue; // same hanzi = a sense-sibling, not an anchor
      if (![...v.hanzi].includes(ch)) continue;
      const e = srsMap[v.id];
      // Must be a real study encounter — NOT top-level lastSeen (includes writing
      // stamps) and NOT tale bulk soft-seen. Those produced "from 学生" for words
      // the learner had never actually met as meanings.
      if (!metInStudy(e)) continue;
      const reps = (e.recall?.repetitions || 0) + (e.reading?.repetitions || 0)
        + (e.listening?.repetitions || 0) + (e.production?.repetitions || 0)
        + (e.writing?.repetitions || 0);
      // Rank by review depth first, then recency; shorter words win ties (a bare
      // 学生 anchors 学 better than a longer compound that merely contains it).
      const score = reps * 1e13 + (e.lastSeen || 0) - [...v.hanzi].length;
      if (score > bestScore) { bestScore = score; best = { char: ch, word: v }; }
    }
  }
  return best;
}

// The secondary "connective" block on the teach card: the known-word anchor,
// rendered small and muted below the hanzi/pinyin/meaning stars. Renders
// nothing at all when no anchor is available (graceful degradation — never an
// empty frame or placeholder).
function TeachConnect({ word, srsMap }) {
  const anchor = knownWordAnchor(word, srsMap);
  if (!anchor) return null;

  return (
    <div className="mn-caption" style={{ width: '100%', color: 'var(--mn-text-2)', textAlign: 'center', lineHeight: 1.45 }}>
      You already know{' '}
      <span className="mn-hanzi" style={{ fontSize: 15, color: 'var(--mn-teach)', fontWeight: 500 }}>{anchor.char}</span>
      {' '}from{' '}
      <span className="mn-hanzi" style={{ fontSize: 15, color: 'var(--mn-text)' }}>{anchor.word.hanzi}</span>
      {' '}({anchor.word.english}).
    </div>
  );
}

// First-ever encounter with a word: a teach card, not a test. Shows the hanzi,
// then reveals meaning + pinyin + an example so the learner *meets* the word
// instead of being cold-tested on it. There are no Again/Hard/Good/Easy buttons —
// nothing to grade yet — and markSeen() (fired when the card mounts) drops the word
// into the Library immediately. Next time it comes round it's graded like any other
// card. The runner swaps this in for whatever drill the word was assigned, via the
// isIntro branch, so a brand-new word's first contact is always a gentle teach.
//
// `prior` is a sibling meaning entry (same hanzi, different sense) the learner has
// already met. When present this is not a brand-new character but a NEW MEANING of
// a familiar one, so the heading and instruction say so explicitly — anchoring the
// new sense to the one they know rather than pretending it's all fresh.
/** Instruction line under the teach-card heading. New-word path says “word”
 *  (first sitting leads with 谢谢); char-focus keeps “character”. */
export function introCardNote({ prior, charFocus, showForm, revealed, word, t = (s) => s }) {
  if (prior) {
    return `You know ${word.hanzi} as “${prior.english}” — here's a new meaning of it`;
  }
  if (charFocus) {
    return t('High-frequency character — meet form, sound, and meaning');
  }
  if (!showForm) {
    return t('Listen first. Then meet the word.');
  }
  if (revealed) {
    return t('Sound, form, meaning — three faces of the same word');
  }
  return t('This is the word. Next: what it means.');
}

function IntroCard({ word, revealed, prior, srsMap, charFocus = false, studiedIds = null, formShown = false }) {
  const { t } = useUiLanguage();
  const sample = wordExampleSentence(word, studiedIds);
  // Sound → character uses the same expand as character → meaning (RevealBlock),
  // not a separate fade. The speaker collapses on the same clock.
  const showForm = charFocus || formShown || revealed;
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: SLOW_RATE, wait: true }),
    slowTarget: 'word',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (playedRef.current || showForm) return undefined;
    playedRef.current = true;
    const timer = setTimeout(() => audio.ref.current.playWord?.(), CARD_AUTOPLAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.hanzi]);
  const note = introCardNote({ prior, charFocus, showForm, revealed, word, t });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      {prior ? (
        <DrillHeading label={t('New meaning')} color="var(--mn-teach)" note={note} />
      ) : charFocus ? (
        <DrillHeading label={t('New character')} color="var(--mn-skill-writing)" note={note} />
      ) : (
        <DrillHeading label={t('New word')} color="var(--mn-teach)" note={note} />
      )}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
      <div
        aria-hidden={showForm}
        className={`mn-intro-speaker${showForm ? ' is-gone' : ''}`}
      >
        <button
          onClick={audio.playWord}
          aria-label={t('Play audio')}
          tabIndex={showForm ? -1 : 0}
          className={audio.playing === 'word' ? 'mn-speaking' : undefined}
          style={{
            width: 112, height: 112, borderRadius: '50%',
            background: 'color-mix(in oklab, var(--mn-teach) 14%, transparent)',
            color: 'var(--mn-teach)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'transform 160ms ease',
          }}
          onPointerDown={(e) => { e.currentTarget.style.transform = 'scale(0.96)'; }}
          onPointerUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
          onPointerLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
        >
          <SpeakerGlyph size={48} />
        </button>
      </div>
      <RevealBlock show={showForm}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <HanziHero
            hanzi={word.hanzi}
            onPlay={audio.playWord}
            speaking={audio.playing === 'word'}
            className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
          />
          {revealed && <WordMeta word={word} />}
        </div>
      </RevealBlock>
      </div>
      <RevealBlock show={revealed} className="mn-split-aside">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <Reveal bare word={word} sample={sample}
            onPlaySentence={audio.playSentence} speakingSentence={audio.playing === 'sentence'} />
          {/* Connective tissue — component/radical hook + a known-word anchor —
              stays secondary to the stars above (smaller, muted). Renders nothing
              when the word has neither, so the card stays calm. */}
          <TeachConnect word={word} srsMap={srsMap} />
        </div>
      </RevealBlock>
    </div>
  );
}

function BloomTasteCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const taste = bloomTasteFor(word);
  const [grown, setGrown] = useState(false);
  if (!taste) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <DrillHeading label={t('Grow')} color="var(--mn-skill-production)"
          note={t('A taste of Sentence Bloom')} />
        <button type="button" className="mn-cta" onClick={() => onDone?.(true)}>{t('Continue')}</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Grow')} color="var(--mn-skill-production)"
        note={t('A taste of Sentence Bloom — one word becomes a sentence')} />
      {/* Size the hanzi responsively by grapheme count so longer grown phrases
          never clip on narrow phones (e.g. 390px). */}
      <HanziHero
        hanzi={grown ? taste.grown : word.hanzi}
        onPlay={() => (grown ? speakSentence(taste.grown) : speak(word.hanzi))}
        speaking={false}
      />
      {grown && (
        <>
          <div className="mn-mono" style={{ color: 'var(--mn-text-2)' }}>{taste.py}</div>
          <div className="mn-title-3">{taste.en}</div>
          <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 320, lineHeight: 1.4 }}>
            {t('More of this when you have a few words.')}
          </div>
        </>
      )}
      {!grown ? (
        <button
          type="button"
          className="mn-cta"
          onClick={() => {
            setGrown(true);
            speakSentence(taste.grown);
          }}
        >
          {t('Grow it')}
        </button>
      ) : (
        <ContinueButton onClick={() => onDone?.(true)} />
      )}
    </div>
  );
}

// Produce-from-meaning recall — the inverse of RecallCard. Shows the English
// meaning; the learner summons the Chinese word from memory, then reveals the
// hanzi, pinyin and audio to self-check. This is the active-recall direction
// (meaning → Chinese) that mirrors how a word is actually produced in use, so it
// grades the recall skill alongside the recognition-direction card.
export function RecallProduceCard({ word, revealed, studiedIds = null, onTypedGraded = null, onTypedDone = null }) {
  const { t } = useUiLanguage();
  const sample = wordExampleSentence(word, studiedIds);
  // Optional typed pinyin (typedPinyin.js). Self-grading stays the default; a
  // typed answer grades the card itself and hands the footer to Continue.
  const [typed, setTyped] = useState(null);
  const answerShown = revealed || !!typed;
  const finishTyped = () => { if (typed) onTypedDone?.(typed.grade); };
  useAdvanceOnKey(!!typed, finishTyped);
  // The word being produced is the subject: R/S act on it, E plays the example.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: SLOW_RATE, wait: true }),
    slowTarget: 'word',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={t('Recall')} color="var(--mn-skill-recall)"
        note="Recall it from memory" />
      <div className="mn-title-2" style={{
        maxWidth: 380, textAlign: 'center',
        display: 'flex', flexWrap: 'wrap', alignItems: 'baseline',
        justifyContent: 'center', columnGap: 10, rowGap: 4,
      }}>
        <span style={{ color: 'var(--mn-text-3)', fontWeight: 400 }}>{t('Say')}</span>
        <span style={{ color: 'var(--mn-skill-recall)' }}>{word.english}</span>
        <span style={{ color: 'var(--mn-text-3)', fontWeight: 400 }}>in Chinese</span>
      </div>
      <ChineseTargetLengthHint hanzi={word.hanzi} />
      {!answerShown && onTypedDone && (
        <TypedPinyinBox word={word} onGraded={(r) => { setTyped(r); onTypedGraded?.(); }} />
      )}
      {/* Two reveal blocks on one clock: the produced hanzi stays in the prompt
          column; meta, pinyin and the example form the answer panel, which on
          wide desktops docks to the right (tokens.css "Split reveal"). Stacked,
          `mn-split-join` pulls the second block up to the old 6px rhythm. */}
      <RevealBlock show={answerShown}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          {typed && <TypedPinyinVerdict result={typed} word={word} />}
          <HanziHero
            hanzi={word.hanzi}
            onPlay={audio.playWord}
            speaking={audio.playing === 'word'}
            className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
          />
        </div>
      </RevealBlock>
      <RevealBlock show={answerShown} className="mn-split-aside mn-split-join">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <WordMeta word={word} />
          <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} />
          {sample && (
            <SampleBox sample={sample} onPlay={audio.playSentence}
              speaking={audio.playing === 'sentence'} style={{ marginTop: 14 }} />
          )}
        </div>
      </RevealBlock>
      {typed && <ContinueButton onClick={finishTyped} grade={typed.grade} />}
    </div>
  );
}

// Character-meaning drill: one character, "what does it mean?". For a multi-char
// word the target is its first curated component, and the reveal also shows the
// whole word so the learner connects the part to the compound it builds.
function CharMeaningCard({ word, revealed }) {
  const { t } = useUiLanguage();
  const target = charMeaningTarget(word);
  // The on-screen hero is this card's target CHARACTER (which may be a component
  // of a longer word), so R/S act on target.char — not word.hanzi. There's no example
  // sentence here, so E no-ops. Hook called before the early return to keep hook
  // order stable; the target falls back to the headword when target is absent.
  const audio = useCardAudio({
    word: () => speak(target?.char || word.hanzi, { wait: true }),
    slow: () => speak(target?.char || word.hanzi, { rate: SLOW_RATE, wait: true }),
    slowTarget: 'word',
  });
  if (!target) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn'target be picked
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={t('Character')} color="var(--mn-skill-recall)"
        note="What does this character mean?" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <HanziHero
          hanzi={target.char}
          onPlay={audio.playWord}
          speaking={audio.playing === 'word'}
          className="mn-hanzi-hero mn-hanzi-hero-1"
        />
        {/* Only when the focus character IS the whole word does word.type
            describe it; for a component of a longer word it would mislead. */}
        <WordMeta word={word} showType={word.hanzi.length === 1} />
      </div>
      <RevealBlock show={revealed} className="mn-split-aside">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div className="mn-title-2" style={{ color: 'var(--mn-skill-recall)' }}>{target.meaning}</div>
          {!target.parts && (
            <PinyinLabel hanzi={target.char} pinyin={word.pinyin} onPlay={() => speak(target.char)} />
          )}
          {target.parts && (
            <div style={{ marginTop: 12, padding: '14px 16px', borderRadius: 12,
              background: 'var(--mn-surface-2)', width: '100%', textAlign: 'center' }}>
              <div className="mn-hanzi" style={{ fontSize: 24 }}>
                {target.parts.map((p, i) => (
                  <span key={i} style={{ color: i === 0 ? 'var(--mn-skill-recall)' : 'var(--mn-text-2)' }}>{p.char}</span>
                ))}
              </div>
              <div className="mn-mono mn-caption" style={{ marginTop: 4 }}>{word.pinyin}</div>
              <div className="mn-gloss" style={{ marginTop: 2 }}>{word.english}</div>
              <div className="mn-caption" style={{ marginTop: 8, color: 'var(--mn-text-3)' }}>
                {target.parts.map(p => `${p.char} ${p.meaning}`).join('  ·  ')}
              </div>
            </div>
          )}
        </div>
      </RevealBlock>
    </div>
  );
}

// Cloze drill: an example sentence with the target word blanked out. The learner
// recalls the missing word from the surrounding context + the English; reveal
// fills the blank and shows the word. Graded on reading.
function ClozeCard({ word, revealed, studiedIds = null }) {
  const { t } = useUiLanguage();
  const sample = clozeSample(word, studiedIds);
  // The sentence is the subject: E plays it, S slows it (a deliberate audio
  // hint), R plays the isolated answer word. Hook called before the early return
  // to keep hook order stable across renders.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: sample?.zh ? () => speakSentence(sample.zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  if (!sample) return <RecallCard word={word} revealed={revealed} studiedIds={studiedIds} />; // safety: shouldn't be picked
  // Segment-aware blanking: every standalone occurrence of the answer is a ＿＿
  // gap (reduplications fully blanked; compounds never mis-sliced).
  const blanked = blankAnchorTokens(sample.zh, word.hanzi);
  if (!blanked) return <RecallCard word={word} revealed={revealed} />;
  const blankParts = blanked.split('＿＿');
  const revealedSegs = highlightWordInSentence(sample.zh, word.hanzi);
  const speakingSentence = audio.playing === 'sentence';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Cloze')} color="var(--mn-skill-reading)"
        note="Recall the word that fills the blank" />
      {revealed ? (
        // Once revealed the blank is filled, so the line is a real sentence —
        // give it a leading speaker (house rule: speaker before the hanzi).
        <button
          onClick={audio.playSentence}
          aria-label={t('Play sentence')}
          style={{ display: 'inline-flex', alignItems: 'center', background: 'transparent', maxWidth: 480, cursor: 'pointer' }}
        >
          <span className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 36, lineHeight: 1.5, textAlign: 'center' }}>
            {revealedSegs.map((seg, i) => (
              seg.highlighted
                ? <span key={i} style={{ color: 'var(--mn-skill-reading)', fontWeight: 500 }}>{seg.text}</span>
                : <span key={i}>{seg.text}</span>
            ))}
          </span>
        </button>
      ) : (
        <div className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 36, lineHeight: 1.5, textAlign: 'center' }}>
          {blankParts.map((part, i) => (
            <span key={i}>
              {part}
              {i < blankParts.length - 1 && (
                <span style={{ color: 'var(--mn-skill-reading)', fontWeight: 400 }}>＿＿</span>
              )}
            </span>
          ))}
        </div>
      )}
      <div className="mn-gloss" style={{ textAlign: 'center' }}>{sample.en}</div>
      <RevealBlock show={revealed} className="mn-split-aside">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <button onClick={audio.playWord} className={`mn-mono${audio.playing === 'word' ? ' mn-speaking' : ''}`}
            aria-label={t('Play pronunciation')}
            style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500, cursor: 'pointer' }}>
            {word.pinyin}
          </button>
          <div className="mn-title-3">{word.english}</div>
          <div className="mn-mono" style={{ color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500, marginTop: 4 }}>{sample.py}</div>
        </div>
      </RevealBlock>
    </div>
  );
}

function pinyinKey(pinyin) {
  return String(pinyin || '').normalize('NFC').toLowerCase().replace(/[\s'’·-]/g, '');
}

function tonelessPinyinKey(pinyin) {
  return pinyinKey(pinyin).normalize('NFD').replace(/[\u0300-\u036f0-9]/g, '');
}

/**
 * Other vocab whose English must not appear as a "wrong" meaning option:
 * another meaning of the same hanzi, or a homophone (same pinyin with tones,
 * or the same syllables with tones stripped).
 */
const meaningBlockCache = new Map();

export function meaningChoiceBlocks(word) {
  if (!word?.id) return [];
  const hit = meaningBlockCache.get(word.id);
  if (hit) return hit.blocks;
  const p = pinyinKey(word.pinyin);
  const q = tonelessPinyinKey(word.pinyin);
  const blocks = vocab.filter((d) => (
    d
    && d.id !== word.id
    && d.english
    && (
      d.hanzi === word.hanzi
      || (!!p && (pinyinKey(d.pinyin) === p || (!!q && tonelessPinyinKey(d.pinyin) === q)))
    )
  ));
  const norm = (s) => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  const state = {
    blocks,
    norms: new Set(blocks.map((d) => norm(d.english))),
    overlaps: compileGlossBlock(blocks.map((d) => d.english)),
  };
  meaningBlockCache.set(word.id, state);
  return blocks;
}

function blockedMeaningState(word) {
  meaningChoiceBlocks(word);
  return meaningBlockCache.get(word?.id) || { norms: new Set(), overlaps: () => false };
}

export function meaningFoilAllowed(word, english, used, usedMeanings, norm) {
  if (!english || used.has(norm(english))) return false;
  const blocked = blockedMeaningState(word);
  if (blocked.norms.has(norm(english))) return false;
  if (blocked.overlaps(english)) return false;
  // Answer + foils kept so far: every pair on the card must be clearly
  // distinguishable (meaningFoils.js — family, word-subset, shared content word).
  return !clashesWithAny(usedMeanings, english);
}

function walkShuffled(pool, visit) {
  const n = pool.length;
  const order = new Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(Math.random() * (n - i));
    const pick = order[j];
    order[j] = order[i];
    if (visit(pool[pick])) return;
  }
}

/**
 * English foils for a meaning multiple-choice. Bank distractors first, then a
 * random walk that stops once `count` glosses pass the meaning filter.
 * The filter is the expensive part — it must not run on the whole vocabulary
 * before the first keepers are known.
 */
export function fillMeaningDistractors(word, opts = {}) {
  const foils = drawMeaningFoils(word, opts);
  // `withWords`: each foil keeps the vocab entry its gloss came from
  // ({ text, word }) so a wrong pick can say what it means ("同学 = classmate").
  return opts.withWords ? foils : foils.map((f) => f.text);
}

function drawMeaningFoils(word, {
  count = 2,
  excludeComponents = false,
  sameHsk = false,
  pool = vocab,
} = {}) {
  if (!word?.english || count <= 0) return [];
  const norm = (s) => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
  const used = new Set([norm(word.english)]);
  const usedMeanings = [word.english];
  const foils = [];
  const accept = (v) => {
    const english = v?.english;
    if (!meaningFoilAllowed(word, english, used, usedMeanings, norm)) return false;
    used.add(norm(english));
    usedMeanings.push(english);
    foils.push({ text: english, word: v });
    return true;
  };

  for (const d of bankDistractors(word.id, {
    count,
    exclude: new Set([word.id]),
    resolve: (id) => VOCAB_BY_ID[id],
    excludeComponentsOf: excludeComponents ? word.hanzi : null,
  })) {
    accept(d);
    if (foils.length >= count) return foils;
  }

  const sameType = [];
  const rest = [];
  for (const v of pool) {
    if (!v?.english || v.id === word.id) continue;
    if (sameHsk && v.hsk != null && word.hsk != null && v.hsk !== word.hsk) continue;
    if (excludeComponents && isComponentOverlap(word.hanzi, v.hanzi)) continue;
    if (v.type === word.type) sameType.push(v);
    else rest.push(v);
  }
  const consider = (v) => {
    accept(v);
    return foils.length >= count;
  };
  walkShuffled(sameType, consider);
  if (foils.length < count) walkShuffled(rest, consider);
  return foils;
}

/** English-meaning options for Word listening (not hanzi — that's Which word). */
export function listeningMeaningOptions(word) {
  if (!word?.english) return null;
  const distractors = fillMeaningDistractors(word, {
    count: 2,
    excludeComponents: true,
    sameHsk: true,
    withWords: true,
  });
  if (distractors.length < 2) return null;
  const options = [
    { text: word.english, correct: true },
    ...distractors.map((f) => ({ text: f.text, correct: false, word: f.word })),
  ].sort(() => Math.random() - 0.5);
  return options;
}

function ListeningAnswer({
  word, studiedIds, selectedId, setSelectedId, audio, compact,
}) {
  const { t } = useUiLanguage();
  const matches = exactPinyinStudiedMatches(word, studiedIds);
  const selectedWord = matches.find((match) => match.id === selectedId) || matches[0] || word;
  const sample = wordExampleSentence(selectedWord, studiedIds);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <HanziHero
        hanzi={selectedWord.hanzi}
        onPlay={audio.playWord}
        speaking={audio.playing === 'word'}
        hanziStyle={{
          fontSize: compact ? 64 : 88, fontWeight: 300, lineHeight: 1,
          fontFamily: 'var(--mn-font-hanzi)', color: 'var(--mn-text)',
        }}
      />
      <PinyinLabel hanzi={selectedWord.hanzi} pinyin={selectedWord.pinyin} />
      <div className="mn-title-2 mn-listen-answer-gloss">{selectedWord.english}</div>
      {matches.length > 1 && setSelectedId && (
        <div
          aria-label={t('Studied words with the same pinyin')}
          style={{
            display: 'flex', flexWrap: 'wrap', justifyContent: 'center',
            gap: 8, maxWidth: 520, marginTop: 8,
          }}
        >
          {matches.map((match) => {
            const active = match.id === selectedWord.id;
            return (
              <button
                type="button"
                key={match.id}
                onClick={() => setSelectedId(match.id)}
                className="mn-pill"
                aria-pressed={active}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  borderColor: active ? 'var(--mn-selection-border)' : undefined,
                  background: active ? 'var(--mn-selection-bg)' : undefined,
                  color: active ? 'var(--mn-tint)' : 'var(--mn-text-2)',
                  boxShadow: 'none',
                }}
              >
                <span className="mn-hanzi" style={{ fontSize: 18, lineHeight: 1 }}>{match.hanzi}</span>
                <span>{match.english}</span>
              </button>
            );
          })}
        </div>
      )}
      {sample && (
        <SampleBox sample={sample} onPlay={audio.playSentence}
          speaking={audio.playing === 'sentence'} style={{ marginTop: 18 }} />
      )}
    </div>
  );
}

export function ListeningCard({ word, revealed, studiedIds = null, onDone = null }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const options = useMemo(() => listeningMeaningOptions(word), [word.id]);
  const { picked, choose, advance } = useGradedAdvance(onDone || (() => {}), options);
  const [selectedId, setSelectedId] = useState(word?.id || '');
  useEffect(() => { setSelectedId(word?.id || ''); }, [word?.id]);
  const sample = wordExampleSentence(word, studiedIds);
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: () => speak(word.hanzi, { rate: SLOW_RATE, wait: true }),
    slowTarget: 'word',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const timer = setTimeout(() => audio.ref.current.playWord?.(), CARD_AUTOPLAY_MS);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.hanzi]);

  const showAnswer = revealed || (onDone && picked != null);
  const disc = isDesktop ? 120 : (showAnswer ? 80 : 112);

  if (!onDone) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <DrillHeading label={t('Word listening')} color="var(--mn-skill-listening)"
          note={t('Listen, then choose the meaning')} />
        <button
          onClick={audio.playWord}
          aria-label={t('Play audio')}
          className={`mn-listen-disc${audio.playing === 'word' ? ' mn-speaking' : ''}`}
          style={{
            width: disc, height: disc, borderRadius: '50%',
            background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
            color: 'var(--mn-skill-listening)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <SpeakerGlyph size={isDesktop ? 48 : 40} />
        </button>
        {revealed && (
          <ListeningAnswer
            word={word}
            studiedIds={studiedIds}
            selectedId={selectedId}
            setSelectedId={setSelectedId}
            audio={audio}
            compact
          />
        )}
      </div>
    );
  }

  if (!options) {
    return (
      <ListeningCard word={word} revealed studiedIds={studiedIds} />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 16 : 12 }}>
      <DrillHeading label={t('Word listening')} color="var(--mn-skill-listening)"
        note={t('Listen, then choose the meaning')} />
      <button
        onClick={audio.playWord}
        aria-label={t('Play audio')}
        className={`mn-listen-disc is-word${audio.playing === 'word' ? ' mn-speaking' : ''}`}
        style={{
          width: disc, height: disc, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={(e) => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={isDesktop ? 48 : 40} />
      </button>
      {picked == null && (
        <button
          onClick={audio.playSlow}
          className="mn-pill"
          style={{
            background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
            color: 'var(--mn-skill-listening)',
          }}
        >
          {t('Slow')}
        </button>
      )}
      {/* `mn-opt-list-fold`: once answered, phones fold away the untouched
          meanings — the answer panel below names the word (tokens.css). */}
      <div className="mn-opt-list-fold" style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect
            ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
            : showWrong
              ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
              : 'var(--mn-surface-2)';
          return (
            <button
              key={`${opt.text}-${i}`}
              type="button"
              onClick={() => choose(i, opt.correct)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                textAlign: 'left', padding: '14px 16px', borderRadius: 14,
                background: bg, border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      {picked != null && !options[picked]?.correct && <PickedMeaningNote word={options[picked]?.word} />}
      {picked != null && (
        <div className="mn-split-aside">
          <ListeningAnswer
            word={word}
            studiedIds={studiedIds}
            selectedId={selectedId}
            setSelectedId={setSelectedId}
            audio={audio}
            compact
          />
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Highlight the target hanzi inside a sample sentence so the learner sees
// the word in real context. Uses standalone-word matching so we don't paint
// 中 inside 中国 (etc.). Falls back to plain text if no match found.
function highlight(zh, target) {
  return highlightWordInSentence(zh, target).map((seg) => (
    seg.highlighted ? { text: seg.text, hit: true } : { text: seg.text }
  ));
}

// Sentence-listening drill — hear a whole sentence (no text shown) and grasp it,
// then reveal the sentence with the target word highlighted, its pinyin and
// English. Trains comprehension of connected speech beyond the isolated-word
// listening card → graded on listening. Gated to words that have a sentence.
function SentenceListeningCard({ word, revealed, studiedIds = null }) {
  const { t } = useUiLanguage();
  // Prefer a sentence the learner mostly knows (i+1) among those containing the
  // target word; falls back to today's find-or-first when the index is unloaded
  // or nothing scores higher. Memoized on word.id so the async index can't swap
  // the played sentence out mid-card (the card is key={word.id}). Shared helper
  // so sessionShownSentenceZh resolves the exact same line (see its comment).
  const sample = useMemo(
    () => listenSentenceSample(word, studiedIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [word.id],
  );
  const zh = sample?.zh;
  // The whole sentence IS this card's subject, so E and S both act on it; R
  // still plays the isolated headword for a targeted re-listen.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: zh ? () => speakSentence(zh, { wait: true }) : null,
    slow: zh ? () => speakSentence(zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!zh || playedRef.current) return;
    playedRef.current = true;
    const t = setTimeout(() => audio.ref.current.playSentence?.(), CARD_AUTOPLAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zh]);

  if (!sample) return <ListeningCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const parts = highlight(sample.zh, word.hanzi);
  const speakingSentence = audio.playing === 'sentence';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={t('Sentence')} color="var(--mn-skill-listening)"
        note="Listen to the whole sentence, then check" />
      <button
        onClick={audio.playSentence}
        aria-label={t('Play sentence')}
        className={speakingSentence ? 'mn-speaking' : undefined}
        style={{
          width: 132, height: 132, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={56} />
      </button>
      <div
        aria-hidden={revealed}
        style={{
          maxHeight: revealed ? 0 : 48,
          opacity: revealed ? 0 : 1,
          overflow: 'hidden',
          transition: `max-height ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1), opacity ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1)`,
          pointerEvents: revealed ? 'none' : 'auto',
        }}
      >
        <button
          onClick={audio.playSlow}
          className="mn-pill"
          tabIndex={revealed ? -1 : 0}
          style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                   color: 'var(--mn-skill-listening)' }}
        >
          {t('Slow')}
        </button>
      </div>
      <RevealBlock show={revealed} style={{ width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: '100%' }}>
          <div className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 34, lineHeight: 1.5, textAlign: 'center' }}>
            {parts.map((p, i) => p.hit ? (
              // Ink tint only — no pill background. A filled square stacked on the
              // sentence's .mn-speaking wash reads as a double highlight.
              <span key={i} style={{ color: 'var(--mn-skill-listening)', fontWeight: 500 }}>{p.text}</span>
            ) : <span key={i}>{p.text}</span>)}
          </div>
          <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{sample.py}</div>
          <div className="mn-gloss">{sample.en}</div>
        </div>
      </RevealBlock>
    </div>
  );
}


export function ReadingCard({ word, revealed, studiedIds = null }) {
  const { t } = useUiLanguage();
  // Prefer a sentence the learner can parse. Near-zero refuses opaque companions
  // (readingSample → pickZeroLevelSentence); mature uses i+1 then any example.
  // Memoized on word.id so the pick is fixed for this card's lifetime —
  // an async index arriving mid-card can't swap the sentence out (the card is
  // key={word.id}, so this instance keeps its already-chosen sentence). Shared
  // helper so sessionShownSentenceZh resolves the exact same line.
  const sample = useMemo(
    () => readingSample(word, studiedIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [word.id],
  );
  // The sentence being read is the subject: E plays it, S slows it. R plays the
  // isolated headword.
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: sample?.zh ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: sample?.zh ? () => speakSentence(sample.zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  // No sample fallback handled by mode reassignment, but be defensive
  if (!sample) return <RecallCard word={word} revealed={revealed} studiedIds={studiedIds} />;
  const parts = highlight(sample.zh, word.hanzi);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Reading')} color="var(--mn-skill-reading)"
        note="Work out the highlighted word in the sentence" />
      <button
        onClick={audio.playSentence}
        aria-label={t('Play sentence')}
        style={{ display: 'inline-flex', alignItems: 'center',
          background: 'transparent', maxWidth: 480, padding: '8px 0', cursor: 'pointer' }}
      >
        <span className={`mn-hanzi${audio.playing === 'sentence' ? ' mn-speaking' : ''}`} style={{ fontSize: 34, lineHeight: 1.5, fontWeight: 400, textAlign: 'center' }}>
          {parts.map((p, i) => p.hit ? (
            // Color weight only (same as cloze / in-context) — no square wash
            // under the target; .mn-speaking already lights the full line.
            <span key={i} style={{ color: 'var(--mn-skill-reading)', fontWeight: 500 }}>{p.text}</span>
          ) : <span key={i}>{p.text}</span>)}
        </span>
      </button>
      <RevealBlock show={revealed}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <button
            onClick={audio.playWord}
            aria-label={t('Play pronunciation')}
            style={{ display: 'inline-flex', alignItems: 'center',
              color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500, cursor: 'pointer' }}
            className={`mn-mono${audio.playing === 'word' ? ' mn-speaking' : ''}`}
          >
            {word.pinyin}
          </button>
          <div className="mn-title-2">{word.english}</div>
          <div className="mn-mono mn-caption" style={{ fontSize: 15, marginTop: 12 }}>{sample.py}</div>
          <div className="mn-gloss">{sample.en}</div>
        </div>
      </RevealBlock>
    </div>
  );
}






// A card hands its own audio to the runner's four desktop keys — Q (word),
// W (slow word), E (example sentence), R (slow sentence) — AND gets back the
// transient "now playing" highlight. The keys are deconflated: Q/W act on the
// headword, E/R act on the card's example (E/R no-op when there is none). The
// card registers Slow for its primary subject (`slowTarget`); the runner
// synthesises the other subject's slow at 0.6×.
//
// Each play uses wait:true, so the promise resolves on playback END *and* on
// interruption (a new speak/stopSpeaking pauses the audio, which the
// wait-listener catches). That's what makes the `.mn-speaking` flag honest: it
// clears on finish, when another play interrupts it, and on unmount.
//
// Cards pass the concrete plays they support (omit `sentence` and E no-ops) and
// read back `playing` ('word' | 'sentence' | null) to class the matching line.
// The play* helpers are the same actions wired for on-screen taps so a click
// lights the line up exactly like the key. `ref` exposes the latest helpers for
// auto-play effects that must not re-subscribe on every render.
const CardReplayContext = createContext(null);
export function useCardAudio({ word, sentence, slow, slowTarget = 'word' } = {}) {
  const ctxRef = useContext(CardReplayContext);
  const [playing, setPlaying] = useState(null); // 'word' | 'sentence' | null
  // A monotonic token guards against a stale finally() clearing a highlight that
  // a newer play already re-lit; bumping it on unmount also invalidates any
  // in-flight play so it can't setState on a gone card.
  const seq = useRef(0);
  useEffect(() => () => { seq.current += 1; }, []);

  const play = (target, fn) => {
    if (!fn) return Promise.resolve();
    const my = (seq.current += 1);
    setPlaying(target);
    return Promise.resolve(fn()).catch(() => {}).finally(() => {
      if (seq.current === my) setPlaying(null);
    });
  };
  const playWord = word ? () => play('word', word) : undefined;
  const playSentence = sentence ? () => play('sentence', sentence) : undefined;
  const playSlow = slow ? () => play(slowTarget, slow) : undefined;

  // Register the actions behind the runner's Q / W / E / R keys AND keep the
  // latest helpers in a ref for auto-play effects (guarded by their own
  // playedRef) to reach without an unstable dep. No dep array: re-register every
  // render so the captured word/sentence stay current; clear on unmount so a
  // word-only card after a sentence card can't inherit a stale example.
  const ref = useRef({});
  useEffect(() => {
    ref.current = { playWord, playSentence, playSlow };
    // slowTarget rides along so the runner's S / ⇧S split knows which subject this
    // card's registered Slow already covers (the OTHER subject it synthesises).
    if (ctxRef) ctxRef.current = { word: playWord || null, sentence: playSentence || null, slow: playSlow || null, slowTarget };
    return () => { if (ctxRef) ctxRef.current = null; };
  });

  return { playing, playWord, playSentence, playSlow, ref };
}

// The explicit "next card" control for self-grading drills. Sits below the
// revealed answer so the learner advances at their own pace.
// When the runner provides ComebackContext and the card's grade is known (the
// pick reported via useGradedAdvance, or an explicit `grade`), one quiet line
// above it says when the word comes back (comeback.js, read-only).
export function ContinueButton({ onClick, grade = null }) {
  const { t } = useUiLanguage();
  const cb = useContext(ComebackContext);
  let line = null;
  if (cb) {
    const ok = grade ? null : cb.result?.();
    const key = grade || (ok == null ? null : ok ? 'good' : 'again');
    if (key) {
      line = comebackLine(previewComebackDays(cb.entry, cb.skill, key), { gentle: !gradeWritesSrs(cb.mode, key) });
    }
  }
  return (
    <RevealBlock style={{ width: '100%' }}>
      {line && (
        <div data-comeback className="mn-caption" style={{ textAlign: 'center', color: 'var(--mn-text-2)', marginBottom: 6 }}>
          {t(line.key, line.vars)}
        </div>
      )}
      <button className="mn-cta" onClick={onClick} style={{ marginTop: 4 }}>
        {t('Continue')}
      </button>
    </RevealBlock>
  );
}




// Card advance transition — pure opacity fade-out → empty hold → fade-in.
// CardSwap lives in CardSwap.jsx (shared with Tone Gym). Session end UI is
// SessionResults.jsx — the marquee post-round payoff.


// Radical-recall drill — a reveal+rate flashcard for character components. Shows
// a radical (its in-word form); the learner recalls what it means and which
// characters use it, then reveals the meaning, a mnemonic, and example chars (the
// source word's char highlighted). Builds character-structure knowledge → graded
// on writing.
function RadicalRecallCard({ word, revealed }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const r = radicalForWord(word);
  if (!r) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const { char, def } = r;
  const glyph = def.form || def.hz;
  // Fewer example characters on mobile (the reveal already carries meaning +
  // mnemonic + a "seen in" line) so the wrapped grid stays within one screen.
  const examples = [...new Set(def.chars)].slice(0, isDesktop ? 8 : 6);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <DrillHeading label={t('Radical')} color="var(--mn-skill-writing)"
        note="Recall its meaning and characters that use it" />
      <div className="mn-hanzi" style={{ fontSize: 96, lineHeight: 1, color: 'var(--mn-skill-writing)' }}>{glyph}</div>
      {def.form && def.form !== def.hz && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>standalone form {def.hz}</div>
      )}
      <RevealBlock show={revealed}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div className="mn-title-2" style={{ color: 'var(--mn-skill-writing)' }}>{def.meaning}</div>
          <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 320, textAlign: 'center' }}>{def.mnemonic}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 }}>
            {examples.map(c => (
              <span key={c} className="mn-hanzi" style={{
                fontSize: 22, padding: '4px 10px', borderRadius: 8,
                background: c === char ? 'color-mix(in oklab, var(--mn-skill-writing) 18%, transparent)' : 'var(--mn-surface-2)',
                color: c === char ? 'var(--mn-skill-writing)' : 'var(--mn-text)',
              }}>{c}</span>
            ))}
          </div>
          <div className="mn-caption" style={{ marginTop: 6, color: 'var(--mn-text-2)' }}>
            seen in {word.hanzi} · {word.english}
          </div>
        </div>
      </RevealBlock>
    </div>
  );
}

// Grammar drill — a reveal+rate flashcard for particles and prepositions. Shows
// the word; the learner recalls how it works in a sentence, then reveals its
// function, the pattern, a usage tip, and worked examples. Sentence-pattern
// comprehension → graded on reading.
// Quiet inline disclosure: a text button that expands its children in place.
// The expanded body scrolls inside the card (tokens.css `.mn-disclosure-body`)
// so the full text never pushes the rating row off screen.
export function Disclosure({ label, hideLabel, children, id }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mn-disclosure">
      <button
        type="button"
        className="mn-disclosure-toggle"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{open ? (hideLabel || label) : label}</span>
        <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M3 5.25 7 9.25 11 5.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id={id} className="mn-disclosure-body">
          {children}
        </div>
      )}
    </div>
  );
}

export function GrammarCard({ word, revealed, studiedIds = null }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const g = grammarInfoFor(word);
  const examples = pickGroundedGrammarExamples(word, studiedIds, isDesktop ? 2 : 1);
  // The first worked example is replayable after reveal. Hook before the early
  // return to keep hook order stable.
  const ex0 = examples[0];
  const tipChunks = useMemo(
    () => splitTeachingTip(g?.tip).map((chunk) => annotateGrammarTip(chunk, g?.examples)),
    [g?.tip, g?.examples],
  );
  const audio = useCardAudio({
    sentence: ex0?.zh ? () => speakSentence(ex0.zh, { wait: true }) : null,
    slow: ex0?.zh ? () => speakSentence(ex0.zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  if (!g) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const prompt = g.drillPrompt || {};
  const summary = grammarSummary(g);
  // The single best example: the grounded worked example (built from words the
  // learner knows), else the rule-question's own example.
  const best = ex0 || (prompt.example?.zh ? prompt.example : null);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, width: '100%' }}>
      <DrillHeading label={t('Grammar')} color="var(--mn-skill-reading)"
        note="Answer the bounded rule question, then reveal" />
      <div className="mn-title-2" style={{
        color: 'var(--mn-text)',
        textAlign: 'center',
        // Prompt is a full sentence/question — keep it smaller than a headword
        // so multi-line grammar questions don't dominate the card.
        fontSize: isDesktop ? 20 : 17,
        fontWeight: 600,
        lineHeight: 1.35,
        maxWidth: 560,
      }}>
        {prompt.question || g.function}
      </div>
      {/* Reveal = the rule in one breath: title, ONE summary sentence, the best
          example. The full teaching text (answer, pattern, tip, more examples)
          waits behind "See the full rule" — collapsed by default, so the card
          fits the viewport; expanded, it scrolls inside the card. */}
      <RevealBlock show={revealed} style={{ width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 10, width: '100%' }}>
          <div className="mn-title-3" data-grammar-title style={{ color: 'var(--mn-skill-reading)', textAlign: 'center', lineHeight: 1.3 }}>
            {g.title || g.function}
          </div>
          {summary && (
            <div className="mn-body" data-grammar-summary style={{ color: 'var(--mn-text)', textAlign: 'center', lineHeight: 1.45 }}>
              {summary}
            </div>
          )}
          {best && (
            <div className="mn-grammar-example" style={{ padding: '10px 14px', borderRadius: 12,
              background: 'var(--mn-surface-2)', width: '100%', textAlign: 'left' }}>
              <SentenceLine zh={best.zh} py={best.py} hanziStyle={{ fontSize: isDesktop ? 26 : 22 }} style={{ marginBottom: 2 }}
                onPlay={best === ex0 ? audio.playSentence : () => speakSentence(best.zh)}
                speaking={best === ex0 && audio.playing === 'sentence'} />
              {best.en && <div className="mn-gloss">{best.en}</div>}
            </div>
          )}
          <Disclosure id={`grammar-full-${word.id}`} label={t('See the full rule')} hideLabel={t('Hide the full rule')}>
            <div data-grammar-full style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
              {prompt.answer && (
                <div className="mn-callout" style={{ color: 'var(--mn-text)' }}>{prompt.answer}</div>
              )}
              {g.pattern && (
                <div className="mn-mono" style={{ color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500, lineHeight: 1.35 }}>{g.pattern}</div>
              )}
              {tipChunks.map((chunk, i) => (
                <div key={i} className="mn-body" style={{ color: 'var(--mn-text-2)', lineHeight: 1.6 }}>{chunk}</div>
              ))}
              {prompt.example?.zh && best !== prompt.example && (
                <div>
                  <div className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1.3 }}>{prompt.example.zh}</div>
                  {prompt.example.py && <div className="mn-mono mn-caption" style={{ marginTop: 2 }}>{prompt.example.py}</div>}
                  {prompt.example.en && <div className="mn-gloss" style={{ fontSize: 16 }}>{prompt.example.en}</div>}
                </div>
              )}
              {examples.slice(1).map((ex, i) => (
                <div key={ex.zh + i}>
                  <SentenceLine zh={ex.zh} py={ex.py} hanziStyle={{ fontSize: 22 }} style={{ marginBottom: 2 }}
                    onPlay={() => speakSentence(ex.zh)} />
                  <div className="mn-gloss" style={{ fontSize: 16 }}>{ex.en}</div>
                </div>
              ))}
            </div>
          </Disclosure>
        </div>
      </RevealBlock>
    </div>
  );
}

function GrammarApplyCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const item = word?._grammarApply;
  const { picked, choose, advance } = useGradedAdvance(onDone, item?.options);
  const audio = useCardAudio({
    sentence: item?.example?.zh ? () => speakSentence(item.example.zh, { wait: true }) : null,
    slow: item?.example?.zh ? () => speakSentence(item.example.zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  if (!item) return <RecallCard word={word} revealed />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%' }}>
      <DrillHeading
        label={t('Apply it')}
        color="var(--mn-skill-reading)"
        note={t('Pick the word that fits')}
      />
      <div
        className="mn-hanzi"
        style={{ fontSize: 28, lineHeight: 1.45, textAlign: 'center' }}
      >
        {item.blankZh}
      </div>
      {picked != null && item.example?.py && (
        <div className="mn-mono mn-caption">{item.example.py}</div>
      )}
      {picked != null && item.example?.en && (
        <div className="mn-gloss">{item.example.en}</div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {item.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect
            ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
            : showWrong
              ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
              : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi}
              type="button"
              data-n={i + 1}
              className={optFeedbackClass(showCorrect, showWrong)}
              onClick={() => choose(i, opt.correct)}
              style={{
                padding: '14px 16px',
                borderRadius: 14,
                background: bg,
                border: `2px solid ${border}`,
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'border-color 200ms ease, background 200ms ease',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 22 }}>{opt.hanzi}</span>
            </button>
          );
        })}
      </div>
      {picked != null && (
        <>
          {item.example?.zh && (
            <button
              type="button"
              className="mn-pill"
              onClick={audio.playSentence}
              style={{
                background: 'color-mix(in oklab, var(--mn-skill-reading) 12%, transparent)',
                color: 'var(--mn-skill-reading)',
              }}
            >
              {t('Play sentence')}
            </button>
          )}
          <ContinueButton onClick={advance} />
        </>
      )}
    </div>
  );
}

// Sentence shadow — hear a whole sentence, repeat it aloud, then self-rate your
// speaking. Reveal+rate (not self-graded): the reveal shows the sentence + pinyin
// + English and a prominent "play original again" so the learner can compare
// before rating → graded on production. Mic capture is intentionally out of scope.
function SentenceShadowCard({ word, revealed, studiedIds = null }) {
  const { t } = useUiLanguage();
  const sample = useMemo(() => sentenceShadowSample(word, studiedIds), [word.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const zh = sample?.zh;
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: zh ? () => speakSentence(zh, { wait: true }) : null,
    slow: zh ? () => speakSentence(zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!zh || playedRef.current) return;
    playedRef.current = true;
    const t = setTimeout(() => audio.ref.current.playSentence?.(), CARD_AUTOPLAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zh]);

  if (!sample) return <ListeningCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  const speakingSentence = audio.playing === 'sentence';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={t('Sentence shadow')} color="var(--mn-skill-production)"
        note="Listen, repeat aloud, then rate yourself" />
      <button
        onClick={audio.playSentence}
        aria-label={t('Play sentence')}
        className={speakingSentence ? 'mn-speaking' : undefined}
        style={{
          width: 132, height: 132, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-production) 14%, transparent)',
          color: 'var(--mn-skill-production)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={56} />
      </button>
      <div
        aria-hidden={revealed}
        style={{
          maxHeight: revealed ? 0 : 48,
          opacity: revealed ? 0 : 1,
          overflow: 'hidden',
          transition: `max-height ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1), opacity ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1)`,
          pointerEvents: revealed ? 'none' : 'auto',
        }}
      >
        <button
          onClick={audio.playSlow}
          className="mn-pill"
          tabIndex={revealed ? -1 : 0}
          style={{ background: 'color-mix(in oklab, var(--mn-skill-production) 12%, transparent)',
                   color: 'var(--mn-skill-production)' }}
        >
          {t('Slow')}
        </button>
      </div>
      <RevealBlock show={revealed} style={{ width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, width: '100%' }}>
          <div className={`mn-hanzi${speakingSentence ? ' mn-speaking' : ''}`} style={{ fontSize: 32, lineHeight: 1.5, textAlign: 'center' }}>
            {sample.zh}
          </div>
          <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{sample.py}</div>
          <div className="mn-gloss">{sample.en}</div>
          <button
            onClick={audio.playSentence}
            className="mn-pill"
            style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'color-mix(in oklab, var(--mn-skill-production) 12%, transparent)',
              color: 'var(--mn-skill-production)' }}
          >
            <SpeakerGlyph size={14} /> {t('Play original again')}
          </button>
        </div>
      </RevealBlock>
    </div>
  );
}

// Speed reading — sentence flashes with a countdown; learner reads aloud, then
// hears the native sentence only after the feedback phase is visible and
// self-rates (pattern A). Optional pinyin support (sticky). Timer expiry or
// "Done reading" triggers the runner reveal via onReveal.
const SPEED_PINYIN_KEY = 'hanzi_speed_read_pinyin';
const SPEED_READING_FEEDBACK_AUDIO_DELAY_MS = CARD_REVEAL_EXPAND_MS + 60;
const readSpeedPinyinPref = () => {
  try { return localStorage.getItem(SPEED_PINYIN_KEY) === '1'; } catch { return false; }
};

export function SpeedReadingCard({ word, revealed, studiedIds = null, onReveal }) {
  const { t } = useUiLanguage();
  const sample = useMemo(
    () => speedReadingSample(word, studiedIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [word.id],
  );
  const durationSec = useMemo(() => speedReadingSeconds(sample?.zh), [sample?.zh]);
  const [showPy, setShowPy] = useState(readSpeedPinyinPref);
  const [remainMs, setRemainMs] = useState(() => durationSec * 1000);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const firedRef = useRef(false);

  const audio = useCardAudio({
    word: revealed ? () => speak(word.hanzi, { wait: true }) : undefined,
    // Check-after only — never voice the sentence until feedback is visible.
    sentence: (revealed && sample?.zh) ? () => speakSentence(sample.zh, { wait: true }) : null,
    slow: (revealed && sample?.zh) ? () => speakSentence(sample.zh, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });

  // Countdown — pauses once revealed. Fires onReveal once when time hits 0.
  useEffect(() => {
    if (!sample?.zh || revealed) return undefined;
    firedRef.current = false;
    setRemainMs(durationSec * 1000);
    const started = performance.now();
    let raf = 0;
    const tick = (now) => {
      const left = Math.max(0, durationSec * 1000 - (now - started));
      setRemainMs(left);
      if (left <= 0) {
        if (!firedRef.current && !revealedRef.current) {
          firedRef.current = true;
          onReveal?.();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sample?.zh, durationSec, revealed, onReveal, word.id]);

  // After feedback is visible: play the sentence once so they can check their
  // reading. Grading is not locked to that playback — the runner ignores a
  // second tap on this card and stops the clip when the grade lands, so the
  // sentence doesn't leak onto the next card.
  const heardAfterReveal = useRef(false);
  useEffect(() => {
    if (!revealed || !sample?.zh) {
      heardAfterReveal.current = false;
      return undefined;
    }
    if (heardAfterReveal.current) return undefined;
    heardAfterReveal.current = true;
    const timer = setTimeout(() => {
      audio.ref.current.playSentence?.();
    }, SPEED_READING_FEEDBACK_AUDIO_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed, sample?.zh, word.id]);

  if (!sample) return <ReadingCard word={word} revealed={revealed} studiedIds={studiedIds} />;

  const pct = durationSec > 0 ? remainMs / (durationSec * 1000) : 0;
  const secsLeft = Math.ceil(remainMs / 1000);
  const togglePy = () => {
    setShowPy((v) => {
      const next = !v;
      try { localStorage.setItem(SPEED_PINYIN_KEY, next ? '1' : '0'); } catch { /* */ }
      return next;
    });
  };
  const finishEarly = () => {
    if (firedRef.current || revealed) return;
    firedRef.current = true;
    onReveal?.();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%' }}>
      <DrillHeading label={t('Speed reading')} color="var(--mn-skill-reading)"
        note="Read the sentence aloud before time runs out" />

      {/* Timer bar */}
      <div style={{ width: '100%', maxWidth: 360 }} aria-hidden={revealed}>
        <div style={{
          height: 6, borderRadius: 999, overflow: 'hidden',
          background: 'color-mix(in oklab, var(--mn-skill-reading) 14%, var(--mn-surface-2))',
          opacity: revealed ? 0.35 : 1,
        }}>
          <div style={{
            height: '100%', width: `${pct * 100}%`,
            background: remainMs < 1500 ? 'var(--mn-warn)' : 'var(--mn-skill-reading)',
            transition: 'background 200ms ease',
            borderRadius: 999,
          }} />
        </div>
        {!revealed && (
          <div className="mn-mono mn-caption" style={{
            marginTop: 6, textAlign: 'center', fontSize: 13,
            color: remainMs < 1500 ? 'var(--mn-warn)' : 'var(--mn-text-2)',
          }}>
            {secsLeft}s
          </div>
        )}
      </div>

      {/* Silent until check — then the hanzi itself replays the sentence. */}
      <div
        style={{
          display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 8,
          maxWidth: 480, padding: '8px 0',
        }}
      >
        {revealed ? (
          <button
            type="button"
            onClick={audio.playSentence}
            aria-label={t('Play sentence')}
            style={{
              display: 'inline-flex', alignItems: 'center',
              background: 'transparent', maxWidth: 480, padding: 0, cursor: 'pointer',
            }}
          >
            <span
              className={`mn-hanzi${audio.playing === 'sentence' ? ' mn-speaking' : ''}`}
              style={{
                fontSize: 36, lineHeight: 1.45, fontWeight: 400, textAlign: 'center',
                color: 'var(--mn-text)',
              }}
            >
              {sample.zh}
            </span>
          </button>
        ) : (
          <span
            className="mn-hanzi"
            style={{
              fontSize: 36, lineHeight: 1.45, fontWeight: 400, textAlign: 'center',
              color: 'var(--mn-text)',
            }}
          >
            {sample.zh}
          </span>
        )}
        {(showPy || revealed) && sample.py && (
          <span className="mn-mono" style={{ fontSize: 16, color: 'var(--mn-text-2)', textAlign: 'center' }}>
            {sample.py}
          </span>
        )}
      </div>

      {!revealed && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button
            type="button"
            className="mn-pill"
            onClick={togglePy}
            aria-pressed={showPy}
            style={showPy
              ? { background: 'color-mix(in oklab, var(--mn-skill-reading) 14%, transparent)', color: 'var(--mn-skill-reading)' }
              : { background: 'var(--mn-surface-2)' }}
          >
            {showPy ? 'Pinyin on' : 'Pinyin'}
          </button>
          <button
            type="button"
            className="mn-pill"
            onClick={finishEarly}
            style={{
              background: 'color-mix(in oklab, var(--mn-skill-reading) 14%, transparent)',
              color: 'var(--mn-skill-reading)',
            }}
          >
            {t('Done reading')}
          </button>
        </div>
      )}

      <RevealBlock show={revealed} style={{ width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 4 }}>
          <div className="mn-title-2" style={{ textAlign: 'center' }}>{sample.en}</div>
          <div className="mn-caption" style={{ textAlign: 'center' }}>
            Focus word · <span className="mn-hanzi" style={{ color: 'var(--mn-skill-reading)' }}>{word.hanzi}</span>
            {' · '}{word.english}
          </div>
        </div>
      </RevealBlock>
    </div>
  );
}


// Modes whose card self-grades via tap (multiple choice) — they own their own
// answer flow, so the runner shows no "Show answer"/rating footer and the
// keyboard reveal/rate keys are inert for them.
export const SELF_GRADED_MODES = new Set(['phonetics', 'tone-marks', 'antonym', 'synonym', 'measure-word', 'context', 'collocation', 'word-family', 'char-disc', 'char-pick', 'assemble-word', 'radical-spot', 'component-build', 'listen-choice', 'listening', 'dictation', 'number-time', 'sentence-builder', 'word-chain', 'register', 'lookalike-match', 'grammar-apply']);
// Tile-assembly drills: number keys place a tile, Backspace pops the last one
// (see useTileKeys). The rest of the self-grading drills are number-key MCs.
// tone-marks is the same shape with a fixed 4-tile rack (the four tones): 1–4
// assigns the next unanswered character, Backspace pops the last assignment.
const TILE_MODES = new Set(['component-build', 'assemble-word', 'dictation', 'sentence-builder', 'lookalike-match', 'tone-marks']);
// Top digit the hint bar advertises for a tile mode. Most tile drills have a
// word-dependent rack size, so they keep the generic 1…9; tone-marks always has
// exactly four tiles (the four tones), so promising 5–9 would be a dead key.
const TILE_KEY_MAX = { 'tone-marks': 4, 'lookalike-match': 4 };

// Audio-spoiler gate. On some cards the R (word) / E (example) / S (slow) audio
// would hand the learner the very answer they're meant to produce/recall — the
// spoken Chinese IS the hidden answer, or the example sentence contains it. On
// those, the audio keys AND their hint-bar chips must be suppressed until the
// answer is visible. Two shapes:
//   • reveal-gated — reveal+rate cards that hide the Chinese until `revealed`.
//     Pre-reveal the audio is a spoiler; post-reveal it's a legitimate replay
//     aid, so it comes back. (`production` shows only English; `recall-produce`
//     is "Say <English> in Chinese"; `cloze` blanks the target and E/S play the
//     sentence that contains it, R the isolated answer word.)
//   • always-gated — self-grading MC cards whose fallback audio (they register
//     none, so R/S fall back to speak(word.hanzi)) speaks the correct option and
//     which have NO post-reveal replay phase (they advance on tap). Gate the
//     whole card. (`collocation`: word.hanzi is the correct fill.)
// NOT gated: cards that already show the Chinese (antonym, in-context…) or where
// hearing IS the task (listening/phonetics/…) — audio voices what's on screen.
const AUDIO_REVEAL_GATED_MODES = new Set(['production', 'recall-produce', 'cloze', 'speed-reading', 'grammar']);
// register / collocation / lookalike-match: speaking the headword names the answer.
// char-pick / assemble-word: English-only prompt — audio would hand over the hanzi.
// tone-marks: the word's TONES are the answer, so hearing it at any point (auto-play
// included) solves the card. The card offers its own tap-to-hear once graded.
const AUDIO_ALWAYS_GATED_MODES = new Set(['collocation', 'register', 'lookalike-match', 'char-pick', 'assemble-word', 'tone-marks']);

// Single source of truth for BOTH the desktop key handler and the desktop hint
// bar, so the two can never drift: would firing R/E/S right now reveal the
// currently-hidden answer? Intro/teach cards show the full word, so audio is
// never a spoiler there.
export function audioRevealsAnswer(mode, revealed, isIntro) {
  if (isIntro) return false;
  if (AUDIO_ALWAYS_GATED_MODES.has(mode)) return true;
  if (AUDIO_REVEAL_GATED_MODES.has(mode)) return !revealed;
  return false;
}

// ── Hint-bar PRESENCE gates (companion to the audioRevealsAnswer SPOILER gate) ──
// The desktop shortcuts R (word), E (sentence) and S (slow) should only be
// advertised when the thing they act on is actually ON SCREEN right now. That's a
// different question from the spoiler gate above: a subject can be visible yet its
// audio still be a spoiler (cloze pre-reveal), and — the case these fix — a subject
// can be legitimately playable yet not yet drawn (a listening card hides its word
// until you reveal). A chip shows only when BOTH gates agree, and the desktop key
// handler consults the exact same helpers, so a hidden chip's key is always inert
// and the two can never drift (same contract as audioRevealsAnswer).
//
// These are derived purely from (mode, revealed, isIntro) on purpose: the on-screen
// truth must be read during render, and the alternative — reading the card's
// registered audio out of replayRef — is a ref that's still stale on the very render
// that flips `revealed`. Conservative by design: a mode we can't confidently place
// returns false (hide) rather than advertise a dead key. If a new drill genuinely
// shows its headword/sentence, add it to the right set below.

// Isolated headword hanzi visible right now.
//   • always shown  — the character/word is the standing prompt: recall,
//     char-meaning, reading (target highlighted in the stem), writing,
//     in-context, and the anchor-word MCs (opposites/synonym/measure-word,
//     word-family's anchor tile, char-disc's shown pinyin prompt).
//   • also always-on — audio-prompt drills (and some MCs) where the subject is
//     legitimately replayable THROUGHOUT and hearing it hands over nothing
//     hidden. ON_REVEAL would leave Q/W dead while the on-screen speaker + Slow
//     pill are still the main controls:
//       – phonetics    hearing IS the task; the card registers a bespoke replay
//                      so Q/W re-play the EXACT target voiced (maybe the tone-
//                      foil), never defaulting to the real word.
//       – listen-choice/dictation  the prompt word auto-plays on mount; Q is the
//                      standard "hear it again" (audio already heard → no new spoiler).
//       – listening (Word listening) same shell: big speaker + Slow on the
//                      front; text waits for reveal but Q/W act on registered audio.
//       – word-family  the anchor word.hanzi is one of the visible option tiles.
//       – char-disc    the pinyin prompt is shown as text (and already tap-to-play),
//                      so replaying its audio reveals nothing beyond the prompt.
//   • shown on reveal — the card withholds the word until the learner checks:
//     recall-produce (English prompt), listen-sentence (sentence is the prompt;
//     headword only appears in the reveal), production, cloze (blanked),
//     radical-quiz (radical prompt; word named in the reveal's "seen in …" line).
// tone-marks shows the headword as its standing prompt, so it belongs here — but
// its audio is ALWAYS gated (the tones are the answer), so the Q/W chips stay
// hidden regardless. Listed anyway so this set keeps meaning "is it on screen?".
const WORD_ALWAYS_MODES = new Set([
  'recall', 'char-meaning', 'reading', 'writing', 'context', 'antonym', 'synonym',
  'measure-word', 'word-family', 'char-disc', 'phonetics', 'tone-marks',
  'listen-choice', 'dictation', 'listening', 'meet-check',
]);
const WORD_ON_REVEAL_MODES = new Set([
  'recall-produce', 'listen-sentence', 'production', 'cloze', 'radical-quiz',
]);
// Word-always modes whose headword audio is MANUAL replay only (Q/W), never an
// auto-played prompt. word-family and char-disc show the word as an answer OPTION
// (the anchor tile / the correct look-alike), not a prompt to voice on mount:
// auto-speaking it would be unrequested audio AND a mild spoiler nudge (it points
// at a specific tile). They keep Q/W live but the generic mount auto-play skips
// them (see useAutoPlayCardAudio). Distinct from AUTO_SELF_VOICED_MODES, which
// skip auto-play because they voice their OWN bespoke prompt instead.
export const WORD_MANUAL_REPLAY_ONLY = new Set(['word-family', 'char-disc', 'recall']);
export function wordOnScreen(mode, revealed, isIntro, formShown = true) {
  if (isIntro) return !!revealed || !!formShown;
  if (WORD_ALWAYS_MODES.has(mode)) return true;
  if (WORD_ON_REVEAL_MODES.has(mode)) return !!revealed;
  return false; // conservative: audio-prompt / answer-is-the-word MCs show no headword
}

// Full example/context sentence visible right now. (The E chip AND-s this with
// `hasExample`, since a word may simply own no sentence.)
//   • always shown  — the sentence IS the stem OR the live audio prompt:
//     reading / cloze / in-context (text stem); number-time, listen-sentence,
//     sentence-shadow (on-screen speaker + Slow the whole card long — text
//     may wait for reveal, but E/R act on registered audio, not the text, so
//     they belong in ALWAYS; ON_REVEAL would leave replay/slow dead while the
//     learner is still shadowing or listening). See cardExampleSentence's
//     number-time marker.
//   • shown on reveal — the sentence only lands in the reveal block as an
//     example (not the card's live prompt): recall, recall-produce, listening
//     (word-prompt), grammar, speed-reading (silent front).
const SENTENCE_ALWAYS_MODES = new Set([
  'reading', 'cloze', 'context', 'number-time', 'listen-sentence', 'sentence-shadow', 'grammar-apply',
]);
const SENTENCE_ON_REVEAL_MODES = new Set([
  'recall', 'recall-produce', 'grammar', 'speed-reading',
]);
export function sentenceOnScreen(mode, revealed, isIntro) {
  if (isIntro) return !!revealed;                 // teach reveal carries the example
  if (SENTENCE_ALWAYS_MODES.has(mode)) return true;
  if (SENTENCE_ON_REVEAL_MODES.has(mode)) return !!revealed;
  return false;
}

// Which subject the card's own Slow (S) acts on — the mirror of each card's
// useCardAudio `slowTarget`, derived purely so the hint bar never has to read the
// (render-stale) replay ref. Sentence-subject drills slow the whole utterance;
// everything else (and any card that registers no audio, so S falls back to the
// headword at 0.6×) slows the word. When a card shows BOTH a word and a sentence
// and both are on screen, the runner splits Slow into two labelled keys: plain S
// slows this primary subject, ⇧S (Shift+S) slows the other one.
const SENTENCE_SLOW_MODES = new Set(['cloze', 'context', 'reading', 'listen-sentence', 'number-time', 'sentence-shadow', 'speed-reading', 'grammar']);
export function slowSubject(mode, isIntro) {
  if (isIntro) return 'word';
  return SENTENCE_SLOW_MODES.has(mode) ? 'sentence' : 'word';
}

// Drills whose CARD already auto-speaks its prompt on mount (their own playedRef:
// listening/dictation speak the word, sentence-listening/number-time/sentence-
// shadow speak the sentence, listen-choice speaks the word, phonetics plays its
// tone pair). The runner's generic auto-play (useAutoPlayCardAudio) skips these so
// nothing double-plays; each keeps owning its bespoke prompt.
const AUTO_SELF_VOICED_MODES = new Set(['listening', 'listen-sentence', 'listen-choice', 'phonetics', 'dictation', 'number-time', 'sentence-shadow']);
// Speed-reading is silent on the front and owns its post-reveal check audio so
// the feedback buttons can render before the native sentence plays.
export const AUTO_PLAY_OWNED_MODES = new Set([...AUTO_SELF_VOICED_MODES, 'speed-reading']);

// Single source of truth: which SRS skill track a card mode rates as PRIMARY.
// Used by both the click path (rate) and the desktop keyboard path so they can
// never diverge. Every live study drill's registry `skills[0]` MUST equal this
// (see drills.test.js). Extra skills[] entries are soft-credited via
// creditSecondarySkills (no daily-goal double-count). Export for audit tests.
export function modeToSkill(mode) {
  if (mode === 'bloom-taste') return 'production';
  if (mode === 'meet-check') return 'recall';
  if (mode === 'listening' || mode === 'listen-sentence' || mode === 'listen-choice' || mode === 'dictation' || mode === 'number-time') return 'listening';
  if (mode === 'reading' || mode === 'antonym' || mode === 'synonym' || mode === 'cloze' || mode === 'context' || mode === 'word-family' || mode === 'char-disc' || mode === 'lookalike-match' || mode === 'grammar' || mode === 'grammar-apply' || mode === 'sentence-builder' || mode === 'word-chain' || mode === 'speed-reading') return 'reading';
  if (mode === 'phonetics' || mode === 'tone-marks') return 'phonetics';
  if (mode === 'writing' || mode === 'radical-quiz' || mode === 'char-pick' || mode === 'radical-spot' || mode === 'component-build' || mode === 'char-discover') return 'writing';
  if (mode === 'production' || mode === 'collocation' || mode === 'sentence-shadow' || mode === 'register' || mode === 'assemble-word') return 'production';
  // char-meaning, recall-produce, measure-word, plain recall → recall.
  // Unknown modes default to recall (safest meaning-specific track).
  return 'recall';
}

// Admin-only audio-flagging control (owner account only). Lives in the study top
// bar as a small ⚑ button; opening it lists the current card's audios — the
// headword and, when present, the example sentence — each with a play button and
// a flag/unflag toggle. Flags persist to localStorage + the `audioFlags`
// Firestore collection so missing/wrong pronunciations can be re-recorded later.
// A footer shows the running total and copies the whole list as JSON.
function AdminAudioFlag({ user, word, sample }) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(false);
  const [, force] = useState(0);   // bump to re-read flag state after a toggle
  const [copied, setCopied] = useState(false);
  if (!isAudioAdmin(user)) return null;

  const rows = [
    { kind: 'word', text: word.hanzi, pinyin: word.pinyin, label: word.hanzi,
      play: () => speak(word.hanzi),
      entry: { kind: 'word', text: word.hanzi, pinyin: word.pinyin, wordId: word.id, hanzi: word.hanzi, english: word.english } },
    ...(sample?.zh ? [{ kind: 'sentence', text: sample.zh, pinyin: sample.py, label: sample.zh,
      play: () => speakSentence(sample.zh),
      entry: { kind: 'sentence', text: sample.zh, pinyin: sample.py, wordId: word.id, hanzi: word.hanzi, english: sample.en } }] : []),
  ];
  const total = flagList().length;

  const toggle = (row) => { toggleFlag(row.entry, user); force(n => n + 1); };
  const copyAll = () => {
    try {
      navigator.clipboard?.writeText(JSON.stringify(flagList(), null, 2));
      setCopied(true); setTimeout(() => setCopied(false), 1400);
    } catch { /* ignore */ }
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        aria-label={t('Flag audio for re-recording')}
        className="mn-pill"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5,
          color: total ? 'var(--mn-warn, #d08700)' : 'var(--mn-text-3)' }}
      >
        ⚑{total ? ` ${total}` : ''}
      </button>
      {open && (
        <div className="mn-card-lg" style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 50,
          width: 300, padding: 14, textAlign: 'left',
          boxShadow: '0 12px 40px rgba(0,0,0,0.28)',
        }}>
          <div className="mn-eyebrow" style={{ marginBottom: 10 }}>{t('Flag audio to re-record')}</div>
          {rows.map((row) => {
            const flagged = isFlagged(row.kind, row.text);
            return (
              <div key={row.kind} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <button onClick={row.play} aria-label={`Play ${row.kind}`} className="mn-pill"
                  style={{ flexShrink: 0, padding: '6px 8px', color: 'var(--mn-text-2)' }}>
                  <SpeakerGlyph size={14} />
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mn-hanzi" style={{ fontSize: 16, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.label}</div>
                  <div className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.kind} · {row.pinyin}</div>
                </div>
                <button onClick={() => toggle(row)} className="mn-pill"
                  style={{ flexShrink: 0, fontWeight: 600,
                    background: flagged ? 'color-mix(in oklab, var(--mn-warn, #d08700) 18%, transparent)' : undefined,
                    color: flagged ? 'var(--mn-warn, #d08700)' : 'var(--mn-text-2)' }}>
                  {flagged ? '⚑ Flagged' : 'Flag'}
                </button>
              </div>
            );
          })}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginTop: 6, paddingTop: 10, borderTop: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)' }}>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{total} flagged total</span>
            <button onClick={copyAll} className="mn-pill" style={{ color: 'var(--mn-text-2)' }}>
              {copied ? 'Copied ✓' : 'Copy JSON'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Study({ snapshot, onExit, onAgain = null, onSessionComplete = null, isDesktop, focusSkill, weakOnly = false, refreshOnly = false, wordId = null, wordHanzi = null, focusDrill = null, wordPractice = false, extraSmartMix = false, startEndless = false, postPathExtra = false, reviewLearning = false, ruleId: ruleIdProp = null, user = null, onRankClimb = null, sessionLabel = null, pathContinue = null, onContinuePath = null, onOpenFeedback = null }) {
  const { t } = useUiLanguage();
  // Knowledge → Grammar "Practise this pattern": the rule id comes as a prop or
  // through the one-shot handoff (grammarRuleHandoff.js). Frozen at mount.
  const [ruleId] = useState(() => (focusDrill === 'grammar' ? (ruleIdProp || peekGrammarRule() || null) : null));
  useEffect(() => { clearGrammarRule(); }, []);
  // Ensure HSK 2/3 entries are merged before building the pool (boot only has HSK ≤1).
  // A Characters / Library tap may name an HSK 2/3 id while the learner's focus
  // is still HSK 1 — load the full bank so that sitting is never empty.
  const vocabLevels = wordId ? [1, 2, 3] : (snapshot?.hsk || [1, 2, 3]);
  // Packs already on the page (boot loads HSK 1–3) skip the hold entirely.
  const [vocabReady, setVocabReady] = useState(() => vocabLevels.every((level) => isHskLevelLoaded(level)));
  useEffect(() => {
    const levels = wordId ? [1, 2, 3] : (snapshot?.hsk || [1, 2, 3]);
    if (levels.every((level) => isHskLevelLoaded(level))) {
      setVocabReady(true);
      return undefined;
    }
    let cancelled = false;
    ensureHskLevels(levels).then(() => {
      if (!cancelled) setVocabReady(true);
    }).catch(() => { if (!cancelled) setVocabReady(true); });
    return () => { cancelled = true; };
  }, [snapshot?.hsk, wordId]);

  // Freeze the session's inputs at mount. The parent re-pushes `snapshot` (a new
  // object with a fresh srsMap reference) whenever the save changes — and that
  // happens DURING a session: markSeen/rateWord auto-sync to the cloud, the
  // entitlement Firestore listener calls refresh(), and a second tab fires a
  // `storage` event. If the pool reacted to those, pickPool would re-run with
  // fresh Math.random() and the word at the current index would silently change
  // — the card appearing to advance with no input (the "moves to next on its
  // own" bug). The pool, like introducedAtStart, must be derived ONCE from the
  // session-start snapshot and stay fixed for the whole session.
  const sessionSnapshot = useRef(snapshot);
  const startSnapshot = sessionSnapshot.current;
  // Studied-word set frozen from the session snapshot — drives the reading /
  // listen-sentence comprehensible-input preference. Stable for the session, so
  // a card's sentence choice can't shift under the learner mid-session.
  const studiedIds = useMemo(
    () => buildStudiedIdSet(startSnapshot.srsMap || {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  // Re-render once the sentence index arrives so cards re-pick examples.
  const [, setSentenceIndexReady] = useState(isSentenceVocabLoaded());
  useEffect(() => {
    let cancelled = false;
    if (isSentenceVocabLoaded()) {
      setSentenceIndexReady(true);
    } else {
      preloadSentenceVocab().then(() => {
        if (!cancelled) setSentenceIndexReady(true);
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, []);
  // Rebuild base pool once HSK 2/3 entries have merged (boot only has HSK ≤1).
  // Before vocabReady, pickPool still works on HSK1; after ready we re-freeze
  // once so Pro sessions include higher levels without mid-session reshuffles.
  // Live `pool` is state so Endless Mode can append more cards mid-round.
  const basePool = useMemo(
    () => {
      if (!vocabReady) return [];
      // Path-complete extra sitting is leftover time (Settings length + endless),
      // not an 80-card quota. Legacy extraSmartMix still builds a long round.
      const baseLen = getSessionLength();
      const longLegacy = extraSmartMix && !startEndless && !postPathExtra;
      const sessionLen = longLegacy
        ? Math.min(
          EXTRA_SMART_MIX_MAX,
          Math.max(EXTRA_SMART_MIX_MIN, EXTRA_SMART_MIX_LENGTH, baseLen),
        )
        : baseLen;
      const cards = pickPool(startSnapshot.hsk, startSnapshot.srsMap, sessionLen, focusSkill, weakOnly, wordId, focusDrill, refreshOnly, {
        fillNewcomerSession: longLegacy,
        postPathExtra,
        reviewLearning,
        wordHanzi,
        ruleId,
      });
      // Retrieval after teaching: a quick meaning check after every 2–3 new words.
      return withMeetChecks(cards, startSnapshot.srsMap);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabReady]
  );
  const [pool, setPool] = useState([]);
  useEffect(() => {
    if (vocabReady) setPool(basePool);
  }, [vocabReady, basePool]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  // Writing on a touch device: the hanzi-writer quiz is the prompt and the card
  // grades itself (WritingCard). Desktop/mouse keeps reveal-then-rate. If the
  // stroke data fails to load, the card reports it and THAT card falls back to
  // self-grading (index held here so the next writing card tries the quiz again).
  const [touchWriting] = useState(() => prefersTouchQuiz());
  const [writingQuizDownAt, setWritingQuizDownAt] = useState(-1);
  // Per-card MC result (index → correct) for the "comes back in N days" line.
  const [comebackResults] = useState(() => new Map());
  // Index of a card answered by typed pinyin (Say X in Chinese / Say it fallback):
  // that card grades itself, so the footer and 1-4 keys step aside.
  const [typedAt, setTypedAt] = useState(-1);
  // Meet-card beat 2: character is on screen. Beat 1 is sound-only (except
  // char-discover, which starts on form). Reset every card.
  const [teachForm, setTeachForm] = useState(false);
  const meetCeremony = getItemsStudied(startSnapshot.srsMap) < NEWCOMER_ITEMS_STUDIED_MAX;
  useEffect(() => {
    const card = pool[idx];
    setTeachForm(card?.mode === 'char-discover' || !meetCeremony);
  }, [idx, pool, meetCeremony]);
  const [wantsDrillIntro] = useState(() => sessionWantsDrillIntro({
    focusDrill, focusSkill, weakOnly, refreshOnly, wordId, reviewLearning,
  }));
  // A one-rule grammar sitting is a closed set, like single-word focus.
  const ruleSession = focusDrill === 'grammar' && !!ruleId && !!findGrammarIndexEntry(ruleId);
  const ruleLabel = ruleSession ? grammarRuleSessionLabel(ruleId) : null;
  const allowEndless = !ruleSession && sessionAllowsEndlessMode({ focusDrill, wordId });
  // Per-round only — set on the flash curtain, never persisted.
  const [endlessMode, setEndlessMode] = useState(!!startEndless);
  const [drillIntroDone, setDrillIntroDone] = useState(!wantsDrillIntro);
  // When unique cards run dry, stop re-calling pickPool every render tick.
  const endlessStallRef = useRef(false);
  const endlessSessionStartRef = useRef(Date.now());
  // Live Endless for every sitting except single-word (wordId). Aimed drills,
  // Weak words, Refresh, and Review Learning now use the same live schedule so
  // top-ups are not the same frozen top-N every time.
  // Grammar / word-chain / char-discover build their own fixed card sets before
  // the word picker runs, so they keep the legacy re-sample path too.
  const liveEndless = !wordId && !LEGACY_ENDLESS_DRILLS.has(focusDrill);

  // Endless Mode: top up the pool before the learner runs out of cards.
  // Live sittings re-read progress (loadGame) and ask selectEndlessWords, via
  // pickPool's options.endless, for a small chunk. History is this pool, oldest
  // first — queued and already shown — so cooldown and the new/review ratio see
  // the whole sitting. Appended cards carry endlessNew from the live map.
  // focusDrill / refreshOnly / reviewLearning are forwarded so aimed / Weak /
  // Refresh / Review Learning stay in-bank. Single-word sittings keep the
  // legacy path: prefer cards not already in this sitting, and if the bank is
  // exhausted re-sample (skipping only the immediate last card).
  const growEndlessPool = useCallback(() => {
    if (!endlessMode || endlessStallRef.current) return;
    setPool((prev) => {
      if (!prev.length) return prev;
      if (liveEndless) {
        const liveSrs = loadGame()?.srsMap || startSnapshot.srsMap || {};
        const startSrs = startSnapshot.srsMap || {};
        const seenIds = new Set();
        const history = [];
        for (const c of prev) {
          const id = c.word?.id;
          if (!id) continue;
          const first = !seenIds.has(id);
          seenIds.add(id);
          const isNew = c.endlessNew ?? (first && !startSrs[id]);
          history.push({ id, isNew });
        }
        const batch = pickPool(
          startSnapshot.hsk,
          liveSrs,
          ENDLESS_CHUNK,
          focusSkill,
          weakOnly,
          null,
          focusDrill,
          refreshOnly,
          {
            endless: {
              history,
              sessionStartMs: endlessSessionStartRef.current,
              count: ENDLESS_CHUNK,
            },
            postPathExtra,
            wordHanzi,
            reviewLearning,
          },
        ).map((c) => ({ ...c, endlessNew: !liveSrs[c.word.id] }));
        if (!batch.length) {
          endlessStallRef.current = true;
          return prev;
        }
        return [...prev, ...batch];
      }
      const cardKey = (c) => `${c.mode}:${c.word?.id}`;
      const used = new Set(prev.map(cardKey));
      const chunk = Math.max(8, getSessionLength() || 12);
      const startSrs = startSnapshot.srsMap || {};
      const sessionNewCount = postPathExtra
        ? new Set(
          prev
            .map((c) => c?.word?.id)
            .filter((id) => id && !startSrs[id]),
        ).size
        : 0;
      const draw = () => pickPool(
        startSnapshot.hsk,
        startSnapshot.srsMap,
        chunk,
        focusSkill,
        weakOnly,
        wordId,
        focusDrill,
        refreshOnly,
        {
          fillNewcomerSession: extraSmartMix && !postPathExtra,
          postPathExtra,
          sessionNewCount,
          reviewLearning,
          wordHanzi,
        },
      );
      let batch = draw().filter((c) => c?.word?.id && !used.has(cardKey(c)));
      if (!batch.length) {
        const lastKey = prev.length ? cardKey(prev[prev.length - 1]) : null;
        batch = draw().filter((c) => c?.word?.id && cardKey(c) !== lastKey);
      }
      if (!batch.length) {
        endlessStallRef.current = true;
        return prev;
      }
      return [...prev, ...batch];
    });
  }, [endlessMode, focusSkill, weakOnly, wordId, focusDrill, refreshOnly, extraSmartMix, postPathExtra, reviewLearning, startSnapshot.hsk, startSnapshot.srsMap, liveEndless]);

  useEffect(() => {
    if (!endlessMode || !pool.length) return;
    // Keep ~2 cards of headroom so advance never lands on an empty index.
    if (pool.length - idx > 2) return;
    growEndlessPool();
  }, [idx, endlessMode, pool.length, growEndlessPool]);
  // Highest daily-rank index already celebrated this session — so mid-session
  // rank-ups fire once per climb, and the end-of-session overlay can skip them.
  const celebratedRankRef = useRef(
    getDailyTier(getDailyWordProgress().count || 0, getDailyGoal()).index,
  );
  const goalTierIndex = useMemo(
    () => Math.max(0, DAILY_TIERS.findIndex(t => t.id === GOAL_TIER?.id)),
    [],
  );
  // After a successful grade, if the day's form climbed, tell the parent once.
  const maybeCelebrateRank = useCallback(() => {
    if (!onRankClimb) return;
    const tierInfo = getDailyTier(getDailyWordProgress().count || 0, getDailyGoal());
    if (!tierInfo.current || tierInfo.index <= celebratedRankRef.current) return;
    const before = celebratedRankRef.current;
    celebratedRankRef.current = tierInfo.index;
    onRankClimb({
      tier: tierInfo.current,
      crossedGoal: before < goalTierIndex && tierInfo.index >= goalTierIndex,
      index: tierInfo.index,
    });
  }, [onRankClimb, goalTierIndex]);
  const charDiscoverDailyCounted = useRef(new Set());
  const countCharDiscoverDailyCard = useCallback((w) => {
    const id = w?.id;
    if (!id || charDiscoverDailyCounted.current.has(id)) return;
    charDiscoverDailyCounted.current.add(id);
    incrementDailyWordCount(1);
    maybeCelebrateRank();
  }, [maybeCelebrateRank]);
  // Index CardSwap is actually painting. Lags `idx` for the leave beat so the
  // body stays on the OUTGOING card until leave+hold finish.
  const [displayIdx, setDisplayIdx] = useState(0);
  const [drillHead, setDrillHead] = useState(null);
  // CardSwap phase — gate input during leave/hold (footer fades inside the unit).
  const [cardPhase, setCardPhase] = useState('idle');
  // Snapshot of the outgoing card at advance — while displayIdx lags we keep
  // painting that back (revealed + intro teach shell). Without freezing intro,
  // advanceIntro's locallyTaught flip would swap IntroCard → RecallCard mid-leave.
  const leaveSnapRef = useRef({ revealed: false, isIntro: false });
  // Words TAUGHT during this session (their teach card already shown + advanced).
  // introducedAtStart is frozen at mount, so a word that's "seen" via tale reading
  // (lastSeen>0) but never taught (introduced!==true) stays outside it for the
  // whole session. Without this set, EVERY card for such a word would render as an
  // ungraded teach card — all 3-4 modes of a single-word "Study this word" session,
  // or a word that appears more than once in a multi-word session. Recording the id
  // the moment its teach card advances makes only the FIRST encounter a teach card;
  // subsequent cards for the same word grade normally. A ref suffices: every advance
  // also calls setIdx, which re-renders and re-reads this for the next card.
  const locallyTaught = useRef(new Set());
  // The drill the current card belongs to, when it's freshly unlocked and not
  // yet practised — drives a one-time celebratory "New" banner. Captured per
  // card so it persists across reveals; practising it spends the novelty.
  const [newDrill, setNewDrill] = useState(null);
  const statsRef = useRef({
    recall: 0, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0,
    correct: 0, introduced: 0, newLearning: 0, newLearned: 0,
    // Words this sitting actually touched, first time only. Introduced entries
    // sort ahead on the results screen.
    met: [],
    // Snapshot at session start for SessionResults digestion nudge.
    learningStockLevel: learningStockStats(startSnapshot.srsMap || {}).level,
  });
  // Per-session "already counted" guards so multi-skill grades don't double-tally
  // the same meaning into newLearning / newLearned.
  const sessionKnowledgeRef = useRef({ learning: new Set(), learned: new Set() });
  // Current card's registered audio for the Q (word) / W (slow word) / E
  // (sentence) / R (slow sentence) keys; a card sets { word, sentence, slow,
  // slowTarget } via CardReplayContext (through useCardAudio), else Q/W fall back
  // to the headword and E/R no-op when there's no example.
  const replayRef = useRef(null);
  // One grade per card index. A second tap (or 1–4 key) on the same card is
  // ignored so a double-click can't write the SRS row twice. Replaces the old
  // speed-reading lock that disabled the buttons until sentence audio ended.
  const gradedIdxRef = useRef(-1);

  // Hint-bar press flash — shared with Sentence Discovery / any standalone drill.
  const { pressedKey, flashKey } = usePressedKeyFlash();

  useEffect(() => { setRevealed(false); }, [idx]);

  // CardSwap commits the on-screen index only after leave+hold — never mid-fade.
  const commitDisplayIdx = useCallback((key) => {
    setDisplayIdx(key);
  }, []);
  const handleCardPhase = useCallback((p) => {
    setCardPhase(p);
  }, []);

  // Clean answers in a row. A miss clears it. Teach cards never touch it —
  // meeting a word isn't a grade. The crest shows the line only at milestones.
  const [runNote, setRunNote] = useState('');
  const runRef = useRef(0);
  const runTimerRef = useRef(null);
  const rememberMet = useCallback((word, introduced) => {
    const hanzi = word?.hanzi;
    if (!hanzi) return;
    const list = statsRef.current.met;
    const prior = list.find((m) => m.hanzi === hanzi);
    if (prior) {
      if (introduced) prior.introduced = true;
      return;
    }
    list.push({ hanzi, introduced: !!introduced });
  }, []);

  const noteGradeRun = useCallback((clean) => {
    if (!clean) {
      runRef.current = 0;
      return;
    }
    const n = runRef.current + 1;
    runRef.current = n;
    if (!runMilestone(n)) return;
    setRunNote(t('{n} in a row', { n }));
    clearTimeout(runTimerRef.current);
    runTimerRef.current = setTimeout(() => setRunNote(''), 1600);
  }, [t]);
  useEffect(() => () => clearTimeout(runTimerRef.current), []);

  // Next characters has no Again/Hard/Good/Easy. Finishing the card is the
  // success, so it still counts on the results ring and the drill level.
  const creditDiscoverCard = useCallback((cardMode) => {
    if (cardMode !== 'char-discover') return;
    const skill = modeToSkill(cardMode);
    statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
    statsRef.current.correct += 1;
    noteGradeRun(true);
    try { recordBeltWin(cardMode); } catch { /* storage unavailable */ }
  }, [noteGradeRun]);

  // Session-crest micro feedback when the counter advances.
  const [crestPulse, setCrestPulse] = useState(false);
  useEffect(() => {
    if (idx <= 0) return undefined;
    setCrestPulse(true);
    const t = setTimeout(() => setCrestPulse(false), 480);
    return () => clearTimeout(t);
  }, [idx]);

  const doReveal = useCallback(() => {
    playUiSfx('reveal');
    setRevealed(true);
  }, []);

  // Words already known before this session began. Keyed on `introduced` OR any
  // successful skill rep (`isStudied`) — NOT bare lastSeen. A word can be "seen"
  // via tale reading (lastSeen>0) yet never taught, and such a word must still get
  // its first-encounter teach card on its first drill. Graded words without the
  // introduced flag (legacy / restore) skip the teach card. The flag is set by the
  // study teach-card path (markSeen / advanceIntro); existing users are backfilled
  // at load (saveLoad v10). Captured from the session-start snapshot so a word's
  // "first encounter" status stays fixed for the whole session even as markSeen()
  // writes it through.
  const introducedAtStart = useMemo(() => {
    const set = new Set();
    for (const [id, e] of Object.entries(startSnapshot.srsMap || {})) {
      if (e && (e.introduced === true || isStudied(e))) set.add(id);
    }
    return set;
    // Frozen at mount (startSnapshot), so a word's first-encounter status can't
    // flip mid-session when the parent re-pushes the snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mark a word taught the instant its teach card is shown — seen + introduced, not
  // graded. Fires for any word not yet introduced in study (including tale-seen
  // words getting their first drill). markSeen stamps `introduced` and is idempotent,
  // and isIntro is fixed from session start, so this never churns the schedule or the
  // daily counters.
  useEffect(() => {
    const c = pool[idx];
    if (c && !isGrammarRuleWord(c.word) && !introducedAtStart.has(c.word.id)) seedTeachSkills(c.word);
  }, [idx, pool, introducedAtStart]);

  // Detect when the card on screen is a newly-unlocked drill the learner
  // earned. Keyed on displayIdx (not idx) so the banner doesn't fire for the
  // INCOMING card while the outgoing one is still fading out.
  useEffect(() => {
    const m = pool[displayIdx]?.mode;
    const d = m ? getDrillByMode(m) : null;
    if (d && isDrillNew(d.id)) {
      setNewDrill(d);
      markDrillPractised(d.id);
    } else {
      setNewDrill(null);
    }
  }, [displayIdx, pool]);

  // Auto-play the relevant audio for the COMMITTED card — once on the front
  // (mount) and again when the answer is revealed — driven by the SAME per-mode
  // gates as the Q/E keys so the two can never disagree:
  //   • never when the audio would hand over a hidden answer (audioRevealsAnswer),
  //   • never for a subject that isn't on screen right now (word/sentenceOnScreen),
  //   • never a second time on reveal for a subject already voiced on the front.
  // The primary subject is slowSubject() (word for recall/recognition, sentence
  // for reading/cloze/context…). Bespoke audio-prompt drills (listening family,
  // phonetics, dictation, sentence-shadow) speak their own prompt, and
  // speed-reading waits for its feedback phase; excluded here to avoid double-play.
  // Plays through the card's registered audio
  // (replayRef, fresh by the time the timer fires) with a speak()/speakSentence()
  // fallback — identical to the keyboard path.
  // Timing: wait until CardSwap has committed this card on screen (displayIdx),
  // then CARD_AUTOPLAY_MS so the enter fade finishes + a short breath before
  // the recording speaks. Fast advance cancels the pending play (only the card
  // you land on speaks). No global mute setting exists to gate on yet.
  useEffect(() => {
    if (idx >= pool.length) return undefined;
    // Not the on-screen card yet (still leaving / holding the previous one).
    if (displayIdx !== idx) return undefined;
    const card = pool[idx];
    const mode = card?.mode;
    const w = card?.word;
    if (!w || AUTO_PLAY_OWNED_MODES.has(mode)) return undefined;
    const isIntroCard = mode === 'char-discover'
      || (!isGrammarRuleWord(w) && !introducedAtStart.has(w.id) && !locallyTaught.current.has(w.id));
    // Manual-replay-only word drills (word-family, char-disc) keep Q/W live but
    // must NOT auto-voice their headword on mount — it's an answer option, not a
    // prompt. Their first-encounter card is a teach card (IntroCard), which SHOULD
    // still voice the new word, so exempt intro cards from this skip.
    if (!isIntroCard && WORD_MANUAL_REPLAY_ONLY.has(mode)) return undefined;
    if (audioRevealsAnswer(mode, revealed, isIntroCard)) return undefined;

    const subject = slowSubject(mode, isIntroCard); // 'word' | 'sentence' — the card's primary subject
    const sample = cardExampleSentence(w, mode, isIntroCard, studiedIds);
    const onNow = subject === 'sentence'
      ? (sentenceOnScreen(mode, revealed, isIntroCard) && !!sample?.zh)
      : wordOnScreen(mode, revealed, isIntroCard);
    if (!onNow) return undefined;
    if (revealed) {
      // Was this subject already visible (and thus voiced) on the front? If so,
      // don't replay it on reveal — only newly-revealed audio (the answer word in
      // recall-produce/production, the filled sentence in cloze) plays on the back.
      const wasVoicedOnFront = !audioRevealsAnswer(mode, false, isIntroCard) && (subject === 'sentence'
        ? (sentenceOnScreen(mode, false, isIntroCard) && !!sample?.zh)
        : wordOnScreen(mode, false, isIntroCard));
      if (wasVoicedOnFront) return undefined;
    }

    // Reveal-within-card: short settle. New card on screen: full enter fade + breath.
    const delay = revealed ? CARD_REVEAL_AUTOPLAY_MS : CARD_AUTOPLAY_MS;
    let cancelIdle = null;
    const t = setTimeout(() => {
      // Next-card autoplay waits out a sentence still playing; a tap still interrupts.
      cancelIdle = whenSentenceIdle(() => {
        const audio = replayRef.current;
        if (subject === 'sentence') {
          if (audio?.sentence) audio.sentence();
          else if (sample?.zh) speakSentence(sample.zh, { wait: true });
        } else if (audio?.word) audio.word();
        else speak(w.hanzi, { wait: true });
      });
    }, delay);
    return () => { clearTimeout(t); cancelIdle?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, revealed, displayIdx]);

  // Next card only. Pool starts empty and the sentence index loads async, so
  // those two flips (not pool identity) retrigger a single prefetch. Session
  // end cancels whatever is still in flight.
  useEffect(() => {
    if (!pool.length) return undefined;
    if (idx >= pool.length) {
      cancelSentencePrefetch();
      return undefined;
    }
    const next = pool[idx + 1];
    const nw = next?.word;
    if (nw) {
      const nextIntro = next.mode === 'char-discover'
        || (!isGrammarRuleWord(nw) && !introducedAtStart.has(nw.id) && !locallyTaught.current.has(nw.id));
      const s = cardExampleSentence(nw, next.mode, nextIntro, studiedIds);
      if (s?.zh) prefetchSentence(s.zh);
    }
    return undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, pool.length, isSentenceVocabLoaded()]);

  useEffect(() => () => cancelSentencePrefetch(), []);

  // Desktop keyboard shortcuts. Space → reveal; 1-4 → rate; R → word, E →
  // example sentence, S → slow (⇧S → the other subject on a both-subjects card);
  // Esc → exit.
  useEffect(() => {
    if (!isDesktop || !drillIntroDone) return;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      // Never hijack browser/OS chords (Cmd/Ctrl+R reload, etc.) — the audio
      // keys are bare letters only. Shift is allowed: it's the ⇧S slow chord.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Brief press feedback on the matching hint chip — cosmetic, so it runs for
      // every branch (intro / self-graded / tile / standard) before any action.
      // A key with no visible chip sets an id no <Kbd active> listens for, so
      // nothing animates; the action logic below is the real visibility gate.
      const fk = e.key;
      if (fk === 'Escape') flashKey('esc');
      else if (fk === ' ') flashKey('space');
      else if (fk === 'Enter') flashKey('enter');
      else if (fk === 'Backspace') flashKey('backspace');
      else if (/^[1-9]$/.test(fk)) flashKey(fk);
      else if (fk === 'q' || fk === 'Q') flashKey('q');
      else if (fk === 'w' || fk === 'W') flashKey('w');
      else if (fk === 'e' || fk === 'E') flashKey('e');
      else if (fk === 'r' || fk === 'R') flashKey('r');
      if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
      if (idx >= pool.length) return;
      // Ignore gameplay keys while the card is leaving/holding, or while the
      // on-screen body still lags the logical index.
      if (displayIdx !== idx || cardPhase === 'leave' || cardPhase === 'hold') return;
      const card = pool[idx];
      const mode = card?.mode;
      const audio = replayRef.current;
      // Same teach-flow test the reveal/continue path uses below — a teach /
      // next-character card shows the full word, so audio is never a spoiler.
      const isIntroCard = mode === 'char-discover'
        || (!isGrammarRuleWord(card.word) && !introducedAtStart.has(card.word.id) && !locallyTaught.current.has(card.word.id));
      // Four deconflated audio keys, one per action: Q plays the WORD, W slows
      // the word, E plays the card's EXAMPLE sentence, R slows the sentence. Each
      // fires ONLY when its subject is both un-spoiled (audioRevealsAnswer) AND on
      // screen (wordOnScreen / sentenceOnScreen) — the exact gates the hint-bar
      // chips use, so a hidden chip's key is always inert and the two can't drift.
      // Cards register audio via useCardAudio; the runner falls back to the
      // headword / the on-screen sentence when a subject isn't registered, and
      // synthesises the slow variant (0.6×) when the card's Slow covers the other
      // subject.
      if (!audioRevealsAnswer(mode, revealed, isIntroCard)) {
        const wordShown = wordOnScreen(mode, revealed, isIntroCard);
        const sentShown = sentenceOnScreen(mode, revealed, isIntroCard);
        const primary = slowSubject(mode, isIntroCard); // 'word' | 'sentence' — subject the card's registered Slow covers
        const sample = cardExampleSentence(card.word, mode, isIntroCard, studiedIds);
        const slowWord = () => {
          if (audio?.slow && primary === 'word') audio.slow();
          else speak(card.word.hanzi, { rate: SLOW_RATE, wait: true });
        };
        const slowSentence = () => {
          if (audio?.slow && primary === 'sentence') audio.slow();
          else if (sample?.zh) speakSentence(sample.zh, { rate: SLOW_RATE, wait: true });
        };
        const k = e.key.toLowerCase();
        if (k === 'q' && wordShown) {
          e.preventDefault();
          if (audio?.word) audio.word();
          else speak(card.word.hanzi, { wait: true });
          return;
        }
        if (k === 'w' && wordShown) { e.preventDefault(); slowWord(); return; }
        if (k === 'e' && sentShown && sample) {
          e.preventDefault();
          if (audio?.sentence) audio.sentence();
          else if (sample.zh) speakSentence(sample.zh, { wait: true });
          return;
        }
        if (k === 'r' && sentShown && sample) { e.preventDefault(); slowSentence(); return; }
      }
      // Teach card (first encounter) OR Next-characters discover: Space reveals,
      // then Space/Enter continues. No 1-4 rating — meet the form, don't grade it.
      // Combined gate: a word taught earlier THIS session (locallyTaught) is no
      // longer an intro even though introducedAtStart is frozen — so its later
      // cards grade like any other (fixes multi-teach-card for tale-seen words).
      // char-discover always stays on this path (frontier meet, not a quiz).
      const teachKeys = mode === 'char-discover'
        || (!isGrammarRuleWord(card.word) && !introducedAtStart.has(card.word.id) && !locallyTaught.current.has(card.word.id));
      if (teachKeys) {
        if (!revealed && e.key === ' ') {
          e.preventDefault();
          if (mode !== 'char-discover' && !teachForm) {
            playUiSfx('reveal');
            setTeachForm(true);
            return;
          }
          doReveal();
          return;
        }
        if (revealed && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          // Persist the new word now, not just on mount — quitting mid-round
          // must not lose it. markSeen is idempotent so a double-call is safe.
          seedTeachSkills(card.word);
          if (mode === 'char-discover' && card.word.hanzi && [...card.word.hanzi].length === 1) {
            try { creditCharsFromGrade(card.word.hanzi, 3, { skill: 'writing', mode: 'char-discover' }); } catch { /* */ }
            countCharDiscoverDailyCard(card.word);
          }
          // Remember it's now taught so its remaining cards this session grade.
          locallyTaught.current.add(card.word.id);
          creditDiscoverCard(mode);
          statsRef.current.introduced = (statsRef.current.introduced || 0) + 1;
          rememberMet(card.word, true);
          // Snapshot outgoing shell, then advance. CardSwap owns the visual lag.
          leaveSnapRef.current = { revealed: true, isIntro: true };
          setRevealed(false);
          setIdx(i => i + 1);
        }
        return;
      }
      // Phonetics & antonym cards self-grade via tap — no reveal/rate keys
      if (SELF_GRADED_MODES.has(mode) || mode === MEET_CHECK_MODE) return;
      // Touch writing quiz grades itself (Enter → Continue lives in the card).
      if (mode === 'writing' && touchWriting && writingQuizDownAt !== idx) return;
      if (typedAt === idx) return;
      if (e.key === ' ') {
        if (!revealed) { e.preventDefault(); doReveal(); }
        return;
      }
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const key = RATINGS[parseInt(e.key, 10) - 1]?.key;
        if (key) {
          if (gradedIdxRef.current === idx) return;
          gradedIdxRef.current = idx;
          if (pool[idx]?.mode === 'speed-reading') {
            try { stopSpeaking(); } catch { /* clip already finished */ }
          }
          const skill = modeToSkill(mode);
          if (mode === 'grammar') {
            try {
              rateGrammarEvidence(card.word, key, { countDailyCard: isGrammarRuleWord(card.word) });
            } catch { /* non-fatal: keep advancing */ }
          }
          if (!isGrammarRuleWord(card.word)) {
            let wasLearning = false;
            let wasLearned = false;
            try {
              const prior = loadGame()?.srsMap?.[card.word.id];
              wasLearning = everStudied(prior);
              wasLearned = isWordLearned(prior);
            } catch { /* */ }
            try { rateWord(card.word.id, skill, key, { mode }); } catch { /* non-fatal: keep advancing */ }
            try {
              const next = loadGame()?.srsMap?.[card.word.id];
              const sk = sessionKnowledgeRef.current;
              if (!wasLearning && everStudied(next) && !sk.learning.has(card.word.id)) {
                sk.learning.add(card.word.id);
                statsRef.current.newLearning = (statsRef.current.newLearning || 0) + 1;
              }
              if (!wasLearned && isWordLearned(next) && !sk.learned.has(card.word.id)) {
                sk.learned.add(card.word.id);
                statsRef.current.newLearned = (statsRef.current.newLearned || 0) + 1;
              }
            } catch { /* */ }
          }
          playGradeSfx(key === 'good' || key === 'easy');
          rememberMet(card.word, false);
          maybeCelebrateRank();
          statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
          const cleanKey = key === 'good' || key === 'easy';
          noteGradeRun(cleanKey);
          if (cleanKey) {
            statsRef.current.correct += 1;
            try { recordBeltWin(mode); } catch { /* storage unavailable */ }
          }
          leaveSnapRef.current = { revealed: true, isIntro: false };
          setRevealed(false);
          setIdx(i => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, drillIntroDone, idx, displayIdx, cardPhase, revealed, pool, onExit, introducedAtStart, flashKey, maybeCelebrateRank, doReveal, teachForm, noteGradeRun, rememberMet, creditDiscoverCard, touchWriting, writingQuizDownAt, typedAt]);

  if (!vocabReady) return null;

  // Onboard curtain before the first card — blocks audio + keys until dismissed.
  if (wantsDrillIntro && !drillIntroDone) {
    const drill = focusDrill ? getDrill(focusDrill) : null;
    const skill = focusSkill ? SKILLS.find((s) => s.key === focusSkill) : null;
    let title = wordPractice
      ? t('Word practice')
      : extraSmartMix ? t('Long Smart Mix') : t('Smart Mix');
    let sub = wordPractice
      ? t('Another round of meanings — new and review')
      : startEndless
        ? t('Go as long as you like — leave when you’re done')
        : extraSmartMix
          ? t('A longer blend of meanings, listening, reading, and recall')
          : t('Meet new meanings and catch the ones slipping away');
    let tag = t('Session');
    let glyph = wordPractice ? '词' : '学';
    let tint = wordPractice ? 'var(--mn-skill-recall)' : 'var(--mn-tint)';
    let floatGlyphs = wordPractice ? [] : ['意', '听', '读', '写'];
    if (drill && ruleLabel) {
      title = ruleLabel;
      sub = t('Practise this one pattern: the rule, then use it');
      tag = t('Grammar');
      glyph = drill.glyph || '练';
      tint = drillSkillColor(drill);
      floatGlyphs = [];
    } else if (drill) {
      title = t(drill.label);
      sub = t(drill.blurb);
      tag = t('Drill');
      glyph = drill.glyph || '练';
      tint = drillSkillColor(drill);
      floatGlyphs = [];
    } else if (refreshOnly) {
      title = t('To refresh');
      sub = t('Bring slipped meanings back into the light');
      tag = t('Session');
      glyph = '复';
      tint = 'var(--mn-warn)';
      floatGlyphs = [];
    } else if (weakOnly) {
      title = t('Weak words');
      sub = t('Train the skills that need care');
      tag = t('Session');
      glyph = '炼';
      tint = 'var(--mn-skill-recall)';
      floatGlyphs = [];
    } else if (wordId) {
      title = t('One meaning');
      sub = t('Every angle — so it sticks');
      tag = t('Focus');
      glyph = '意';
      tint = 'var(--mn-skill-recall)';
      floatGlyphs = [];
    } else if (reviewLearning) {
      title = t('Review Learning');
      sub = t('Quiz words that use your Learning characters — no new glyphs');
      tag = t('Characters');
      glyph = '字';
      tint = 'var(--mn-skill-writing)';
      floatGlyphs = [];
    } else if (skill) {
      title = t(skill.label);
      sub = skill.hint ? t(skill.hint) : t('Focus on {skill}', { skill: t(skill.label).toLowerCase() });
      tag = t('Skill');
      glyph = skill.glyph || '练';
      tint = skill.color;
      floatGlyphs = [];
    }
    return (
      <div className="mn-discover-shell" style={{ '--mn-stage-tint': tint }}>
        <DrillIntroCurtain
          title={title}
          sub={sub}
          tag={tag}
          glyph={glyph}
          tint={tint}
          floatGlyphs={floatGlyphs}
          dismiss="confirm"
          isDesktop={isDesktop}
          ariaLabel={t('{title} — tap or Space to start', { title })}
          allowEndless={allowEndless}
          endless={endlessMode}
          onEndlessChange={setEndlessMode}
          onDone={() => setDrillIntroDone(true)}
        />
      </div>
    );
  }

  if (!pool.length) {
    // Empty focused session = this drill's data isn't ready for this learner yet
    // (or no HSK level is selected) — never the generic "no words to study" copy,
    // which reads like a broken onboarding state after unlocking Look-alikes etc.
    const levelsOk = allowedHskLevels(startSnapshot.hsk).length > 0;
    const focusMeta = focusDrill ? getDrill(focusDrill) : null;
    const focusNotReady = levelsOk && !!focusDrill;
    const glyph = focusNotReady
      ? (focusMeta?.glyph || '字')
      : (weakOnly || refreshOnly) ? '✓' : '字';
    const title = focusNotReady
      ? 'Not ready yet'
      : refreshOnly ? 'Nothing to refresh'
      : weakOnly ? 'No words need work'
      : reviewLearning ? 'Nothing to quiz yet'
      : wordId ? "Couldn't open that meaning"
      : 'No words to study yet';
    const body = focusNotReady
      ? (focusMeta?.readyHint
        || 'Study a few more words this drill can use, then try again.')
      : refreshOnly
      ? 'Nothing has slipped right now — keep it up.'
      : weakOnly
      ? 'Nothing is struggling right now — keep it up.'
      : reviewLearning
      ? 'Mark characters as Learning, then study a word that uses them so we can quiz you.'
      : wordId
      ? 'Try another character, or study it from Meanings.'
      : 'Pick at least one HSK level to start.';
    return (
      <div className="mn-enter" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{glyph}</div>
        <div className="mn-title-2" style={{ marginBottom: 8 }}>
          {title}
        </div>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24 }}>
          {body}
        </div>
        <button className="mn-cta" onClick={() => onExit?.({ completed: false, empty: true })}>{t('Back')}</button>
      </div>
    );
  }

  // Results only after CardSwap has finished leaving the last card — otherwise
  // the final answer would hard-cut to the summary mid-fade.
  if (displayIdx >= pool.length) {
    return (
      <SessionResults
        stats={statsRef.current}
        onExit={() => onExit?.({ completed: true })}
        onAgain={onAgain && ruleSession ? () => { armGrammarRule(ruleId); onAgain(); } : onAgain}
        onComplete={onSessionComplete}
        itemsStudied={startSnapshot.itemsStudied || getItemsStudied(startSnapshot.srsMap) || 0}
        pathContinue={pathContinue}
        onContinuePath={onContinuePath}
      />
    );
  }

  // Logical idx advances on rate/Continue; displayIdx lags until leave+hold
  // finishes (CardSwap onCommitDisplay). ALWAYS paint body+footer from displayIdx
  // so the outgoing unit stays mounted through leave (shared fade).
  const bodyLagging = displayIdx !== idx;
  const chromeHidden = bodyLagging || cardPhase === 'leave' || cardPhase === 'hold';
  const transitioning = bodyLagging; // paint snap: freeze shell while body lags
  const viewIdx = displayIdx;
  const viewCard = pool[viewIdx];

  // Episode mid-beats — quiet captions on the painted card only (not chrome flash).
  // Endless sittings have no halfway / last-card — the round only ends when you leave.
  const episodeBeat = (() => {
    if (endlessMode || pool.length < 4) return null;
    const n = viewIdx + 1;
    if (n === Math.ceil(pool.length / 2)) return 'Halfway · finish strong';
    if (n === pool.length && pool.length >= 3) return 'Last card · close it out';
    return null;
  })();
  const word = viewCard.word;
  const mode = viewCard.mode;
  // First-ever encounter → teach card, no grading (see IntroCard). A word is an
  // intro only if it was neither taught before this session (introducedAtStart,
  // frozen at mount) NOR taught earlier IN this session (locallyTaught). The latter
  // is what stops a tale-seen word — outside introducedAtStart all session — from
  // re-showing a teach card on each of its cards; after its first teach card
  // advances, the rest grade normally.
  const liveIsIntro = !isGrammarRuleWord(word) && !introducedAtStart.has(word.id) && !locallyTaught.current.has(word.id);
  // While leaving, keep the exact shell the learner rated (revealed back and/or
  // teach card) — never recompute intro/revealed against post-advance state.
  const viewRevealed = transitioning ? leaveSnapRef.current.revealed : revealed;
  const isIntro = transitioning ? leaveSnapRef.current.isIntro : liveIsIntro;
  // Next-characters is a meet event (same Continue foot as new meaning), never
  // Again/Hard/Good/Easy — even when the meaning was already introduced.
  const isTeachFlow = isIntro || mode === 'char-discover';
  // For an intro card: has the learner already met a DIFFERENT sense of this same
  // character? If so the teach card frames it as a new meaning, anchored to the
  // one they know. Read from the frozen start snapshot so it stays stable mid-session.
  const priorMeaning = isTeachFlow && !isGrammarRuleWord(word) ? priorMeaningOf(word, startSnapshot.srsMap) : null;
  // Does this card show a playable example sentence? Drives the contextual
  // "E play sentence" desktop hint — same source the card's E key draws from.
  // Also what AdminAudioFlag below files a flag against, so an admin flagging
  // "the example on this card" flags the sentence actually on screen.
  const cardSample = cardExampleSentence(word, mode, isTeachFlow, studiedIds);
  const hasExample = !!cardSample;

  // Desktop hint-bar audio chips: the four keys are Q (word) / W (slow word) /
  // E (sentence) / R (slow sentence). Word chips (Q, W) show when the headword is
  // un-spoiled AND on screen; sentence chips (E, R) additionally need the card to
  // actually have an example. Same gates the key handler runs, so chip and key
  // stay in lock-step and a hidden chip's key is inert.
  const audioGated = audioRevealsAnswer(mode, viewRevealed, isTeachFlow);
  const formOnScreen = isTeachFlow && (mode === 'char-discover' || teachForm || viewRevealed);
  const showWord = !audioGated && wordOnScreen(mode, viewRevealed, isTeachFlow, formOnScreen);        // Q + W
  const showSentence = !audioGated && sentenceOnScreen(mode, viewRevealed, isTeachFlow) && hasExample; // E + R
  const writingQuiz = mode === 'writing' && !isTeachFlow && touchWriting && writingQuizDownAt !== viewIdx;
  // "Comes back in N days" (comeback.js): the SRS entry as of session start, the
  // skill this card rates. Not for teach cards, Bloom, or grammar-rule cards
  // (those schedule in GrammarSrs, not the word's track).
  const comebackEntry = startSnapshot.srsMap?.[word.id];
  const comebackSkill = modeToSkill(mode);
  const comebackCtx = (!isTeachFlow && mode !== 'bloom-taste' && !isGrammarRuleWord(word)) ? {
    entry: comebackEntry,
    skill: comebackSkill,
    mode,
    report: (ok) => { comebackResults.set(viewIdx, !!ok); },
    result: () => comebackResults.get(viewIdx),
  } : null;
  // Quick checks (meetCheck.js) are an internal MC mode with no DRILLS row, so
  // they sit outside SELF_GRADED_MODES but own their advance the same way.
  const cardOwnsAdvance = SELF_GRADED_MODES.has(mode) || mode === 'bloom-taste' || mode === MEET_CHECK_MODE || writingQuiz
    || typedAt === viewIdx;
  // The 1…9 range chips flash on ANY digit (they stand for the whole row); the
  // 1-4 rate chips flash on their own exact digit.
  const digitFlash = pressedKey != null && /^[1-9]$/.test(pressedKey);

  const rate = (ratingKey, options) => {
    // Rate the card on screen (displayIdx). Blocked during the leave/hold
    // transition. A second tap on this same card is ignored (ref, so it holds
    // even before React re-renders). Speed-reading used to wait out the
    // check-sentence clip; the buttons are live immediately and the clip stops
    // here so it doesn't play over the next card. The grade write itself is
    // unchanged.
    if (chromeHidden) return;
    if (gradedIdxRef.current === idx) return;
    gradedIdxRef.current = idx;
    if (mode === 'speed-reading') {
      try { stopSpeaking(); } catch { /* clip already finished */ }
    }
    if (mode === 'bloom-taste') {
      leaveSnapRef.current = { revealed: viewRevealed, isIntro };
      setRevealed(false);
      setIdx((i) => i + 1);
      return;
    }
    const skill = modeToSkill(mode);
    playGradeSfx(ratingKey === 'good' || ratingKey === 'easy');
    rememberMet(word, false);
    if (mode === 'grammar') {
      try {
        rateGrammarEvidence(word, ratingKey, { countDailyCard: isGrammarRuleWord(word) });
      } catch (e) { console.warn('grammar rate failed', e); }
    }
    if (!isGrammarRuleWord(word)) {
      // Snapshot proof state before the write so we can credit session deltas
      // (new Learning / new Learned) once each per meaning.
      let wasLearning = false;
      let wasLearned = false;
      try {
        const prior = loadGame()?.srsMap?.[word.id];
        wasLearning = everStudied(prior);
        wasLearned = isWordLearned(prior);
      } catch { /* */ }
      // Quick check of a word taught moments ago: a miss writes no lapse (the word
      // stays met-but-ungraded and leads next session); it still counts as a card.
      if (!gradeWritesSrs(mode, ratingKey)) {
        try { incrementDailyWordCount(1); } catch { /* storage unavailable */ }
      } else {
        try { rateWord(word.id, skill, ratingKey, { ...options, mode }); } catch (e) { console.warn('rate failed', e); }
      }
      try {
        const next = loadGame()?.srsMap?.[word.id];
        const sk = sessionKnowledgeRef.current;
        if (!wasLearning && everStudied(next) && !sk.learning.has(word.id)) {
          sk.learning.add(word.id);
          statsRef.current.newLearning = (statsRef.current.newLearning || 0) + 1;
        }
        if (!wasLearned && isWordLearned(next) && !sk.learned.has(word.id)) {
          sk.learned.add(word.id);
          statsRef.current.newLearned = (statsRef.current.newLearned || 0) + 1;
        }
      } catch { /* */ }
    }
    // Multi-skill + grammar + ear bridges — dynamic so Study's module graph does
    // not pull learnerTruth into Sounds (shared toneDrills/phonetics chunks).
    try {
      import('./learnerTruth.js').then((m) => {
        if (!isGrammarRuleWord(word) && mode !== MEET_CHECK_MODE) {
          try { m.creditSecondarySkills?.(word.id, mode, ratingKey); } catch { /* */ }
        }
        // EAR ledger — evidence about how the learner HEARS a sound (it drives
        // Tone Gym / Sound Map mastery). `tone-marks` is deliberately excluded
        // even though it grades the phonetics skill: it plays nothing before the
        // grade, so a miss says the learner couldn't recall a tone from the
        // written word, not that they mis-heard it. Its all-or-nothing grade
        // would also mark every tone in a 3-character word as failed off one
        // wrong pick. Reinforce SUGGESTIONS (below) still fire — those only
        // nudge already-weak elements and are the right bridge for a tone miss.
        if (mode !== 'tone-marks' && (mode === 'phonetics' || skill === 'phonetics')) {
          try {
            m.recordStudyEarElements?.(word, ratingKey === 'good' || ratingKey === 'easy');
          } catch { /* */ }
        }
      }).catch(() => {});
    } catch { /* */ }
    maybeCelebrateRank();
    // Phonetics diagnosis: a missed listening/phonetics word may point at a weak
    // phonetic element — record a Tone Gym reinforce suggestion (surfaced on Home).
    // Pure ledger write; no SRS or UI effect here. See diagnoseWordComponents.
    // All ear-ish modes feed reinforce suggestions so misses show up on Today / Sounds.
    if (ratingKey === 'again' && (
      skill === 'listening' || skill === 'phonetics'
      || mode === 'listening' || mode === 'phonetics'
      || mode === 'listen-choice' || mode === 'listen-sentence' || mode === 'dictation'
    )) {
      try { diagnoseWordComponents(word); } catch { /* ledger/storage unavailable */ }
    }
    statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
    const cleanRate = ratingKey === 'good' || ratingKey === 'easy';
    noteGradeRun(cleanRate);
    if (cleanRate) {
      statsRef.current.correct += 1;
      // Level credit for this drill — correct answers only, so the ladder can't be
      // climbed by grinding reps against the SRS schedule. See belts.js.
      if (mode !== MEET_CHECK_MODE) {
        try { recordBeltWin(mode); } catch { /* storage unavailable */ }
      }
    }
    // Keep painting this card's back through leave; logical idx advances now.
    leaveSnapRef.current = { revealed: viewRevealed, isIntro };
    setRevealed(false);
    setIdx(i => i + 1);
  };

  // Teach cards advance without a grade — the word is already in the Library
  // (markSeen on mount). A new-word cameo inside another drill is only
  // "introduced". Next characters is the whole sitting, so each card also
  // counts as a correct writing rep.
  const advanceIntro = () => {
    if (chromeHidden) return;
    // Snapshot BEFORE locallyTaught flip so leave still paints IntroCard.
    leaveSnapRef.current = { revealed: viewRevealed, isIntro: true };
    // Persist the new word now, not just on mount — quitting mid-round must not
    // lose it. markSeen is idempotent so a double-call is safe.
    seedTeachSkills(word);
    // Character-frontier path: promote the glyph on the Characters map when
    // this intro is for a single-char meaning (Hard-quality threshold → learning).
    if (mode === 'char-discover' && word.hanzi && [...word.hanzi].length === 1) {
      try { creditCharsFromGrade(word.hanzi, 3, { skill: 'writing', mode: 'char-discover' }); } catch { /* */ }
      countCharDiscoverDailyCard(word);
    }
    // Remember it's now taught so its remaining cards this session grade normally
    // (a tale-seen word stays outside introducedAtStart for the whole session).
    locallyTaught.current.add(word.id);
    creditDiscoverCard(mode);
    statsRef.current.introduced = (statsRef.current.introduced || 0) + 1;
    rememberMet(word, true);
    setRevealed(false);
    setIdx(i => i + 1);
  };

  // Mini-batch header (batchMix.js): on the first card of a new batch, one quiet
  // line in the beat slot names the drill and its instruction so the learner
  // knows the task changed. It outranks the halfway/last beat (informative vs
  // decorative). Never on teach cards, which keep their own rhythm.
  const batchDrill = viewCard.batchStart && (viewCard.batchSize || 0) >= 2 && !isTeachFlow
    ? getDrillByMode(mode) : null;
  const batchHeader = batchDrill
    ? t('Next {n}: {label} · {blurb}', { n: viewCard.batchSize, label: t(batchDrill.label), blurb: t(batchDrill.blurb) })
    : null;

  // Stage tint follows the painted card so it doesn't jump mid-fade.
  const modeInfo = isTeachFlow
    ? (mode === 'char-discover'
      ? { eyebrow: 'New character', tint: 'var(--mn-skill-writing)' }
      : { eyebrow: 'New word', tint: 'var(--mn-teach)' })
    : (MODE_LABEL[mode] || MODE_LABEL.recall);

  // Body always for displayIdx. viewRevealed keeps the back up through leave;
  // after commit, revealed is false and the new front mounts cleanly.
  let cardBody = null;
  if (viewCard) {
    if (isTeachFlow)                cardBody = <IntroCard      key={word.id} word={word} revealed={viewRevealed} prior={priorMeaning} srsMap={startSnapshot.srsMap} charFocus={mode === 'char-discover'} studiedIds={studiedIds} formShown={teachForm || viewRevealed} />;
    else if (mode === 'listening')  cardBody = <ListeningCard  key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} studiedIds={studiedIds} />;
    else if (mode === 'meet-check') cardBody = <MeetCheckCard key={`${word.id}-check`} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'bloom-taste') cardBody = <BloomTasteCard key={`${word.id}-bloom`} word={word} onDone={() => rate('good')} />;
    else if (mode === 'listen-sentence') cardBody = <SentenceListeningCard key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} />;
    else if (mode === 'listen-choice') cardBody = <ListenChoiceCard key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'dictation') cardBody = <DictationCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'reading')    cardBody = <ReadingCard    key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} />;
    else if (mode === 'phonetics')  cardBody = <PhoneticsCard  key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'tone-marks') cardBody = <ToneMarksCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'antonym')    cardBody = <AntonymCard    key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'synonym')    cardBody = <SynonymCard    key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'measure-word') cardBody = <MeasureWordCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'context')    cardBody = <InContextCard   key={word.id} word={word} studiedIds={studiedIds} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'collocation') cardBody = <CollocationCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'word-family') cardBody = <WordFamilyCard  key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'radical-quiz') cardBody = <RadicalRecallCard key={word.id} word={word} revealed={viewRevealed} />;
    else if (mode === 'char-disc')  cardBody = <LookAlikesCard   key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'lookalike-match') cardBody = <LookAlikeMatchCard key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'char-pick')  cardBody = <PickCharacterCard key={word.id} word={word} onDone={(ok, opts) => rate(ok ? 'good' : 'again', opts)} />;
    else if (mode === 'assemble-word') cardBody = <AssembleWordCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'radical-spot') cardBody = <SpotRadicalCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'component-build') cardBody = <ComponentBuildCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'grammar')    cardBody = <GrammarCard     key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} />;
    else if (mode === 'grammar-apply') cardBody = <GrammarApplyCard key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'number-time') cardBody = <NumberTimeCard key={word.id} word={word} studiedIds={studiedIds} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'sentence-builder') cardBody = <SentenceBuilderCard key={word.id} word={word} studiedIds={studiedIds} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'word-chain') cardBody = <WordChainCard key={viewCard.chainId || word.id} word={word} chainId={viewCard.chainId} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'sentence-shadow') cardBody = <SentenceShadowCard key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} />;
    else if (mode === 'speed-reading') cardBody = <SpeedReadingCard key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} onReveal={doReveal} />;
    else if (mode === 'register')   cardBody = <RegisterCard    key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
    else if (mode === 'writing')    cardBody = <WritingCard    key={`${word.id}:${writingQuiz ? 'quiz' : 'self'}`} word={word} revealed={viewRevealed}
      quiz={writingQuiz}
      onQuizDone={(key) => rate(key)}
      onQuizUnavailable={() => setWritingQuizDownAt(viewIdx)}
      related={seenWordsContaining([...(word.hanzi || '')][0], word, startSnapshot.srsMap)} />;
    else if (mode === 'production') cardBody = <ProductionCard key={word.id} word={word} revealed={viewRevealed} onAutoGrade={rate} sample={pickZeroLevelSentence(word, studiedIds)}
      onTypedGraded={() => setTypedAt(viewIdx)} onTypedDone={(g) => rate(g)} />;
    else if (mode === 'recall-produce') cardBody = <RecallProduceCard key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds}
      onTypedGraded={() => setTypedAt(viewIdx)} onTypedDone={(g) => rate(g)} />;
    else if (mode === 'char-meaning') cardBody = <CharMeaningCard key={word.id} word={word} revealed={viewRevealed} />;
    else if (mode === 'cloze')      cardBody = <ClozeCard      key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} />;
    else                             cardBody = <RecallCard     key={word.id} word={word} revealed={viewRevealed} studiedIds={studiedIds} />;
  }

  // Newly-unlocked drill — a celebratory banner so reaching a drill you earned
  // feels like a reward, not just another card. Shows once, then the novelty is
  // spent (markDrillPractised fires the moment it paints).
  //
  // LAYOUT: same bug class as the cold-open line and the episode beat, and the
  // worst of the three — it was a plain in-flow sibling between the band and
  // `.mn-stage-card`, so appearing shoved the card region (and the hanzi with
  // it) 49px down, measured at 1440×900. And unlike the cold-open line, which
  // can only ever fire on card 1, `newDrill` is keyed on displayIdx and turns
  // truthy on ANY card whose mode belongs to a drill the learner hasn't
  // practised — so the shove could land mid-session, between two consecutive
  // cards, which is exactly what the fixed card panel exists to prevent.
  //
  // On desktop it's taken out of flow like the other two, painting into
  // `.mn-stage-card`'s ~45px of top padding (5vh at 900px) instead of pushing
  // anything. That strip is the constraint, so the pill is SIZED to it rather
  // than the strip being grown to fit the pill: the in-flow version measures
  // 49px, and reserving that much padding on every card forever — for a banner
  // most sessions never show — is the trade the earlier two captions already
  // refused. Tightening the line boxes and shaving 1px of padding brings it to
  // ~36px, which clears the hairline above and the card's top edge below with a
  // few px to spare. Below ~830px of viewport height the strip shrinks faster
  // than the pill and the pill hangs into the card's own 44px of top padding —
  // empty by construction, and it paints over it cleanly thanks to the band's
  // z-index (see the band comment). It never rides UP over the hairline or the
  // counter, because it's anchored to the band's bottom edge, not the card's top.
  //
  // Rendered from one variable at two sites — inside the band on desktop (the
  // positioning parent), in its original in-flow slot on mobile — so the mobile
  // DOM and layout are byte-for-byte what they were.
  const unlockBanner = newDrill ? (
    <div
      className="mn-fade-up"
      style={{
        display: 'flex', justifyContent: 'center',
        ...(isDesktop ? {
          position: 'absolute', top: '100%', left: 0, right: 0,
          marginTop: 4, padding: '0 20px', pointerEvents: 'none',
        } : { padding: '4px 20px 0' }),
      }}
    >
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 9,
        maxWidth: 480, padding: isDesktop ? '6px 15px' : '8px 16px', borderRadius: 999,
        background: `color-mix(in oklab, ${modeInfo.tint} 16%, var(--mn-surface))`,
        border: `0.5px solid color-mix(in oklab, ${modeInfo.tint} 40%, transparent)`,
      }}>
        <span className="mn-hanzi" style={{ fontSize: 18, color: modeInfo.tint, ...(isDesktop ? { lineHeight: 1.2 } : null) }}>{newDrill.glyph}</span>
        <span style={{ fontSize: 13, fontWeight: 600, ...(isDesktop ? { lineHeight: 1.2 } : null) }}>
          <span style={{ color: modeInfo.tint }}>New drill unlocked · </span>
          {newDrill.label}
        </span>
      </div>
    </div>
  ) : null;

  return (
    <div
      className="mn-enter mn-stage"
      style={{ '--mn-stage-tint': modeInfo.tint }}
      data-card-phase={cardPhase}
      data-word-id={word?.id || undefined}
    >
      {/* Admin-only audio-flag control — floats top-right, never in the crest. */}
      <div style={{ position: 'absolute', top: 8, right: 12, zIndex: 60 }}>
        <AdminAudioFlag user={user} word={word} sample={cardSample} />
      </div>
      {/* Session crest: close · ink ticks · 3 of 12. z-index 2 on desktop so
          out-of-flow captions paint over the card. */}
      <SessionCrest
        onExit={onExit}
        exitLabel={t('Exit session')}
        current={Math.min(idx, Math.max(0, pool.length - 1)) + 1}
        total={pool.length}
        endless={endlessMode}
        pulse={crestPulse}
        runNote={runNote}
        startExtra={ruleLabel ? (
          <span className="mn-caption" data-testid="study-rule-label"
            style={{ color: 'var(--mn-text-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
            {t('Practising: {rule}', { rule: ruleLabel })}
          </span>
        ) : null}
        progress={endlessMode
          ? (((Math.min(idx, Math.max(0, pool.length - 1))) % Math.max(1, getSessionLength() || 12)) + 1)
            / Math.max(1, getSessionLength() || 12)
          : null}
        isDesktop={isDesktop}
        end={onOpenFeedback ? (
          <FeedbackTrigger
            onOpen={() => {
              // Snapshot the *visible* card so the note records this meaning
              // and drill, not just "study / smart-mix".
              onOpenFeedback({
                session: 'study',
                mode,
                wordId: word?.id || null,
                wordHanzi: word?.hanzi || null,
                wordEnglish: word?.english || word?.display || null,
                wordPinyin: word?.pinyin || null,
                cardIndex: viewIdx + 1,
                poolSize: pool.length,
                revealed: !!viewRevealed,
                teach: !!isTeachFlow,
                drillLabel: getDrillByMode(mode)?.label
                  || getDrill(focusDrill)?.label
                  || mode,
              });
            }}
          />
        ) : null}
      >
        {isDesktop && unlockBanner}
      </SessionCrest>

      {!isDesktop && unlockBanner}

      {/* Card + footer share ONE leave/enter fade (outer unit). Inner shell is
          the paper card; actions sit under it but animate in lockstep — no
          buttons vanishing while the card is still fading. */}
      <div className="mn-stage-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
        <CardSwap
          swapKey={idx}
          displayKey={displayIdx}
          onCommitDisplay={commitDisplayIdx}
          onPhaseChange={handleCardPhase}
          className="mn-card-swap-unit"
          style={{
            // Desktop gets a slightly wider column so the card reads as sized
            // FOR a large screen rather than a phone card centred in a void.
            // Match-twins needs more width so multi-glyph tiles can grow.
            width: '100%',
            // Desktop widths go through --mn-unit-max so tokens.css can widen
            // the unit when a revealed card splits into two columns.
            maxWidth: isDesktop
              ? `var(--mn-unit-max, ${mode === 'lookalike-match' ? 560 : mode === 'grammar' ? 720 : 600}px)`
              : (mode === 'lookalike-match' ? '100%' : mode === 'grammar' ? '100%' : 560),
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            // Positioning parent for the out-of-flow episode beat below. Set
            // unconditionally: CardSwap only sometimes carries a transform (which
            // would establish a containing block by accident), and an anchor that
            // exists only mid-animation is not an anchor.
            position: 'relative',
          }}
        >
          {/* Episode mid-beat ("Halfway · finish strong", "Last card · close it
              out"). Same shape of bug as the cold-open line above: it renders on
              exactly 2 cards of a session, so in normal flow it shoved the panel
              — and the hanzi — 26px down when it appeared and 26px back up when
              it went, twice per session.
              On desktop it's absolutely positioned instead. With the beat out of
              flow the slot becomes the unit's first in-flow child, so `bottom:
              100%` of the unit lands the caption exactly where it used to sit
              (the 8px that was `marginBottom` is now `marginBottom` on an
              out-of-flow box, same gap), painting into `.mn-stage-card`'s ~45px
              of top padding. It stays a child of the CardSwap unit, so it still
              fades in and out in lockstep with the card.
              It can never collide with the cold-open line: that one is card 1
              only, and the earliest beat is `ceil(pool.length / 2)` with a
              4-card minimum — card 2 at the very earliest.
              Mobile keeps it in flow, where the card is content-sized anyway.
              COEXISTENCE: it CAN collide with the drill-unlock banner, and on
              desktop it yields to it — same precedence, and for the same
              reason, as the cold-open line above. `newDrill` is keyed on
              displayIdx and fires on whatever card first carries a
              not-yet-practised drill, so nothing stops that card from also
              being the halfway or the last one; when it is, the banner now
              fills the strip the beat paints into and the beat would sit
              underneath an opaque pill. Rank them by rarity: a beat comes round
              twice every session, an unlock is once per drill for the life of
              the account. Mobile needs no rule — both are in flow there, the
              banner above the card and the beat inside the card unit, so they
              stack instead of overlapping. */}
          {(batchHeader || episodeBeat) && !(isDesktop && newDrill) && (
            <div
              className="mn-caption"
              data-batch-header={batchHeader ? mode : undefined}
              style={{
                textAlign: 'center', marginBottom: 8, color: modeInfo.tint,
                fontWeight: 600, letterSpacing: '0.02em',
                ...(isDesktop ? {
                  position: 'absolute', bottom: '100%', left: 0, right: 0,
                  pointerEvents: 'none',
                } : null),
              }}
            >
              {batchHeader || episodeBeat}
            </div>
          )}
          {/* Card SLOT + fixed-size panel. On desktop the slot AND the card both
              carry the reserved height (tokens.css `.mn-drill-slot`), with the
              card's content top-anchored inside it. Two stability guarantees fall
              out of that: the action footer below docks to ONE Y (the slot's
              bottom edge), and the card's own top edge — plus the hanzi right
              under it — never moves either, on reveal or between words. A reveal
              fills more of the same panel from the top down instead of
              re-centring it. On mobile the slot carries no min-height at all —
              it's a plain full-width column, so the existing thumb-zone footer
              docking and the card's own sizing are byte-for-byte unchanged. */}
          {/* Grammar fronts are a short question + CTA — skip the fixed slot
              height so we don't leave a cavern under "Show answer". Hanzi drills
              keep the reserved panel so the footer docks on one Y. */}
          <div className={`mn-drill-slot${mode === 'grammar' ? ' is-content-sized' : ''}`}>
            <div
              className={`mn-card-lg${mode === 'grammar' ? ' is-content-sized' : ''}`}
              style={{
                width: '100%',
                // Match-twins needs a wider stage so 3–4 glyphs can sit at reading size.
                // Grammar tips are long teaching paragraphs — give them a reading column.
                maxWidth: isDesktop
                  ? `var(--mn-card-max, ${mode === 'lookalike-match' ? 520 : mode === 'grammar' ? 680 : 520}px)`
                  : (mode === 'lookalike-match' ? 480 : mode === 'grammar' ? 520 : 480),
                textAlign: mode === 'grammar' ? 'left' : 'center',
                // Padding reads tokens.css vars that shrink with viewport HEIGHT
                // ("Drill card fits the viewport"); fallbacks are the old values.
                padding: isDesktop
                  ? (mode === 'grammar' ? 'var(--mn-card-pad-grammar, 20px 32px 24px)' : 'var(--mn-card-pad, 20px 28px 32px)')
                  : (mode === 'grammar' ? 'var(--mn-card-pad-grammar, 16px 18px 18px)' : 'var(--mn-card-pad, 16px 18px 20px)'),
              }}
            >
              <div className="mn-drill-head-slot" aria-live="polite">
                <DrillHeadChrome
                  label={drillHead?.label || (isTeachFlow
                    ? (mode === 'char-discover' ? t('New character') : t('New word'))
                    : t(modeInfo.eyebrow))}
                  color={drillHead?.color || modeInfo.tint}
                  note={drillHead?.note || modeInfo.note}
                />
              </div>
              <StudyDrillHeadProvider setHead={setDrillHead}>
              <CardReplayContext.Provider value={replayRef}>
                <div className="mn-drill-panel-body" key={`${word.id}:${mode}:${viewIdx}`}>
                  <ComebackContext.Provider value={comebackCtx}>
                    {cardBody}
                  </ComebackContext.Provider>
                  {/* Desktop only: front reveal CTA lives inside the panel,
                      packed under the prompt (tokens.css `.mn-drill-panel-foot`).
                      Hanzi stays top-anchored; leftover panel height sits below
                      the CTA — not between prompt and button. Mobile keeps the
                      CTA in the thumb-zone footer below. Self-graded cards fill
                      the panel themselves — EXCEPT intro/teach cards, which
                      always need Show meaning even when the underlying pool
                      mode is self-graded. */}
                  {isDesktop && !viewRevealed && (isTeachFlow || !cardOwnsAdvance) && (
                    <div className="mn-drill-panel-foot">
                      <button
                        className="mn-cta"
                        onClick={() => {
                          if (isTeachFlow && mode !== 'char-discover' && !teachForm) {
                            setTeachForm(true);
                            return;
                          }
                          doReveal();
                        }}
                      >
                        {isTeachFlow
                          ? (mode !== 'char-discover' && !teachForm ? t('Show the character') : t('Show meaning'))
                          : t('Show answer')}
                      </button>
                    </div>
                  )}
                  {isDesktop && isTeachFlow && viewRevealed && (
                    <div className="mn-drill-panel-foot">
                      <button className="mn-cta" onClick={advanceIntro}>
                        {t('Continue')}
                      </button>
                    </div>
                  )}
                </div>
              </CardReplayContext.Provider>
              </StudyDrillHeadProvider>
            </div>
          </div>

          <div
            className="mn-stage-foot"
            style={{
              flex: '0 0 auto',
              minHeight: isDesktop ? 64 : 56, width: '100%',
              // marginInline (not the `0 auto` shorthand) so the block margins stay
              // unset: on mobile tokens.css gives this footer `margin-top: auto` to
              // drop it into the thumb zone, and a shorthand here would set
              // margin-top:0 inline and silently win over it.
              marginInline: 'auto',
            }}
          >
            {isTeachFlow ? (
              !isDesktop ? (
                <>
                  <div
                    aria-hidden={viewRevealed}
                    style={{
                      maxHeight: viewRevealed ? 0 : 56,
                      opacity: viewRevealed ? 0 : 1,
                      overflow: 'hidden',
                      transition: `max-height ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1), opacity ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1)`,
                      pointerEvents: viewRevealed ? 'none' : 'auto',
                    }}
                  >
                    <button
                      className="mn-cta"
                      tabIndex={viewRevealed ? -1 : 0}
                      onClick={() => {
                        if (mode !== 'char-discover' && !teachForm) {
                          setTeachForm(true);
                          return;
                        }
                        doReveal();
                      }}
                    >
                      {mode !== 'char-discover' && !teachForm ? t('Show the character') : t('Show meaning')}
                    </button>
                  </div>
                  <RevealBlock show={viewRevealed} style={{ width: '100%' }}>
                    <button className="mn-cta" onClick={advanceIntro} style={{ marginTop: 4 }}>
                      {t('Continue')}
                    </button>
                  </RevealBlock>
                </>
              ) : null
            ) : cardOwnsAdvance ? null : (
              <>
                {!isDesktop && (
                  <div
                    aria-hidden={viewRevealed}
                    style={{
                      maxHeight: viewRevealed ? 0 : 56,
                      opacity: viewRevealed ? 0 : 1,
                      overflow: 'hidden',
                      transition: `max-height ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1), opacity ${CARD_REVEAL_EXPAND_MS}ms cubic-bezier(.2, .7, .2, 1)`,
                      pointerEvents: viewRevealed ? 'none' : 'auto',
                    }}
                  >
                    <button className="mn-cta" tabIndex={viewRevealed ? -1 : 0} onClick={doReveal}>{t('Show answer')}</button>
                  </div>
                )}
                {/* Desktop reserves the rating block's height even on the front
                    (tokens.css `.mn-rate-reserve`), so revealing never grows the
                    card + footer unit — and the centred card never shifts up. */}
                <div className="mn-rate-reserve">
                <RevealBlock show={viewRevealed} style={{ width: '100%' }}>
                  {/* Quiet context line — names the dimension being rated for THIS card. */}
                  <div style={{
                    textAlign: 'center', color: 'var(--mn-text-2)', fontSize: 14, fontWeight: 600,
                    lineHeight: 1.25, margin: '0 0 10px',
                  }}>
                    {(() => {
                      const { pre, key, post } = ratingQuestionParts(mode);
                      const tail = post.endsWith('?') ? post.slice(0, -1) : post;
                      return (
                        <>
                          {pre}
                          <span style={{ color: modeInfo.tint }}>{key}{tail}</span>
                          {post.endsWith('?') ? '?' : ''}
                        </>
                      );
                    })()}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: isDesktop ? 10 : 8 }}>
                    {RATINGS.map(r => {
                    // The real next interval for this grade, read-only (comeback.js):
                    // the tap advances at once, so the consequence shows before it.
                    // Easy shows a caption only when it differs from Got it's
                    // (comeback.js ratingCaption).
                    const cap = comebackCtx ? ratingCaption(comebackEntry, comebackSkill, r.key) : null;
                    return (
                    <button
                      key={r.key}
                      // Press physics come from the shared `.mn-cta:active` rule
                      // (scale 0.97) rather than inline pointer handlers. Those
                      // handlers wrote `transform` onto the style attribute and
                      // it STUCK after the first press, permanently outranking
                      // any CSS transform — which is why the desktop hover lift
                      // could never take effect here.
                      className="mn-cta mn-cta-tonal mn-rate-btn"
                      onClick={() => rate(r.key)}
                      // Height lives in CSS (`.mn-cta.mn-rate-btn`), not inline,
                      // so the short-viewport rule can compress it — an inline
                      // height would outrank any media query.
                      // Accessible name stays the grade ("Got it"); the interval is
                      // a description, so name-based selectors and AT read cleanly.
                      aria-description={cap ? t(cap.key, cap.vars) : undefined}
                      style={{ '--mn-rate': r.color, flexDirection: 'column', gap: 1 }}
                    >
                      <span style={{ color: r.color, fontSize: 14, fontWeight: 600, lineHeight: 1.15 }}>{r.label}</span>
                      {cap && (
                        <span data-comeback-caption={r.key} aria-hidden="true" style={{ color: 'var(--mn-text-2)', fontSize: 12, fontWeight: 500, lineHeight: 1.15 }}>
                          {t(cap.key, cap.vars)}
                        </span>
                      )}
                    </button>
                    );
                    })}
                  </div>
                </RevealBlock>
                </div>
              </>
            )}
            {isDesktop && (
              <KbdBar>
                {isTeachFlow ? (
                  !viewRevealed ? (
                    <span><Kbd active={pressedKey === 'space'}>Space</Kbd> {mode !== 'char-discover' && !teachForm ? 'character' : 'meaning'}</span>
                  ) : (
                    <span><Kbd active={pressedKey === 'space' || pressedKey === 'enter'}>Space</Kbd> next</span>
                  )
                ) : TILE_MODES.has(mode) ? (
                  <><span><Kbd active={digitFlash}>1</Kbd>…<Kbd active={digitFlash}>{TILE_KEY_MAX[mode] || 9}</Kbd> place</span><span><Kbd active={pressedKey === 'backspace'}>Backspace</Kbd> undo</span><span><Kbd active={pressedKey === 'enter'}>Enter</Kbd> next</span></>
                ) : writingQuiz ? (
                  <span><Kbd active={pressedKey === 'enter'}>Enter</Kbd> next</span>
                ) : cardOwnsAdvance ? (
                  <><span><Kbd active={digitFlash}>1</Kbd>…<Kbd active={digitFlash}>9</Kbd> choose</span><span><Kbd active={pressedKey === 'enter'}>Enter</Kbd> next</span></>
                ) : !viewRevealed ? (
                  <span><Kbd active={pressedKey === 'space'}>Space</Kbd> reveal</span>
                ) : (
                  <span><Kbd active={pressedKey === '1'}>1</Kbd><Kbd active={pressedKey === '2'}>2</Kbd><Kbd active={pressedKey === '3'}>3</Kbd><Kbd active={pressedKey === '4'}>4</Kbd> rate</span>
                )}
                {showWord && <span><Kbd active={pressedKey === 'q'}>Q</Kbd> {t('word')}</span>}
                {showWord && <span><Kbd active={pressedKey === 'w'}>W</Kbd> slow word</span>}
                {showSentence && <span><Kbd active={pressedKey === 'e'}>E</Kbd> sentence</span>}
                {showSentence && <span><Kbd active={pressedKey === 'r'}>R</Kbd> slow sentence</span>}
                <span><Kbd active={pressedKey === 'esc'}>Esc</Kbd> exit</span>
              </KbdBar>
            )}
          </div>
        </CardSwap>
      </div>

      {/* Tail spacer — claims leftover tall-viewport room below the card group
          so the card anchors to the upper third instead of dead-centre. */}
      <div className="mn-stage-tail" aria-hidden="true" />
    </div>
  );
}
