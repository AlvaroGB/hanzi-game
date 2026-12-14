// ── Tone Gym — unanchored ear-training ───────────────────────────────────────
// A vocabulary-INDEPENDENT listening drill for the raw building blocks of Mandarin
// sound. Each trial is a tone contrast (one syllable across its tones), a minimal
// sound pair (b/p, s/sh, -an/-ang, u/ü …), OR a tone-pair pattern (你好 → "dipping
// + dipping") — mixed automatically, no selectors. Every non-pair option is a real
// pre-baked Grok recording, so a wrong option is heard, never inferred; being
// untied to HSK vocabulary, beginners can train pure perception from day one.
//
// Difficulty adapts on its own (we pick what fits the learner, they don't choose):
// starts at 2 options, climbs to 3 then 4 as they string correct answers together,
// and eases back if they slip. Level persists across sessions. Sound pairs are
// inherently binary, so higher levels lean toward tone trials (which carry >2
// options) while still mixing sounds in.
//
// CURRICULUM BIAS (the phonetics ledger drives it, ToneGym only reads it): tones
// and consonants (initials) come first, then finals, then tone pairs LAST. While
// an earlier unit is still being learned we draw ~70% of trials from the active
// units and exclude pair trials entirely; once every unit is mastered the mix
// folds pairs back in. FOCUS MODE (`focus` prop, an element key from the Sound Map
// or a reinforce suggestion) pins ~80% of trials to one element — for tones that
// means CONTRAST practice (focused contour always among the options; spoken target
// and carrier base both rotate; hard confusions preferred), never "hear only the
// tone you tapped." Neutral focus (tone:0) uses light second-syllable pair words.
//
// REAL WORD vs SOUND ONLY (toneGymWords.js): many option syllables are not a
// word the learner can meet (má, mà …). Those tiles carry a calm dashed
// "sound only" tag from the start (it can't spoil — the question is the sound);
// real-word tiles show their own hanzi + short meaning INSIDE the tile once the
// answer is revealed, so every meaning is attached to the option it belongs to.
// Pair rounds attach the heard word to the correct pattern tile only.
//
// Standalone flow (mounted by MinimalApp like Sentence Bloom), not a Study card.
// Unit passes and full mastery are logged to the Today feed. Pair trials that
// carry a vocab wordId also soft-rate srsMap.phonetics (no daily-goal inflation)
// so Tone Gym and Study phonetics share one skill truth.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pairMarks, toneMarkArrow } from './toneNotation.js';
import { createPortal } from 'react-dom';
import DrillIntroCurtain from './DrillIntroCurtain.jsx';
import { getDrill, drillSkillColor } from './drills.js';
import {
  SYLLABLES, TONE_SETS, SOUND_SETS, TONE_PAIRS, PAIR_PATTERNS, CONTOUR,
  patternArrows, TONE_ARROW, soundSetFrames,
} from '../constants/toneDrills.js';
import { SOUND_GUIDES, TONE_GUIDES } from '../constants/soundGuides.js';
import { speakSyllable, hasSyllable } from './audio.js';
import {
  recordTrialResult, elementForTrial, masterySummary, recordSyllablesFromTrial,
} from './phoneticsLedger.js';
import { creditGymPhonetics } from './learnerTruth.js';
import { logToneGymMilestone } from './notifications.js';
import { getSessionLength, isStudied } from './data.js';
import { loadGame } from '../utils/saveLoad.js';
import { optionReveal, shortGloss } from './toneGymWords.js';
import SoundMap from './SoundMap.jsx';
import CardSwap from './CardSwap.jsx';
import RevealBlock from './RevealBlock.jsx';
import DrillHeading from './DrillHeading.jsx';
import { ContinueButton, SpeakerGlyph } from './Study.jsx';
import { optFeedbackClass, hapticTap } from './drillCards.jsx';
import { playGradeSfx } from './uiSfx.js';
import { CARD_AUTOPLAY_MS } from './cardTiming.js';
import { markToneWarmupDone } from './toneWarmup.js';
import { markPathStepDone } from './pathProgress.js';
import { recordBeltWin } from './belts.js';
import { useUiLanguage } from './useUiLanguage.js';
import SessionCrest from './SessionCrest.jsx';
import { incrementDailyWordCount } from '../utils/streak.js';

// Friendly names for the curriculum units (for the round-complete debrief).
const UNIT_LABEL = { tones: 'Tones', initials: 'Initials', finals: 'Finals', pairs: 'Tone pairs' };

const LEVEL_KEY = 'hanzi_tonegym_level';
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const sample = (arr) => arr[Math.floor(Math.random() * arr.length)];

const readLevel = () => {
  try { const n = parseInt(localStorage.getItem(LEVEL_KEY) || '', 10); return Number.isFinite(n) ? Math.min(4, Math.max(2, n)) : 2; }
  catch { return 2; }
};
const writeLevel = (n) => { try { localStorage.setItem(LEVEL_KEY, String(n)); } catch { /* ignore */ } };

// Sandhi-equivalent tone-pair patterns that are audibly IDENTICAL and so must
// never be co-offered: a citation 3-3 is spoken 2-3 (third-tone sandhi), so
// offering 2-3 against a 3-3 target (or vice versa) would be an unfair trick.
// Handled generically off this map — an entry excludes its partner from foils
// even if that partner never appears as its own target in TONE_PAIRS.
const EQUIV = { '3-3': '2-3', '2-3': '3-3' };

const firstToneOf = (pattern) => String(pattern).split('-')[0];

// Common L2 confusions, ranked hardest-first per tone. Used when focusing a tone
// so foils are the contours learners actually mix up — not a random other three.
const TONE_CONFUSIONS = {
  1: [2, 4, 3], // high ↔ rising / falling
  2: [3, 1, 4], // rising ↔ dipping is the classic tangle
  3: [2, 4, 1],
  4: [1, 3, 2],
};

// Useful binary contrasts for free (unfocused) 2-option tone drills. Prefer
// hard pairs over random two-of-four so early practice builds real discrimination.
const TONE_PAIR_CONTRASTS = [
  [2, 3], [1, 4], [1, 2], [3, 4], [1, 3], [2, 4],
];

const NEUTRAL_PAIR_PATTERNS = ['1-0', '2-0', '3-0', '4-0'];

function pickToneSet(prevBase) {
  let set = sample(TONE_SETS);
  for (let i = 0; i < 4 && set.id === prevBase; i++) set = sample(TONE_SETS);
  return set;
}

function idsForTones(set, tones) {
  return tones
    .map((t) => `${set.id}${t}`)
    .filter((id) => set.options.includes(id) && SYLLABLES[id]);
}

/**
 * Build the option tone numbers for a trial.
 *  • focusTone set → always include it; fill with its hardest confusions first
 *  • free + 2 opts → a known hard contrast pair
 *  • free + 3/4   → expand from a hard pair toward the full quartet
 */
function pickOptionTones(optionCount, focusTone = null) {
  const n = Math.max(2, Math.min(optionCount, 4));
  if (focusTone >= 1 && focusTone <= 4) {
    const conf = TONE_CONFUSIONS[focusTone] || [1, 2, 3, 4].filter((t) => t !== focusTone);
    if (n === 2) {
      // Binary: focus vs one of its top confusions (rotate partners).
      return [focusTone, sample(conf.slice(0, 2))];
    }
    if (n === 3) return [focusTone, conf[0], conf[1]];
    return [1, 2, 3, 4];
  }
  // Free mix — never "just one random tone + random foils"; start from contrasts.
  if (n === 2) return sample(TONE_PAIR_CONTRASTS);
  if (n === 3) {
    const pair = sample(TONE_PAIR_CONTRASTS);
    const extra = sample([1, 2, 3, 4].filter((t) => !pair.includes(t)));
    return [...pair, extra];
  }
  return [1, 2, 3, 4];
}

// One tone trial: N tones of a single base so only the contour distinguishes
// options. Carrier base rotates (prevBase). Target is ANY of the options — not
// locked to a focused tone — so the ear practices both directions of a contrast.
// `focusTone` keeps that contour in the option set; `prevTargetTone` avoids
// back-to-back identical target contours when alternatives exist.
export function buildToneTrial(optionCount, prevBase = null, opts = {}) {
  const focusTone = opts.focusTone != null ? Number(opts.focusTone) : null;
  const prevTargetTone = opts.prevTargetTone != null ? Number(opts.prevTargetTone) : null;
  const set = pickToneSet(prevBase);
  let toneNums = pickOptionTones(optionCount, focusTone);
  let optionIds = idsForTones(set, toneNums);
  // Degenerate set (shouldn't happen with our quartets) → fall back to full set.
  if (optionIds.length < 2) {
    optionIds = [...set.options];
  }
  let candidates = optionIds;
  if (prevTargetTone != null && optionIds.length > 1) {
    const without = optionIds.filter((id) => SYLLABLES[id]?.tone !== prevTargetTone);
    if (without.length) candidates = without;
  }
  const target = sample(candidates);
  return {
    target,
    options: shuffle([...optionIds]),
    kind: 'tone',
    base: set.id,
  };
}

// Neutral tone lives on the second syllable of pair words (妈妈, 爸爸…). Focus
// mode rotates among *-0 patterns so the ear hears light/unstressed endings in
// different first-tone frames — never a single stuck 妈妈 clip.
function buildNeutralToneTrial(optionCount, prev = null) {
  const pool = TONE_PAIRS.filter((w) => NEUTRAL_PAIR_PATTERNS.includes(w.pattern));
  if (!pool.length) return buildPairTrial(optionCount, prev);
  const prevWordId = prev && prev.kind === 'pair' ? prev.wordId : null;
  const prevPattern = prev && prev.kind === 'pair' ? prev.target : null;
  // Prefer a different pattern than last time when several are available.
  let candidates = pool;
  if (prevPattern && pool.some((w) => w.pattern !== prevPattern)) {
    candidates = pool.filter((w) => w.pattern !== prevPattern);
  }
  let word = sample(candidates);
  for (let i = 0; i < 6 && pool.length > 1 && word.id === prevWordId; i++) {
    word = sample(candidates);
  }
  return pairTrialFromWord(word, optionCount);
}

// One sound trial: a minimal pair (always 2 — it's a binary contrast). Carries
// `contrast` + `setId` so the ledger can attribute it to its initials/finals unit
// element (c:<setId>). `contrastFilter` ('initial'|'final') narrows the pool when
// the curriculum is biasing a specific sound unit.
// When a set has multiple `frames`, we rotate carrier syllables (e.g. d–t can be
// dà/tà, dī/tī, dū/tū…) so focus mode isn't the same two words every card.
export function buildSoundTrial(prevTarget = null, contrastFilter = null) {
  const filtered = contrastFilter ? SOUND_SETS.filter(s => s.contrast === contrastFilter) : SOUND_SETS;
  const pool = filtered.length ? filtered : SOUND_SETS;
  const set = sample(pool);
  return buildSoundTrialForSet(set, prevTarget);
}

// A sound trial forced onto a specific contrast set — focus mode.
// Prefer a frame that doesn't include the previous target so consecutive cards
// vary even when pinned to one contrast.
function buildSoundTrialForSet(set, prevTarget = null) {
  const frames = soundSetFrames(set);
  let pool = frames;
  if (prevTarget != null && frames.length > 1) {
    const without = frames.filter((f) => !f.includes(prevTarget));
    if (without.length) pool = without;
  }
  const frame = sample(pool.length ? pool : frames);
  const target = sample(frame);
  return {
    target,
    options: shuffle([...frame]),
    kind: 'sound',
    note: set.note,
    contrast: set.contrast,
    setId: set.id,
  };
}

// Build a pair trial from a chosen TONE_PAIRS word: target = its citation pattern,
// foils drawn from the other patterns (minus the target and its sandhi-equivalent),
// preferring foils that SHARE the first tone (a subtler discrimination) then padding
// from the rest. Options are pattern strings ('3-3'), labelled by contour, not
// pinyin — so no foil needs audio; only the one word plays (audioId 'pair-<id>').
function pairTrialFromWord(word, optionCount) {
  const target = word.pattern;
  const excluded = new Set([target]);
  if (EQUIV[target]) excluded.add(EQUIV[target]);
  const candidates = PAIR_PATTERNS.filter(p => !excluded.has(p));
  const sameFirst = shuffle(candidates.filter(p => firstToneOf(p) === firstToneOf(target)));
  const rest = shuffle(candidates.filter(p => firstToneOf(p) !== firstToneOf(target)));
  const need = Math.max(1, Math.min(optionCount, candidates.length + 1) - 1);
  const foils = [...sameFirst, ...rest].slice(0, need);
  return {
    kind: 'pair', wordId: word.id, audioId: 'pair-' + word.id,
    pinyin: word.pinyin, hanzi: word.hanzi, sandhi: !!word.sandhi,
    target, options: shuffle([target, ...foils]),
  };
}

// One tone-pair trial: pick a word (avoiding an immediate word repeat), then build
// its options. Exported + pure for testing.
export function buildPairTrial(optionCount, prev = null) {
  const prevWordId = prev && prev.kind === 'pair' ? prev.wordId : null;
  let word = sample(TONE_PAIRS);
  for (let i = 0; i < 6 && word.id === prevWordId; i++) word = sample(TONE_PAIRS);
  return pairTrialFromWord(word, optionCount);
}

// A pair trial forced onto a specific pattern — focus mode.
function buildPairTrialForPattern(optionCount, prev, pattern) {
  const pool = TONE_PAIRS.filter(w => w.pattern === pattern);
  if (pool.length === 0) return buildPairTrial(optionCount, prev);
  const prevWordId = prev && prev.kind === 'pair' ? prev.wordId : null;
  let word = sample(pool);
  for (let i = 0; i < 6 && pool.length > 1 && word.id === prevWordId; i++) word = sample(pool);
  return pairTrialFromWord(word, optionCount);
}

function prevToneMeta(prev) {
  if (!prev || prev.kind !== 'tone') return { base: null, tone: null };
  return {
    base: prev.base ?? null,
    tone: SYLLABLES[prev.target]?.tone ?? null,
  };
}

// The unbiased "free mix" (also the mastered mix): tones / pairs / sounds. Pairs
// are the LAST unit, so they're only ever included when `pairsActive` — during an
// earlier unit's bias the pair probability collapses into tones + sounds.
function freeMix(optionCount, prev, pairsActive) {
  const level3 = optionCount >= 3;
  let tone = level3 ? 0.45 : 0.40;
  let pair = level3 ? 0.25 : 0.20;
  let sound = level3 ? 0.30 : 0.40;
  if (!pairsActive) { const scale = 1 / (tone + sound); tone *= scale; sound *= scale; pair = 0; }
  const r = Math.random();
  if (r < pair) return buildPairTrial(optionCount, prev);
  if (r < pair + tone) {
    const { base, tone: prevT } = prevToneMeta(prev);
    return buildToneTrial(optionCount, base, { prevTargetTone: prevT });
  }
  return buildSoundTrial(prev?.kind === 'sound' ? prev?.target : null);
}

// A trial drawn from the active bias units (curriculum weighting): pick one of the
// biased unit kinds uniformly, then build that kind. Pairs only appear here once
// the 'pairs' unit is itself the active bias.
function biasedTrial(optionCount, prev, bias) {
  const unit = sample(bias);
  if (unit === 'initials') return buildSoundTrial(prev?.kind === 'sound' ? prev?.target : null, 'initial');
  if (unit === 'finals') return buildSoundTrial(prev?.kind === 'sound' ? prev?.target : null, 'final');
  if (unit === 'pairs') return buildPairTrial(optionCount, prev);
  const { base, tone: prevT } = prevToneMeta(prev);
  return buildToneTrial(optionCount, base, { prevTargetTone: prevT }); // 'tones' (and default)
}

// A trial that exercises one specific element (focus mode). Returns null for an
// unrecognised key so the caller can fall back to the normal mix.
//
// Tone focus is CONTRAST practice, not "hear this one contour forever":
// the focused tone is always among the options, but the spoken target rotates
// across the set (and bases rotate too). Neutral (tone:0) uses pair words whose
// second syllable is light/unstressed.
function buildFocusedTrial(optionCount, prev, focus) {
  if (typeof focus !== 'string') return null;
  if (focus.startsWith('tone:')) {
    const tone = Number(focus.slice(5));
    if (tone === 0) return buildNeutralToneTrial(optionCount, prev);
    if (tone >= 1 && tone <= 4) {
      const { base, tone: prevT } = prevToneMeta(prev);
      return buildToneTrial(optionCount, base, { focusTone: tone, prevTargetTone: prevT });
    }
    return null;
  }
  if (focus.startsWith('c:')) {
    const set = SOUND_SETS.find(s => s.id === focus.slice(2));
    return set ? buildSoundTrialForSet(set, prev?.kind === 'sound' ? prev?.target : null) : null;
  }
  if (focus.startsWith('pair:')) return buildPairTrialForPattern(optionCount, prev, focus.slice(5));
  return null;
}

// The single trial entry point. `bias` is the ledger's active-units array (or null
// once mastered); `focus` is an element key that pins ~80% of trials to it.
//   • focus set        → 80% focused element, 20% full free-mix (variety).
//   • bias set (array) → 70% from the biased units, 30% free-mix — and pair trials
//     stay EXCLUDED until the 'pairs' unit is the active bias (documented above).
//   • neither (mastered) → full free-mix that folds pairs in.
export function buildTrial(optionCount, prev = null, bias = null, focus = null) {
  if (focus) {
    if (Math.random() < 0.80) {
      const t = buildFocusedTrial(optionCount, prev, focus);
      if (t) return t;
    }
    return freeMix(optionCount, prev, true);
  }
  if (Array.isArray(bias) && bias.length) {
    const pairsActive = bias.includes('pairs');
    if (Math.random() < 0.70) return biasedTrial(optionCount, prev, bias);
    return freeMix(optionCount, prev, pairsActive);
  }
  return freeMix(optionCount, prev, true);
}

// A short human label for the current focus element, shown as a caption.
function focusLabel(focus) {
  if (typeof focus !== 'string') return null;
  if (focus.startsWith('tone:')) {
    const n = Number(focus.slice(5));
    if (n === 0) return 'neutral tone';
    const c = CONTOUR[n];
    return c ? `${c} tone` : null;
  }
  if (focus.startsWith('c:')) { const s = SOUND_SETS.find(x => x.id === focus.slice(2)); return s ? s.note : null; }
  if (focus.startsWith('pair:')) return `${patternArrows(focus.slice(5))} (${pairMarks(focus.slice(5))})`;
  return null;
}

/**
 * onExit — back to Today
 * onContinueStudy — after a round, hand off to Smart Mix (optional)
 * isDesktop, focus — as before
 */
export default function ToneGym({ onExit, onContinueStudy = null, isDesktop, focus = null }) {
  const { t, lang } = useUiLanguage();
  // Learner-known words win when a sound maps to several HSK words (read once
  // per mount; read-only — Tone Gym never writes the save from here).
  const isKnown = useMemo(() => {
    let srs = {};
    try { srs = loadGame()?.srsMap || {}; } catch { /* storage unavailable */ }
    return (id) => isStudied(srs[id]);
  }, []);
  const [level, setLevel] = useState(readLevel);         // 2 | 3 | 4 — chosen FOR the learner
  const levelRef = useRef(level); levelRef.current = level;

  // The element the session is currently pinned to (an element key like 'tone:2'
  // or 'c:bp', or null for the free/biased mix). Seeded from the `focus` prop
  // (an external deep-link, e.g. a Today milestone) but can also be set FROM
  // INSIDE the session by the in-drill Sound Map (`trainFocus`), so tapping
  // "Train" there refocuses the live round rather than exiting/re-entering.
  const [activeFocus, setActiveFocus] = useState(focus);
  // The in-drill Sound Map overlay — a self-contained popup over the live round,
  // not a navigation away from it.
  const [soundMapOpen, setSoundMapOpen] = useState(false);
  const activeFocusRef = useRef(activeFocus); activeFocusRef.current = activeFocus;

  // Keep the internal focus in step if the parent hands us a new `focus` prop
  // (a fresh external deep-link into the gym) — but not on the initial mount,
  // where activeFocus already seeds from it.
  const mountedRef = useRef(false);
  useEffect(() => {
    if (!mountedRef.current) { mountedRef.current = true; return; }
    setActiveFocus(focus);
  }, [focus]);

  // Build the next trial for the current mode: focus mode pins an element; else we
  // read the ledger's active-units bias fresh each time (a cheap localStorage read)
  // so the mix keeps pace as units are passed mid-session. Reads activeFocus via a
  // ref so a mid-round refocus takes effect on the very next trial.
  const makeTrial = useCallback((prev) => {
    const lvl = levelRef.current;
    const f = activeFocusRef.current;
    if (f) return buildTrial(lvl, prev, null, f);
    return buildTrial(lvl, prev, masterySummary().nextUnits, null);
  }, []);

  // Initial trial reads the persisted level (not levelRef, which mustn't be read
  // during render) but the same bias/focus logic as makeTrial.
  const [trial, setTrial] = useState(() => (
    focus ? buildTrial(readLevel(), null, null, focus)
      : buildTrial(readLevel(), null, masterySummary().nextUnits, null)
  ));
  const [picked, setPicked] = useState(null);            // option id/pattern | null
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [audioMissing, setAudioMissing] = useState(false);
  // Round length = the Smart Mix session length, read ONCE per round (not per
  // render) so a mid-round Settings change never resizes the round in flight.
  // Endless Mode (flash-screen toggle) ignores this cap for the sitting only.
  const [roundLen, setRoundLen] = useState(getSessionLength);
  const [endlessMode, setEndlessMode] = useState(false);
  const [finished, setFinished] = useState(false);       // round-complete screen
  const [finishNote, setFinishNote] = useState('');      // reassurance line, computed when the round finishes
  const [introDone, setIntroDone] = useState(false);      // shiny onboard curtain
  const roundEvent = useRef(null);                        // 'mastered' | unitId | null — best milestone hit this round
  const streaks = useRef({ correct: 0, wrong: 0 });
  const playedRef = useRef(false);
  // CardSwap handoff: swapKey advances on next; displayKey lags through leave.
  const [swapKey, setSwapKey] = useState(0);
  const [displayKey, setDisplayKey] = useState(0);
  const [cardPhase, setCardPhase] = useState('idle');
  const leaveSnapRef = useRef({ trial: null, picked: null });
  const transitioning = swapKey !== displayKey;
  const viewTrial = transitioning && leaveSnapRef.current.trial ? leaveSnapRef.current.trial : trial;
  const viewPicked = transitioning ? leaveSnapRef.current.picked : picked;
  // Trial counter (Study-style n/N): still on answered card while picked; next blank is total+1.
  // Endless: free-running count (no cap at roundLen).
  const trialNum = endlessMode
    ? Math.max(1, viewPicked ? score.total : score.total + 1)
    : Math.min(roundLen, Math.max(1, viewPicked ? score.total : score.total + 1));
  const progressPct = endlessMode
    ? (((trialNum - 1) % Math.max(1, roundLen)) + 1) / Math.max(1, roundLen) * 100
    : (trialNum / Math.max(1, roundLen)) * 100;
  const isPair = viewTrial.kind === 'pair';
  const focusCaption = activeFocus ? focusLabel(activeFocus) : null;

  // After answering, coach how to physically make the sound just tested: sound
  // trials → the mouth/tongue guide for that contrast; tone trials → the target
  // tone's pitch shape; pair trials → the pitch shape of each of the two tones.
  const guide = (() => {
    if (!viewPicked) return null;
    if (viewTrial.kind === 'sound') {
      const body = SOUND_GUIDES[viewTrial.setId];
      return body ? { heading: 'How to make these sounds', entries: [{ body }] } : null;
    }
    if (viewTrial.kind === 'tone') {
      const tone = SYLLABLES[viewTrial.target]?.tone;
      const body = TONE_GUIDES[tone];
      return body ? { heading: 'How this tone moves', entries: [{ label: CONTOUR[tone], body }] } : null;
    }
    if (isPair) {
      const entries = String(viewTrial.target).split('-')
        .map((t) => (TONE_GUIDES[t] ? { label: CONTOUR[t] ?? t, body: TONE_GUIDES[t] } : null))
        .filter(Boolean);
      return entries.length ? { heading: 'The melody, tone by tone', entries } : null;
    }
    return null;
  })();

  const play = useCallback(async (id, slow = false) => {
    const ok = await speakSyllable(id, { rate: slow ? 0.6 : 1, wait: false });
    // Only flag "not generated" when the recording is genuinely absent from the
    // manifest — a false return can also mean play() was blocked (autoplay policy
    // before the first tap), which is not a missing file.
    if (!ok) setAudioMissing(!(await hasSyllable(id)));
  }, []);

  // What plays for the "target": the whole-word recording for pair trials, else
  // the target syllable. Use the on-screen trial (display lag) so leave doesn't
  // re-play the incoming audio early.
  const playTarget = useCallback(
    (slow = false) => play(viewTrial.audioId ?? viewTrial.target, slow),
    [play, viewTrial],
  );

  // Auto-play once the trial is committed on screen (after CardSwap enter).
  useEffect(() => {
    if (!introDone || transitioning || finished) return undefined;
    playedRef.current = false;
    const t = setTimeout(() => {
      if (!playedRef.current) {
        playedRef.current = true;
        play(trial.audioId ?? trial.target);
      }
    }, CARD_AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [displayKey, trial, play, transitioning, finished, introDone]);

  // Advance to the next trial — or, once the round's worth of trials have been
  // answered (score.total is the count of answered trials this round, reset on a
  // new round), show the completion screen instead of building another trial.
  // Endless Mode never auto-finishes; leave via Back when you're done.
  const next = useCallback(() => {
    if (transitioning) return;
    if (!endlessMode && score.total >= roundLen) {
      // Freeze the reassurance line from the best milestone hit this round. Done
      // here (not in render) so the completion screen never reads a ref mid-render.
      const ev = roundEvent.current;
      setFinishNote(
        ev === 'mastered'
          ? "You've mastered every sound unit — it's all saved."
          : ev
            ? `You passed ${UNIT_LABEL[ev] || 'a new unit'} this round — saved to your Sound Map.`
            : 'Your progress is saved — every answer sharpens your ear.'
      );
      // One warm-up round is enough for Today to hand the primary CTA to Smart Mix.
      // Full round only — early exit must not tick path rows (see pathProgress).
      markToneWarmupDone();
      markPathStepDone('tone-gym');
      // Free gym or focused reinforce both count as the ear path step for the day.
      markPathStepDone('reinforce');
      markPathStepDone('sounds-today');
      setFinished(true);
      return;
    }
    leaveSnapRef.current = { trial, picked };
    setPicked(null);
    setTrial(t => makeTrial(t));
    setSwapKey(k => k + 1);
  }, [makeTrial, score.total, roundLen, endlessMode, trial, picked, transitioning]);

  // Start a fresh round: same focus/bias logic and the persisted adaptive level,
  // but reset score + streaks and re-read the (possibly changed) session length.
  // Endless is per-round from the flash only — a new round starts finite again.
  const newRound = useCallback(() => {
    setRoundLen(getSessionLength());
    setEndlessMode(false);
    setScore({ correct: 0, total: 0 });
    streaks.current = { correct: 0, wrong: 0 };
    roundEvent.current = null;
    setPicked(null);
    setAudioMissing(false);
    setFinishNote('');
    setFinished(false);
    const t = makeTrial(null);
    setTrial(t);
    leaveSnapRef.current = { trial: t, picked: null };
    // Fresh round from the complete screen — no leave fade of the results card.
    setSwapKey((k) => {
      const n = k + 1;
      setDisplayKey(n);
      return n;
    });
  }, [makeTrial]);

  const goSmartMix = useCallback(() => {
    markToneWarmupDone();
    // Round-complete Continue always reports completed so daily-session advance
    // and path ticks stay honest (early ‹ exit does not).
    if (onContinueStudy) onContinueStudy({ completed: true });
    else onExit?.({ completed: true });
  }, [onContinueStudy, onExit]);

  // Hand-off from the in-drill Sound Map: pin the LIVE session to the tapped
  // element and drop straight into a focused trial for it — no exit/re-enter, so
  // the round's score and streaks carry through untouched. Closes the overlay.
  const trainFocus = useCallback((key) => {
    if (!key) return;
    setActiveFocus(key);
    activeFocusRef.current = key;           // so the immediate build below sees it
    setPicked(null);
    setSoundMapOpen(false);
    setTrial(buildTrial(levelRef.current, null, null, key));
  }, []);

  const pick = (id) => {
    if (picked || transitioning) return;
    const correct = id === trial.target;
    setPicked(id);
    hapticTap();
    playGradeSfx(correct);
    try { incrementDailyWordCount(1); } catch { /* storage unavailable */ }
    setScore(s => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
    // Level credit. Tone Gym grades here rather than through Study's rate(), so it
    // has to record its own win or its tile would stay at level 1.
    if (correct) { try { recordBeltWin('tone-gym'); } catch { /* storage unavailable */ } }
    // Record against the phonetics ledger and fire a one-time Today entry when a
    // unit passes or the whole gym is mastered.
    try {
      const res = recordTrialResult(elementForTrial(trial), correct);
      // Legal-chart colors / Your-ear syllable row: drill outcomes only (not chart taps).
      try { recordSyllablesFromTrial(trial, correct); } catch { /* */ }
      // Pair trials are vocab-anchored — bridge into srsMap.phonetics.
      if (trial.kind === 'pair' && trial.wordId) {
        try { creditGymPhonetics(trial.wordId, correct); } catch { /* */ }
      }
      if (res && res.justMastered) { logToneGymMilestone({ mastered: true }); roundEvent.current = 'mastered'; }
      else if (res && res.justPassedUnit) { logToneGymMilestone({ unitId: res.justPassedUnit }); if (roundEvent.current !== 'mastered') roundEvent.current = res.justPassedUnit; }
    } catch { /* ledger/storage unavailable */ }
    // Adaptive difficulty: 4-in-a-row climbs a level; 2 misses ease back. We pick
    // the level so it always matches where the learner actually is.
    const st = streaks.current;
    if (correct) {
      st.correct += 1; st.wrong = 0;
      if (st.correct >= 4 && levelRef.current < 4) {
        st.correct = 0;
        setLevel(l => { const nl = Math.min(4, l + 1); writeLevel(nl); return nl; });
      }
    } else {
      st.wrong += 1; st.correct = 0;
      if (st.wrong >= 2 && levelRef.current > 2) {
        st.wrong = 0;
        setLevel(l => { const nl = Math.max(2, l - 1); writeLevel(nl); return nl; });
      }
    }
  };

  // Keyboard — matches the app-wide drill convention (see keyboard/shortcuts.js):
  // Q play · W slow · 1..N pick · Space/Enter next (after answering) · Esc exit.
  // Space is reserved for advance app-wide (never audio), so play lives on Q.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      // While the Sound Map overlay owns the screen it handles its own keys
      // (Esc closes it, in capture phase) — the gym stands down entirely so a
      // stray number/Q never grades or replays behind the popup.
      if (soundMapOpen || !introDone) return;
      if (e.key === 'Escape') { e.preventDefault(); onExit?.({ completed: finished }); return; }
      // On the completion screen Space/Enter start a new round; audio/pick keys are inert.
      if (finished) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goSmartMix(); }
        else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); newRound(); }
        return;
      }
      if (transitioning) return;
      if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); playTarget(); return; }
      if (e.key === 'w' || e.key === 'W') { e.preventDefault(); playTarget(true); return; }
      if (picked) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } return; }
      if (/^[1-9]$/.test(e.key)) {
        const i = e.key.charCodeAt(0) - 49;
        if (i < trial.options.length) { e.preventDefault(); pick(trial.options[i]); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const accuracy = score.total ? Math.round((score.correct / score.total) * 100) : 0;
  const optionCount = viewTrial.options.length;

  if (!introDone) {
    const drill = getDrill('tone-gym');
    const tint = drillSkillColor(drill) || 'var(--mn-skill-phonetics)';
    // Said once, up front: some option syllables are deliberately not words.
    const soundsNote = t('Some syllables are just sounds, not words.');
    const sub = focusCaption
      ? `Focus · ${focusCaption}. ${soundsNote}`
      : `${t(drill?.blurb || 'Train your ear: tones and tricky sound pairs')}. ${soundsNote}`;
    return (
      <div className="mn-discover-shell" style={{ '--mn-stage-tint': tint }}>
        <DrillIntroCurtain
          title={drill?.label || 'Tone gym'}
          sub={sub}
          tag="Drill"
          glyph={drill?.glyph || '耳'}
          tint={tint}
          dismiss="confirm"
          isDesktop={isDesktop}
          ariaLabel="Tone gym — tap or Space to start"
          allowEndless
          endless={endlessMode}
          onEndlessChange={setEndlessMode}
          onDone={() => setIntroDone(true)}
        />
      </div>
    );
  }

  return (
    <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': 'var(--mn-skill-phonetics)' }}>
      <SessionCrest
        onExit={() => onExit?.({ completed: finished })}
        exitLabel={t('Exit Tone gym')}
        current={finished && !endlessMode ? roundLen : trialNum}
        total={roundLen}
        endless={endlessMode}
        progress={finished && !endlessMode ? 1 : progressPct / 100}
        isDesktop={isDesktop}
        end={(
          <>
            <button onClick={() => setSoundMapOpen(true)} className="mn-pressable"
              aria-label={t('Open your Sound Map')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, background: 'transparent',
                color: 'var(--mn-skill-phonetics)', fontSize: 12, fontWeight: 600, padding: '4px 0',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 13 }}>声</span>
              <span>{t('Sound map')}</span>
            </button>
            {score.total > 0 && (
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)', fontSize: 12 }}>
                {accuracy}%
              </span>
            )}
          </>
        )}
      />

      {finished ? (
        <div className="mn-stage-card">
          <div className="mn-card-lg mn-enter" style={{ padding: isDesktop ? '34px 24px 28px' : '26px 18px 22px', width: '100%', maxWidth: 460, textAlign: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
              <div className="mn-hanzi" style={{ fontSize: 46, lineHeight: 1, color: 'var(--mn-skill-phonetics)' }} aria-hidden="true">听</div>
              <div>
                <div className="mn-title-2" style={{ color: 'var(--mn-skill-phonetics)', fontWeight: 700 }}>{t('Round complete')}</div>
                <div className="mn-caption" style={{ marginTop: 3 }}>{roundLen} trials · your ear, one round sharper</div>
              </div>
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                padding: '14px 26px', borderRadius: 16,
                background: 'color-mix(in oklab, var(--mn-skill-phonetics) 12%, var(--mn-surface-2))',
              }}>
                <div style={{ fontSize: 34, fontWeight: 700, color: 'var(--mn-text)', lineHeight: 1.1 }}>{score.correct}/{score.total}</div>
                <div className="mn-mono mn-caption" style={{ color: 'var(--mn-skill-phonetics)' }}>{accuracy}% accuracy</div>
              </div>
              <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 340, lineHeight: 1.5 }}>{finishNote}</div>
              {/* Primary: learn words next — new users need Smart Mix progress, not only ear loops. */}
              <button className="mn-cta" style={{ marginTop: 2, width: '100%' }} onClick={goSmartMix}>
                {t('Continue')}
              </button>
              <button
                type="button"
                className="mn-cta mn-cta-tonal"
                style={{ width: '100%' }}
                onClick={newRound}
              >
                {t('Another Tone gym round')}
              </button>
              <button
                type="button"
                className="mn-caption mn-pressable"
                onClick={() => onExit?.({ completed: true })}
                style={{
                  background: 'none', border: 'none', color: 'var(--mn-text-3)',
                  cursor: 'pointer', padding: 8,
                }}
              >
                {t('Back to Today')}
              </button>
            </div>
          </div>
        </div>
      ) : (
      <div className="mn-stage-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
        <CardSwap
          swapKey={swapKey}
          displayKey={displayKey}
          onCommitDisplay={setDisplayKey}
          onPhaseChange={setCardPhase}
          className="mn-card-swap-unit"
          style={{
            width: '100%', maxWidth: isDesktop ? 600 : 560,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}
        >
        {/* Same fixed panel as Study — top-anchored content, no mid-viewport canvas float. */}
        <div className="mn-drill-slot">
        <div className="mn-card-lg" style={{
          padding: isDesktop ? '44px 28px 32px' : '24px 18px 20px',
          width: '100%', maxWidth: isDesktop ? 520 : 480, textAlign: 'center',
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            <div style={{ width: '100%' }}>
              <DrillHeading
                label={t('Tone gym')}
                color="var(--mn-skill-phonetics)"
                note={isPair ? 'Listen, then tap the tone pattern you heard' : 'Listen, then tap the one you heard'}
              />
              {focusCaption && (
                <div className="mn-caption" style={{ marginTop: 6, color: 'var(--mn-skill-phonetics)', fontWeight: 600 }}>
                  Focus: {focusCaption}
                </div>
              )}
            </div>

            <button
              onClick={() => playTarget()}
              aria-label={t('Play sound')}
              style={{
                width: 108, height: 108, borderRadius: '50%',
                background: 'color-mix(in oklab, var(--mn-skill-phonetics) 14%, transparent)',
                color: 'var(--mn-skill-phonetics)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'transform 160ms ease',
              }}
              onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
              onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            >
              <SpeakerGlyph size={44} />
            </button>

            {audioMissing && (
              <div className="mn-caption" style={{ color: 'var(--mn-warn)', maxWidth: 340, lineHeight: 1.5 }}>
                Recordings aren't generated yet. Run <span className="mn-mono">scripts/generate-syllable-audio.mjs</span> with your XAI_API_KEY to bake them.
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
              {viewTrial.options.map((opt, i) => {
                const isTarget = opt === viewTrial.target;
                const showCorrect = !!viewPicked && isTarget;
                const showWrong = viewPicked === opt && !isTarget;
                const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
                const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                  : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                    : 'var(--mn-surface-2)';
                const syl = isPair ? null : SYLLABLES[opt];
                // Real word vs sound only, and which tile owns the revealed word.
                const rv = optionReveal(viewTrial, opt, viewPicked, { isKnown });
                const soundOnly = !isPair && rv.word && !rv.word.real;
                const wordLine = rv.showWord && rv.word.real ? rv.word : null;
                const gloss = wordLine ? shortGloss(wordLine.entry, lang) : '';
                const roleLabel = rv.role === 'heard' ? t('You heard') : rv.role === 'picked' ? t('Your pick') : null;
                // After answering, tap a sound/tone tile to replay it (Phonetics pattern).
                // Pair foils are silent contour labels — no per-option audio.
                const onOpt = () => {
                  if (!viewPicked) pick(opt);
                  else if (!isPair) play(opt);
                };
                const baseLabel = isPair ? `Tone pattern ${pairMarks(opt)}, ${patternArrows(opt)}` : (syl?.pinyin || opt);
                const ariaLabel = [
                  baseLabel,
                  soundOnly ? t('sound only') : null,
                  wordLine ? `${wordLine.hanzi}${gloss ? ` ${gloss}` : ''}` : null,
                  roleLabel,
                ].filter(Boolean).join(', ');
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={onOpt}
                    className={optFeedbackClass(showCorrect, showWrong)}
                    data-n={i + 1}
                    data-opt={opt}
                    data-word={soundOnly ? 'sound' : rv.word?.real ? 'real' : undefined}
                    aria-label={ariaLabel}
                    style={{
                      // wrap: the revealed word is its own full-width row, so the
                      // number chip + pinyin row never moves on reveal.
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap',
                      columnGap: 10, rowGap: 4,
                      padding: roleLabel ? '26px 16px 12px' : wordLine ? '16px 16px 12px' : '16px', borderRadius: 14, background: bg,
                      border: `2px solid ${border}`, color: 'var(--mn-text)',
                      transition: 'border-color 200ms ease, background 200ms ease',
                      cursor: 'pointer',
                    }}
                  >
                    {roleLabel && (
                      <span className="mn-tg-role" aria-hidden="true" style={{
                        position: 'absolute', top: 6, left: 12, fontSize: 12, fontWeight: 600, lineHeight: 1.2,
                        color: rv.role === 'heard' ? 'var(--mn-success)' : 'var(--mn-danger)',
                      }}>{roleLabel}</span>
                    )}
                    {isPair ? (
                        // Same contour marks as the Sounds map (→ ↗ ↺ ↘ ·), with the
                        // pinyin tone marks they stand for underneath ("à á").
                        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                          <span style={{
                            fontSize: 28, fontWeight: 600, letterSpacing: '0.12em', lineHeight: 1.2,
                          }}>
                            {patternArrows(opt)}
                          </span>
                          <span className="mn-mono" style={{ fontSize: 14, color: 'var(--mn-text-2)', letterSpacing: '0.12em' }}>
                            {pairMarks(opt)}
                          </span>
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                          <span className="mn-mono" style={{ fontSize: 22, fontWeight: 600 }}>{syl.pinyin}</span>
                          {viewPicked && viewTrial.kind === 'tone' && (
                            <span style={{
                              fontSize: 18, color: 'var(--mn-text-3)', letterSpacing: '0.06em',
                            }}>
                              {TONE_ARROW[syl.tone] != null ? toneMarkArrow(syl.tone) : CONTOUR[syl.tone]}
                            </span>
                          )}
                          {soundOnly && (
                            // Calm, always-on: knowing a tile is "just a sound" doesn't
                            // spoil which one was heard, and stops learners hunting
                            // for a meaning that doesn't exist.
                            <span className="mn-tg-sound-only" style={{
                              fontSize: 12, fontWeight: 500, lineHeight: 1.2, whiteSpace: 'nowrap',
                              padding: '3px 8px', borderRadius: 999,
                              border: '1px dashed color-mix(in oklab, var(--mn-text-3) 70%, transparent)',
                              color: 'var(--mn-text-3)',
                            }}>{t('sound only')}</span>
                          )}
                        </span>
                      )}
                    {wordLine && (
                        // The revealed word lives INSIDE its own tile — never a
                        // detached line the learner has to map back to an option.
                        <span className="mn-tg-word" style={{
                          flexBasis: '100%', display: 'flex', alignItems: 'baseline', justifyContent: 'center',
                          columnGap: 6, flexWrap: 'wrap', lineHeight: 1.3, color: 'var(--mn-text-2)',
                        }}>
                          <span className="mn-hanzi" style={{ fontSize: 18, color: 'var(--mn-text)' }}>{wordLine.hanzi}</span>
                          {isPair && <span className="mn-mono" style={{ fontSize: 14 }}>{wordLine.pinyin}</span>}
                          {gloss && <span style={{ fontSize: 14 }}>{isPair ? '· ' : ''}{gloss}</span>}
                        </span>
                      )}
                  </button>
                );
              })}
            </div>

            <RevealBlock show={!!viewPicked} style={{ width: '100%' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, width: '100%' }}>
                {isPair && viewTrial.sandhi && (
                  <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 360, lineHeight: 1.5 }}>
                    {patternArrows('3-3')} ({pairMarks('3-3')}) is spoken {patternArrows('3-3', { spoken: true })} ({pairMarks('3-3', { spoken: true })}) — two dipping tones in a row shift the first to rising.
                  </div>
                )}
                {viewTrial.kind === 'sound' && viewTrial.note && (
                  <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{viewTrial.note}</div>
                )}
                {guide && (
                  <div style={{
                    width: '100%', maxWidth: 400, padding: '12px 14px',
                    borderRadius: 12, background: 'var(--mn-surface-2)', textAlign: 'left',
                  }}>
                    <div className="mn-caption" style={{ color: 'var(--mn-skill-phonetics)', fontWeight: 600, marginBottom: 6 }}>
                      {guide.heading}
                    </div>
                    {guide.entries.map((e, i) => (
                      <div key={i} className="mn-caption" style={{ color: 'var(--mn-text-3)', lineHeight: 1.55, marginTop: i ? 8 : 0 }}>
                        {e.label && (
                          <span style={{ color: 'var(--mn-text-2)', fontWeight: 600, textTransform: 'capitalize' }}>{e.label}: </span>
                        )}
                        {e.body}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </RevealBlock>
            {viewPicked && <ContinueButton onClick={next} />}
          </div>
        </div>
        </div>

        {isDesktop && (
          <div
            className="mn-kbd-bar"
            style={{
              flex: '0 0 auto', flexDirection: 'column', alignItems: 'center',
              opacity: (cardPhase === 'hold') ? 0 : 1,
              transition: 'opacity 120ms ease',
            }}
            aria-hidden={cardPhase === 'hold' || cardPhase === 'leave' ? true : undefined}
          >
            <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
              <span><Kbd>Q</Kbd> play</span>
              <span><Kbd>W</Kbd> slow</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
              <span><Kbd>1</Kbd>{optionCount > 1 ? <>…<Kbd>{optionCount}</Kbd></> : null} pick</span>
              {viewPicked && <span><Kbd>Space</Kbd> next</span>}
              <span><Kbd>Esc</Kbd> exit</span>
            </div>
          </div>
        )}
        </CardSwap>
      </div>
      )}

      {isDesktop && finished && (
        <div style={{ flex: '0 0 auto', display: 'flex', justifyContent: 'center', gap: 18, padding: '14px 20px 0', fontSize: 12, color: 'var(--mn-text-3)', flexWrap: 'wrap' }}>
          <span><Kbd>Space</Kbd> Smart Mix</span>
          <span><Kbd>N</Kbd> new round</span>
          <span><Kbd>Esc</Kbd> exit</span>
        </div>
      )}

      <div className="mn-stage-tail" aria-hidden="true" />

      {soundMapOpen && (
        <SoundMapOverlay
          isDesktop={isDesktop}
          onClose={() => setSoundMapOpen(false)}
          onTrain={trainFocus}
        />
      )}
    </div>
  );
}

// The in-drill Sound Map: the full Library Sound Map presented as a popup ON TOP
// of the live round. Follows the app's sheet idiom (Settings/ConfirmDialog):
// scrim + card, centered on desktop / bottom-sheet on mobile, portalled to
// .mn-root so it escapes the stage's stacking/overflow, Esc (capture-phase, so it
// beats the gym's own Esc-exits handler) + backdrop-tap + a Close button all
// return to the drill. Tapping any tile calls onTrain, which refocuses
// the live round and closes this — the drill underneath never unmounts.
function SoundMapOverlay({ onClose, onTrain, isDesktop }) {
  const { t } = useUiLanguage();
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose?.(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const node = (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('Sound Map')}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.42)',
        backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: isDesktop ? 'center' : 'flex-end',
        justifyContent: 'center',
        zIndex: 80, animation: 'mn-fade-up 200ms ease-out',
        padding: isDesktop ? 24 : 0,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          background: 'var(--mn-surface)', width: '100%', maxWidth: 560,
          borderTopLeftRadius: isDesktop ? 22 : 28,
          borderTopRightRadius: isDesktop ? 22 : 28,
          borderBottomLeftRadius: isDesktop ? 22 : 0,
          borderBottomRightRadius: isDesktop ? 22 : 0,
          maxHeight: isDesktop ? '86dvh' : '90dvh',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
        }}
      >
        {/* Header — title + close, on a hairline so the scroll body reads apart */}
        <div style={{
          flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, padding: isDesktop ? '18px 22px 14px' : '10px 18px 12px',
          borderBottom: '0.5px solid var(--mn-divider)',
        }}>
          {!isDesktop && (
            <div aria-hidden="true" style={{
              position: 'absolute', left: '50%', top: 8, transform: 'translateX(-50%)',
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          )}
          <div style={{ marginTop: isDesktop ? 0 : 8 }}>
            <div className="mn-title-2" style={{ color: 'var(--mn-skill-phonetics)', fontWeight: 700 }}>{t('Sound Map')}</div>
            <div className="mn-caption" style={{ marginTop: 2 }}>Tap to hear · Train › to drill it here</div>
          </div>
          <button
            onClick={onClose}
            className="mn-pill mn-pressable"
            aria-label={t('Close Sound Map')}
            style={{ flex: '0 0 auto', background: 'var(--mn-surface-2)', marginTop: isDesktop ? 0 : 8 }}
          >{t('Done')}</button>
        </div>

        {/* Scroll body — the Sound Map itself, kept in the same idiom as Library */}
        <div className="mn-scroll" style={{ flex: '1 1 auto', overflowY: 'auto', padding: '14px 16px 20px' }}>
          <SoundMap onTrain={onTrain} isDesktop={isDesktop} />
        </div>
      </div>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}

function Kbd({ children }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 18, height: 18, padding: '0 4px', marginRight: 4, borderRadius: 4,
      // 14% to match Study's Kbd: the caps sit on the tinted `.mn-kbd-bar`
      // strip now, and at 10% they were near-invisible against it in light mode.
      background: 'color-mix(in oklab, var(--mn-text) 14%, transparent)',
      // 12px floor — these caps spell words, so the readability rule applies.
      fontFamily: 'var(--mn-font-mono)', fontSize: 12, color: 'var(--mn-text-2)',
    }}>{children}</kbd>
  );
}
