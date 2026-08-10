// ── Phonetics ledger: per-element ear-training proficiency ───────────────────
// Tone Gym is SRS-free, but we still want to know which phonetic ELEMENTS the
// learner has actually mastered — each tone, each consonant contrast, each final
// contrast, each tone-pair pattern — so that (a) the curriculum can bias trials
// toward the units still being learned, (b) a missed listening/phonetics word
// can be diagnosed down to a weak component and reinforced, and (c) a Sound Map
// of the inventory + progress can render alongside the Library.
//
// This is a small localStorage store, deliberately separate from the SRS. It
// follows notifications.js's defensive try/catch persistence style: storage may
// be unavailable, and the blob may be from an older/corrupt version — every read
// falls back to a fresh empty ledger rather than throwing.
//
// Element membership is derived DYNAMICALLY from the Tone Gym content
// (SOUND_SETS / PAIR_PATTERNS in constants/toneDrills.js), so new contrasts and
// patterns auto-enroll into their unit with no change here. We import the module
// namespace so the file still loads if a not-yet-added export (TONE_PAIRS /
// PAIR_PATTERNS) is missing.

import * as toneDrills from '../constants/toneDrills.js';
import { LEGAL_SYLLABLE_LIST } from '../constants/pinyinSyllables.js';
import { parseSyllable } from './pinyinTone.js';

const KEY = 'hanzi_phonetics_ledger';
const VERSION = 1;

// ── Tunable constants ────────────────────────────────────────────────────────
// An element passes at ≥5 of its last 6 trials; a unit passes when all of its
// elements pass; a pass is sticky (free practice can never un-master). Suggestions
// (reinforce prompts) are capped and deduped by element key.
export const WINDOW_EL = 6;   // rolling window length per element
export const PASS_EL = 5;     // correct-in-window needed to pass an element
export const SUGGEST_CAP = 5; // most-recent reinforce suggestions kept

const SOUND_SETS = Array.isArray(toneDrills.SOUND_SETS) ? toneDrills.SOUND_SETS : [];
const SYLLABLES = toneDrills.SYLLABLES && typeof toneDrills.SYLLABLES === 'object' ? toneDrills.SYLLABLES : {};

// Tone-pair patterns: prefer the explicit PAIR_PATTERNS export; else derive the
// distinct patterns from TONE_PAIRS; else empty until that content lands.
const PAIR_PATTERNS = (() => {
  if (Array.isArray(toneDrills.PAIR_PATTERNS)) return toneDrills.PAIR_PATTERNS.slice();
  if (Array.isArray(toneDrills.TONE_PAIRS)) {
    return [...new Set(toneDrills.TONE_PAIRS.map(p => p && p.pattern).filter(Boolean))];
  }
  return [];
})();

// ── Element keys & units ─────────────────────────────────────────────────────
// Element keys: `tone:1..4`, `c:<SOUND_SETS id>`, `pair:<pattern>`.
const TONE_ELEMENTS = ['tone:1', 'tone:2', 'tone:3', 'tone:4'];
const initialElements = () => SOUND_SETS.filter(s => s.contrast === 'initial').map(s => `c:${s.id}`);
const finalElements = () => SOUND_SETS.filter(s => s.contrast === 'final').map(s => `c:${s.id}`);
const pairElements = () => PAIR_PATTERNS.map(p => `pair:${p}`);

// Curriculum order: tones + initials are co-first, then finals, then pairs last.
// Membership is derived so added content auto-enrolls.
export const TONE_GYM_UNITS = [
  { id: 'tones', label: 'Tones', elements: TONE_ELEMENTS },
  { id: 'initials', label: 'Initials', elements: initialElements() },
  { id: 'finals', label: 'Finals', elements: finalElements() },
  { id: 'pairs', label: 'Pairs', elements: pairElements() },
];

const UNIT_BY_ID = Object.fromEntries(TONE_GYM_UNITS.map(u => [u.id, u]));

// Reverse index: element key → unit id (built once).
const UNIT_OF_ELEMENT = (() => {
  const m = {};
  for (const u of TONE_GYM_UNITS) for (const k of u.elements) m[k] = u.id;
  return m;
})();

// ── Persistence (defensive, per notifications.js) ────────────────────────────
function freshLedger() {
  return { version: VERSION, elements: {}, suggestions: [], syllables: {} };
}

function readLedger() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    if (!o || typeof o !== 'object' || o.version !== VERSION) return freshLedger();
    return {
      version: VERSION,
      elements: o.elements && typeof o.elements === 'object' && !Array.isArray(o.elements) ? o.elements : {},
      suggestions: Array.isArray(o.suggestions) ? o.suggestions : [],
      // Chart exploration map: { [base]: { heardAt, plays } }
      syllables: o.syllables && typeof o.syllables === 'object' && !Array.isArray(o.syllables) ? o.syllables : {},
    };
  } catch { return freshLedger(); }
}

function writeLedger(led) {
  try { localStorage.setItem(KEY, JSON.stringify(led)); } catch { /* storage unavailable */ }
}

// ── Element math ─────────────────────────────────────────────────────────────
function onesIn(window) {
  let n = 0;
  for (const v of window) n += v ? 1 : 0;
  return n;
}

// An element is passed once its passedAt stamp is set — sticky thereafter.
function elementPassed(el) {
  return !!(el && el.passedAt);
}

// A unit is passed when it has ≥1 element and every element has passed. An empty
// unit (e.g. pairs before its content lands) is never "passed".
function unitPassed(led, unitId) {
  const u = UNIT_BY_ID[unitId];
  if (!u || u.elements.length === 0) return false;
  return u.elements.every(k => elementPassed(led.elements[k]));
}

// ── Recording ────────────────────────────────────────────────────────────────
// Record one trial result against an element. Returns which unit (if any) just
// crossed into passed on this call, and whether the whole gym just reached
// mastery — so the caller can fire a one-time notification.
export function recordTrialResult(elementKey, correct) {
  if (!elementKey) return { justPassedUnit: null, justMastered: false };
  const led = readLedger();
  const unitId = UNIT_OF_ELEMENT[elementKey] || null;

  const wasUnitPassed = unitId ? unitPassed(led, unitId) : false;
  const wasMastered = allMasteredFrom(led);

  const el = led.elements[elementKey] || { window: [], passedAt: null };
  const window = Array.isArray(el.window) ? el.window.slice() : [];
  window.push(correct ? 1 : 0);
  while (window.length > WINDOW_EL) window.shift();
  const passedAt = el.passedAt || (onesIn(window) >= PASS_EL ? Date.now() : null);
  led.elements[elementKey] = { window, passedAt };

  const nowUnitPassed = unitId ? unitPassed(led, unitId) : false;
  const nowMastered = allMasteredFrom(led);

  writeLedger(led);

  // Surface ear progress on Today (milestones). Slim module — never notifications
  // / drillContentReady / Study (that graph white-screens Sounds on prod).
  try {
    import('./earMilestones.js').then((m) => {
      m.logEarMilestones?.(masterySummary());
    }).catch(() => {});
  } catch { /* */ }

  return {
    justPassedUnit: unitId && !wasUnitPassed && nowUnitPassed ? unitId : null,
    justMastered: !wasMastered && nowMastered,
  };
}

// ── Trial → unit/element mapping ─────────────────────────────────────────────
// Map a Tone Gym trial object to its ledger element + unit, so ToneGym can call
// one function and get back { unitId, elementKey } to feed recordTrialResult.
//   • kind 'tone'  → element `tone:<tone>`  (tone from trial.tone or the target
//                    syllable's SYLLABLES entry), unit 'tones'.
//   • kind 'sound' → element `c:<trial.setId>`, unit 'initials'|'finals' by
//                    trial.contrast.
//   • kind 'pair'  → element `pair:<trial.target>`, unit 'pairs'.
export function unitForTrial(trial) {
  if (!trial) return { unitId: null, elementKey: null };
  if (trial.kind === 'tone') {
    const tone = trial.tone != null ? trial.tone : (SYLLABLES[trial.target] && SYLLABLES[trial.target].tone);
    return { unitId: 'tones', elementKey: tone ? `tone:${tone}` : null };
  }
  if (trial.kind === 'sound') {
    return { unitId: trial.contrast === 'final' ? 'finals' : 'initials', elementKey: trial.setId ? `c:${trial.setId}` : null };
  }
  if (trial.kind === 'pair') {
    return { unitId: 'pairs', elementKey: trial.target ? `pair:${trial.target}` : null };
  }
  return { unitId: null, elementKey: null };
}

// Thin convenience: just the element key for a trial.
export function elementForTrial(trial) {
  return unitForTrial(trial).elementKey;
}

// ── Progress queries ─────────────────────────────────────────────────────────
export function unitProgress(unitId) {
  const led = readLedger();
  const u = UNIT_BY_ID[unitId];
  if (!u) return { passedElements: 0, totalElements: 0, passed: false };
  const passedElements = u.elements.filter(k => elementPassed(led.elements[k])).length;
  return { passedElements, totalElements: u.elements.length, passed: unitPassed(led, unitId) };
}

function allMasteredFrom(led) {
  return TONE_GYM_UNITS.every(u => unitPassed(led, u.id));
}

export function allMastered() {
  return allMasteredFrom(readLedger());
}

// The active bias set the curriculum should draw extra trials from, in order:
// [tones, initials] while either is unpassed → [finals] → [pairs] → null (all
// mastered). ToneGym reads this to weight its trial mix.
function nextUnitsFrom(led) {
  const passed = id => unitPassed(led, id);
  if (!passed('tones') || !passed('initials')) return ['tones', 'initials'];
  if (!passed('finals')) return ['finals'];
  if (!passed('pairs')) return ['pairs'];
  return null;
}

/** Sound Map elements only (tones / initials / finals / pairs) — not legal syllables. */
function elementProgressFrom(led) {
  let passed = 0;
  let total = 0;
  for (const u of TONE_GYM_UNITS) {
    for (const k of u.elements) {
      total += 1;
      if (elementPassed(led.elements[k])) passed += 1;
    }
  }
  return { passed, total: total || 1 };
}

export function masterySummary() {
  const led = readLedger();
  const passed = TONE_GYM_UNITS.filter(u => unitPassed(led, u.id)).length;
  const syl = syllableProgressFrom(led);
  const els = elementProgressFrom(led);
  return {
    passed,
    total: TONE_GYM_UNITS.length,
    // Fine-grained Sound Map progress (excludes the full legal-syllable chart).
    elementsPassed: els.passed,
    elementsTotal: els.total,
    nextUnits: nextUnitsFrom(led),
    mastered: allMasteredFrom(led),
    // Drill-earned syllable bases (Tone Gym), not chart taps.
    syllablesPassed: syl.passed,
    syllablesTotal: syl.total,
    // Back-compat aliases used by older call sites.
    syllablesHeard: syl.passed,
  };
}

// ── Legal-base status from real ear-training trials (not chart taps) ─────────
// Chart taps only play audio; they do NOT color tiles. Status comes from Tone
// Gym discrimination trials (same rolling window + sticky pass as elements).
// Self-report is intentionally unsupported.

function canonSyllableBase(base) {
  if (!base || typeof base !== 'string') return null;
  const key = base.toLowerCase().replace(/v/g, 'ü');
  const ascii = key.replace(/ü/g, 'v');
  return LEGAL_SYLLABLE_LIST.find((b) => b === key || b.replace(/ü/g, 'v') === ascii) || null;
}

/** Unique toneless bases present in Tone Gym SYLLABLES (the trainable set). */
export function toneGymBases() {
  const set = new Set();
  for (const s of Object.values(SYLLABLES)) {
    const c = canonSyllableBase(s?.base);
    if (c) set.add(c);
  }
  return [...set];
}

/** Normalize a ledger syllables entry; discard legacy tap-count blobs. */
function syllableEntry(e) {
  if (!e || typeof e !== 'object') return null;
  if (!Array.isArray(e.window)) return null; // old { heardAt, plays } ignored
  return e;
}

function syllableProgressFrom(led) {
  const map = led.syllables && typeof led.syllables === 'object' ? led.syllables : {};
  const trainable = toneGymBases();
  let passed = 0;
  for (const b of trainable) {
    const e = syllableEntry(map[b]);
    if (e && elementPassed(e)) passed++;
  }
  return { passed, total: trainable.length || 1 };
}

/**
 * Record one discrimination trial against a toneless base.
 * Same rules as element trials: WINDOW_EL window, PASS_EL to sticky-pass.
 */
export function recordSyllableTrial(base, correct) {
  const canon = canonSyllableBase(base);
  if (!canon) return false;
  const led = readLedger();
  if (!led.syllables || typeof led.syllables !== 'object') led.syllables = {};
  const prev = syllableEntry(led.syllables[canon]) || { window: [], passedAt: null };
  const window = Array.isArray(prev.window) ? prev.window.slice() : [];
  window.push(correct ? 1 : 0);
  while (window.length > WINDOW_EL) window.shift();
  const passedAt = prev.passedAt || (onesIn(window) >= PASS_EL ? Date.now() : null);
  led.syllables[canon] = { window, passedAt };
  writeLedger(led);
  return true;
}

/**
 * Bases credited from a Tone Gym trial (target audio only).
 * tone/sound → SYLLABLES[target].base; pair → each surface syllable in pinyin.
 */
export function basesForTrial(trial) {
  if (!trial) return [];
  if (trial.kind === 'pair') {
    const parts = String(trial.pinyin || '').split(/\s+/).filter(Boolean);
    const out = [];
    for (const p of parts) {
      // Strip tone marks → toneless base for legal-list match.
      const folded = String(p).toLowerCase()
        .replace(/[āáǎà]/g, 'a').replace(/[ēéěè]/g, 'e')
        .replace(/[īíǐì]/g, 'i').replace(/[ōóǒò]/g, 'o')
        .replace(/[ūúǔù]/g, 'u').replace(/[ǖǘǚǜüv]/g, 'ü')
        .replace(/[^a-zü]/g, '');
      const c = canonSyllableBase(folded);
      if (c && !out.includes(c)) out.push(c);
    }
    return out;
  }
  const s = SYLLABLES[trial.target];
  const c = s?.base ? canonSyllableBase(s.base) : null;
  return c ? [c] : [];
}

/** Attribute a Tone Gym answer to every base that trial tested. */
export function recordSyllablesFromTrial(trial, correct) {
  for (const b of basesForTrial(trial)) recordSyllableTrial(b, correct);
}

/**
 * unseen | heard | learning | weak | passed — same shape as elementStatus.
 * Only drill trials count; chart preview never changes this.
 */
function syllableStatusFromLedger(base, ledger) {
  const canon = canonSyllableBase(base);
  if (!canon) return 'unseen';
  const e = syllableEntry(ledger?.syllables?.[canon]);
  if (!e || !Array.isArray(e.window) || e.window.length === 0) {
    return e && e.passedAt ? 'passed' : 'unseen';
  }
  if (e.passedAt) return 'passed';
  const trials = e.window.length;
  if (trials >= 3 && onesIn(e.window) / trials < 0.6) return 'weak';
  if (onesIn(e.window) === 0) return 'heard';
  return 'learning';
}

export function syllableStatus(base) {
  return syllableStatusFromLedger(base, readLedger());
}

/** Read several syllable states from one ledger snapshot (for level summaries). */
export function syllableStatuses(bases) {
  const ledger = readLedger();
  const out = new Map();
  for (const base of bases || []) out.set(base, syllableStatusFromLedger(base, ledger));
  return out;
}

export function syllableProgress() {
  return syllableProgressFrom(readLedger());
}

/** @deprecated Chart taps no longer credit progress. No-op kept for safety. */
export function recordSyllableHeard() {
  return false;
}

// Per-element status for the Sound Map and diagnosis:
//   unseen   — never trialled
//   passed   — sticky mastered
//   weak     — ≥3 trials and <60% window accuracy (a reinforcement candidate)
//   heard    — played in a structured trial, but no correct discrimination yet
//   learning — at least one correct discrimination, not yet weak or passed
export function elementStatus(key) {
  const el = readLedger().elements[key];
  if (!el || !Array.isArray(el.window) || el.window.length === 0) return el && el.passedAt ? 'passed' : 'unseen';
  if (el.passedAt) return 'passed';
  const trials = el.window.length;
  if (trials >= 3 && onesIn(el.window) / trials < 0.6) return 'weak';
  if (onesIn(el.window) === 0) return 'heard';
  return 'learning';
}

// ── Reinforce suggestions ────────────────────────────────────────────────────
// A missed listening/phonetics word can record a suggestion to reinforce a weak
// element. Deduped by element key (newest wins) and capped. Home renders the
// list (takeSuggestions) and consumes one on tap (consumeSuggestion) — a
// deliberate read/consume split so rendering never mutates.
export function recordSuggestion(key, wordId) {
  if (!key) return;
  const led = readLedger();
  const kept = led.suggestions.filter(s => s.key !== key);
  kept.push({ key, wordId: wordId ?? null, at: Date.now() });
  led.suggestions = kept.slice(-SUGGEST_CAP);
  writeLedger(led);
}

// Read the current reinforce suggestions (newest last), without mutating.
export function takeSuggestions() {
  return readLedger().suggestions.slice();
}

// Remove one suggestion by key (called when the learner taps/acts on it).
export function consumeSuggestion(key) {
  const led = readLedger();
  const kept = led.suggestions.filter(s => s.key !== key);
  if (kept.length !== led.suggestions.length) {
    led.suggestions = kept;
    writeLedger(led);
  }
}

// ── Sound Map model ──────────────────────────────────────────────────────────
// The full phonetic inventory + the learner's status per element, grouped for
// the Sound Map view. Initials aggregate the c: contrasts that involve each
// initial (parsed from each set's option syllables). Finals and pairs are one
// tile per element.

// Consonant series, in the canonical teaching order.
const INITIAL_SERIES = [
  { series: 'b p m f', initials: ['b', 'p', 'm', 'f'] },
  { series: 'd t n l', initials: ['d', 't', 'n', 'l'] },
  { series: 'g k h', initials: ['g', 'k', 'h'] },
  { series: 'j q x', initials: ['j', 'q', 'x'] },
  { series: 'zh ch sh r', initials: ['zh', 'ch', 'sh', 'r'] },
  { series: 'z c s', initials: ['z', 'c', 's'] },
];

// The initials each contrast set involves (parsed from its option / frame syllables).
function setInitials(set) {
  const out = new Set();
  const frames = Array.isArray(set.frames) && set.frames.length
    ? set.frames
    : (set.options ? [set.options] : []);
  for (const id of frames.flat()) {
    const syl = SYLLABLES[id];
    if (!syl) continue;
    const { initial } = parseSyllable(syl.pinyin || syl.base || '');
    if (initial) out.add(initial);
  }
  return out;
}

// Combine a group of element statuses into one tile status: refresh beats
// learning beats heard; all-unheard stays unseen.
function aggregateStatus(statuses) {
  if (statuses.length === 0) return 'unseen';
  if (statuses.includes('weak')) return 'weak';
  if (statuses.includes('learning')) return 'learning';
  if (statuses.includes('heard')) return 'heard';
  if (statuses.every(s => s === 'unseen')) return 'unseen';
  if (statuses.every(s => s === 'passed')) return 'passed';
  return 'learning';
}

export function soundMapModel() {
  const led = readLedger();
  const statusOf = key => {
    const el = led.elements[key];
    if (el && el.passedAt) return 'passed';
    if (!el || !Array.isArray(el.window) || el.window.length === 0) return 'unseen';
    const trials = el.window.length;
    if (trials >= 3 && onesIn(el.window) / trials < 0.6) return 'weak';
    if (onesIn(el.window) === 0) return 'heard';
    return 'learning';
  };

  const tones = TONE_ELEMENTS.map(key => ({
    key,
    tone: Number(key.split(':')[1]),
    status: statusOf(key),
  }));

  const initialSets = SOUND_SETS.filter(s => s.contrast === 'initial');
  const initials = INITIAL_SERIES.map(group => ({
    series: group.series,
    tiles: group.initials.map(initial => {
      const contrasts = initialSets.filter(s => setInitials(s).has(initial));
      const keys = contrasts.map(s => `c:${s.id}`);
      return {
        initial,
        contrasts: keys,
        status: aggregateStatus(keys.map(statusOf)),
      };
    }),
  }));

  const finals = SOUND_SETS.filter(s => s.contrast === 'final').map(s => ({
    key: `c:${s.id}`,
    id: s.id,
    label: s.note,
    status: statusOf(`c:${s.id}`),
  }));

  const pairs = PAIR_PATTERNS.map(pattern => ({
    key: `pair:${pattern}`,
    pattern,
    status: statusOf(`pair:${pattern}`),
  }));

  return { tones, initials, finals, pairs };
}
