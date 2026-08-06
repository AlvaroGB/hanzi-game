// ── Character ledger: per-glyph learning / learned status ────────────────────
// The Characters tab is an inventory of HSK 1–3 glyphs ordered by real-world
// frequency. Status is hybrid:
//   • Manual marks (click-cycle) live in this localStorage store.
//   • When no manual mark exists, single-character vocab SRS derives a status
//     (seen → learning, mastered → learned). Compound-only glyphs never
//     auto-derive — knowing 中学生 ≠ knowing 中/学/生 as units.
//
// Deliberately separate from srsMap so bulk self-assessment never mutates SM-2.
// Pattern mirrors phoneticsLedger.js (defensive try/catch, versioned blob).

import { CHAR_LIST, CHAR_BY_GLYPH, CHAR_TOTAL } from '../constants/charFrequency.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { isStudied, isWordMastered, everStudied } from './data.js';
import RADICAL_DEFS, { getRadicalsForChar, getComponentsForChar } from '../constants/radicals.js';

export const CHAR_LEDGER_KEY = 'hanzi_char_ledger';
const VERSION = 1;

// unknown → exposed (seen, not trained) → learning → learned
export const STATUSES = ['unknown', 'exposed', 'learning', 'learned'];

function freshLedger() {
  return { version: VERSION, chars: {}, prefs: { filter: 'all', range: 'all' } };
}

/** Normalize a raw blob into a ledger shape (or null if unusable). */
export function normalizeCharLedger(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version != null && raw.version !== VERSION) return null;
  return {
    version: VERSION,
    chars: raw.chars && typeof raw.chars === 'object' && !Array.isArray(raw.chars) ? { ...raw.chars } : {},
    prefs: raw.prefs && typeof raw.prefs === 'object'
      ? { filter: 'all', range: 'all', ...raw.prefs }
      : { filter: 'all', range: 'all' },
  };
}

export function readLedger() {
  try {
    const o = JSON.parse(localStorage.getItem(CHAR_LEDGER_KEY));
    return normalizeCharLedger(o) || freshLedger();
  } catch {
    return freshLedger();
  }
}

/** Local-only write — does not touch the cloud save (avoids save loops). */
function writeLedgerLocalOnly(led) {
  try {
    localStorage.setItem(CHAR_LEDGER_KEY, JSON.stringify(led));
  } catch { /* storage unavailable */ }
}

// Debounced cloud push so marking 50 glyphs doesn't fire 50 Firestore writes.
let _cloudSyncTimer = null;
function scheduleCharLedgerCloudSync(led) {
  if (typeof window === 'undefined') return;
  try {
    if (_cloudSyncTimer) clearTimeout(_cloudSyncTimer);
  } catch { /* */ }
  _cloudSyncTimer = setTimeout(() => {
    _cloudSyncTimer = null;
    // Dynamic import avoids a static cycle (charLedger ↔ saveLoad).
    import('../utils/saveLoad.js').then(({ saveGame, readLocalSaveData }) => {
      try {
        const existing = readLocalSaveData() || {};
        saveGame(existing.srsMap || {}, undefined, undefined, {
          charLedger: normalizeCharLedger(led) || led,
        });
      } catch { /* ignore */ }
    }).catch(() => {});
  }, 500);
}

function writeLedger(led) {
  writeLedgerLocalOnly(led);
  scheduleCharLedgerCloudSync(led);
}

/**
 * Merge two character ledgers for cloud↔local sync.
 * Per glyph: higher status rank wins; ties prefer manual over drill; then newer updatedAt.
 * Pure — no I/O.
 */
export function mergeCharLedgers(a, b) {
  const A = normalizeCharLedger(a) || freshLedger();
  const B = normalizeCharLedger(b) || freshLedger();
  const out = {
    version: VERSION,
    chars: {},
    prefs: { ...A.prefs, ...B.prefs },
  };
  const keys = new Set([...Object.keys(A.chars), ...Object.keys(B.chars)]);
  for (const ch of keys) {
    const x = A.chars[ch];
    const y = B.chars[ch];
    if (!x) { out.chars[ch] = { ...y }; continue; }
    if (!y) { out.chars[ch] = { ...x }; continue; }
    const rx = STATUS_RANK[x.status] || 0;
    const ry = STATUS_RANK[y.status] || 0;
    if (rx !== ry) {
      out.chars[ch] = { ...(rx > ry ? x : y) };
      continue;
    }
    // Equal rank: prefer manual marks (learner override) over auto/drill.
    if (x.source === 'manual' && y.source !== 'manual') {
      out.chars[ch] = { ...x };
      continue;
    }
    if (y.source === 'manual' && x.source !== 'manual') {
      out.chars[ch] = { ...y };
      continue;
    }
    out.chars[ch] = { ...((Number(y.updatedAt) || 0) >= (Number(x.updatedAt) || 0) ? y : x) };
  }
  return out;
}

/**
 * Hydrate device localStorage from a cloud/local save blob's `charLedger`.
 * Merges with any existing device marks so neither side is clobbered.
 * Does not re-push to cloud (caller may save next).
 */
export function hydrateCharLedgerFromSave(saveOrLedger) {
  const incoming = normalizeCharLedger(saveOrLedger?.charLedger ?? saveOrLedger);
  if (!incoming || !Object.keys(incoming.chars).length) {
    // Still accept empty+prefs? Skip if no chars to avoid wiping.
    if (!incoming) return readLedger();
    // Empty cloud ledger: keep local.
    return readLedger();
  }
  const merged = mergeCharLedgers(readLedger(), incoming);
  writeLedgerLocalOnly(merged);
  return merged;
}

const SKILLS_SEEN = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

function cardSeen(card) {
  return !!card && typeof card === 'object'
    && SKILLS_SEEN.some((k) => (card[k]?.lastSeen || 0) > 0);
}

// ── SRS derivation (read-only) ───────────────────────────────────────────────
// Best status across any single-char vocab id for this glyph.
//   learned  — word mastered
//   learning — successful reps (studied)
//   exposed  — lastSeen only (teach card / tale / intro), no successful rep yet
//   unknown  — never met as a single-char card
function srsStatusForChar(char, srsMap) {
  const meta = CHAR_BY_GLYPH[char];
  if (!meta || !meta.singleIds?.length || !srsMap) return 'unknown';
  let best = 'unknown';
  for (const id of meta.singleIds) {
    const card = srsMap[id];
    if (!card) continue;
    if (isWordMastered(card)) return 'learned';
    if (isStudied(card) || everStudied(card)) best = 'learning';
    else if (cardSeen(card) && best === 'unknown') best = 'exposed';
  }
  return best;
}

/**
 * Effective status for a glyph.
 * Manual override wins; else best of live SRS + drill ledger + compound exposure.
 *
 * @param {string} char
 * @param {object} [srsMap]
 * @param {object} [led] optional pre-read ledger
 * @param {Set<string>|null} [exposedFromCompounds] chars seen only inside compounds
 * @returns {'unknown'|'exposed'|'learning'|'learned'}
 */
export function charStatus(char, srsMap = null, led = null, exposedFromCompounds = null) {
  return charStatusInfo(char, srsMap, led, exposedFromCompounds).status;
}

const STATUS_RANK = { unknown: 0, exposed: 1, learning: 2, learned: 3 };

/**
 * Status + provenance for UI copy.
 * Precedence: manual mark > best of (live single-char SRS, drill stamp, compound exposure).
 * @returns {{ status: string, source: string, hasStudyCard: boolean }}
 */
export function charStatusInfo(char, srsMap = null, led = null, exposedFromCompounds = null) {
  const L = led || readLedger();
  const meta = CHAR_BY_GLYPH[char];
  const hasStudyCard = !!(meta?.singleIds?.length);
  const entry = L.chars[char];
  if (entry && entry.source === 'manual' && STATUSES.includes(entry.status)) {
    return { status: entry.status, source: 'manual', hasStudyCard };
  }
  const single = srsStatusForChar(char, srsMap);
  let derived = single;
  let derivedSource = single === 'unknown' ? 'none' : 'srs';
  if (single === 'unknown' && exposedFromCompounds?.has(char)) {
    derived = 'exposed';
    derivedSource = 'compound';
  }
  const storedOk = entry
    && entry.source !== 'manual'
    && STATUSES.includes(entry.status)
    && entry.status !== 'unknown';
  const stored = storedOk ? entry.status : 'unknown';
  const dRank = STATUS_RANK[derived] || 0;
  const sRank = STATUS_RANK[stored] || 0;
  if (dRank === 0 && sRank === 0) {
    return { status: 'unknown', source: 'none', hasStudyCard };
  }
  if (dRank >= sRank) {
    return { status: derived, source: derivedSource, hasStudyCard };
  }
  return {
    status: stored,
    source: entry.source === 'drill' ? 'drill' : 'srs',
    hasStudyCard,
  };
}

/**
 * Chars that appear inside a multi-character word the learner has at least seen.
 * Used so 学 in 学生 can show orange "Exposed" before any single-char drill.
 */
export function buildCompoundExposureSet(srsMap) {
  const out = new Set();
  if (!srsMap) return out;
  for (const [id, card] of Object.entries(srsMap)) {
    if (!cardSeen(card) && !isStudied(card) && !everStudied(card)) continue;
    const w = VOCAB_BY_ID[id];
    if (!w?.hanzi) continue;
    const glyphs = [...w.hanzi].filter((c) => /[\u4e00-\u9fff]/.test(c));
    if (glyphs.length < 2) continue;
    for (const c of glyphs) {
      if (CHAR_BY_GLYPH[c]) out.add(c);
    }
  }
  return out;
}

/**
 * Promote a glyph from drill / study credit without clobbering a manual mark.
 * Only raises status (unknown → learning → learned); never demotes.
 * @returns {boolean} whether the ledger changed
 */
function promoteChar(led, char, targetStatus, source = 'drill') {
  if (!char || !CHAR_BY_GLYPH[char]) return false;
  if (!STATUSES.includes(targetStatus) || targetStatus === 'unknown') return false;
  const cur = led.chars[char];
  if (cur?.source === 'manual') return false; // learner override wins
  const curRank = STATUS_RANK[cur?.status] || 0;
  const nextRank = STATUS_RANK[targetStatus] || 0;
  if (nextRank <= curRank) return false;
  led.chars[char] = { status: targetStatus, source, updatedAt: Date.now() };
  return true;
}

/** Modes that explicitly train the glyph (always credit map status). */
export function isCharFocusedMode(mode = null) {
  return mode === 'writing'
    || mode === 'char-disc'
    || mode === 'lookalike-match'
    || mode === 'char-meaning'
    || mode === 'char-discover'
    || mode === 'char-pick'
    || mode === 'assemble-word'
    || mode === 'radical-quiz'
    || mode === 'radical-spot'
    || mode === 'component-build'
    || mode === 'look-alikes'
    || mode === 'notebook-copy';
}

/**
 * Which grades/skills may feed the Characters map.
 * - Writing skill + glyph-focused modes: always (including multi-char → learning).
 * - Recall / reading / listening / production: only when the headword is a single
 *   character (see creditCharsFromGrade) so meaning practice raises the map without
 *   over-inflating multi-char compounds.
 */
export function shouldCreditCharsFromGrade(skill, mode = null) {
  if (skill === 'writing' || isCharFocusedMode(mode)) return true;
  if (skill === 'recall' || skill === 'reading' || skill === 'listening' || skill === 'production') {
    return true; // multi-char gated in creditCharsFromGrade
  }
  return false;
}

/**
 * After a successful drill grade (Hard / Good / Easy), raise character-map status
 * for glyphs in the headword.
 *
 * Rules:
 *  - Single-char meaning + any skill success → at least `learning`; Good/Easy → `learned`
 *  - Multi-char + writing / glyph modes → each glyph at least `learning` (never jump to learned)
 *  - Multi-char + plain recall/reading → no auto-promote (compound exposure still marks orange)
 *
 * @param {string} hanzi  word.hanzi
 * @param {number} quality  SM-2 quality 0–5 (Hard=3, Good=4, Easy=5)
 * @param {{ skill?: string, mode?: string|null }} [opts]
 * @returns {number} glyphs newly promoted
 */
export function creditCharsFromGrade(hanzi, quality, { skill = 'writing', mode = null } = {}) {
  if (!hanzi || !Number.isFinite(quality) || quality < 3) return 0;

  const glyphs = [...String(hanzi)].filter((c) => CHAR_BY_GLYPH[c]);
  if (!glyphs.length) return 0;

  const hanziOnly = [...String(hanzi)].filter((c) => /[\u4e00-\u9fff]/.test(c));
  const singleCharWord = glyphs.length === 1 && hanziOnly.length === 1;
  const charFocused = skill === 'writing' || isCharFocusedMode(mode);

  // Multi-char non-glyph drills must not auto-paint the whole map green.
  if (!singleCharWord && !charFocused) return 0;
  if (!shouldCreditCharsFromGrade(skill, mode)) return 0;

  // Single-char: Good/Easy → learned; Hard → learning. Multi-char glyph drills → learning only.
  const target = (singleCharWord && quality >= 4) ? 'learned' : 'learning';

  const led = readLedger();
  let n = 0;
  for (const c of glyphs) {
    if (promoteChar(led, c, target, 'drill')) n += 1;
  }
  if (n) {
    writeLedger(led);
    noteCharMapProgress();
  }
  return n;
}

/** Fire milestones after map progress (manual or drill). Safe no-op if notifications unavailable. */
export function noteCharMapProgress() {
  try {
    // Dynamic import path kept sync-friendly: notifications is already a dep of the app shell.
    // eslint-disable-next-line global-require
    import('./notifications.js').then((m) => {
      try { m.logCharMilestones?.(charProgressCounts(null).learned); } catch { /* */ }
    }).catch(() => {});
  } catch { /* */ }
}

/**
 * Credit from a vocab id (used by rateWord).
 * @returns {number} glyphs promoted
 */
export function creditCharsFromVocabId(vocabId, quality, opts = {}) {
  const w = VOCAB_BY_ID[vocabId];
  if (!w?.hanzi) return 0;
  return creditCharsFromGrade(w.hanzi, quality, opts);
}

/**
 * Set a manual status. Pass 'unknown' to clear the manual override (SRS may
 * re-assert). Returns the effective status after the write.
 */
export function setCharStatus(char, status, { source = 'manual' } = {}) {
  if (!char || !CHAR_BY_GLYPH[char]) return 'unknown';
  const led = readLedger();
  if (status === 'unknown' || !STATUSES.includes(status)) {
    delete led.chars[char];
  } else {
    led.chars[char] = { status, source, updatedAt: Date.now() };
  }
  writeLedger(led);
  if (status === 'learning' || status === 'learned') noteCharMapProgress();
  return status === 'unknown' ? 'unknown' : status;
}

/** Cycle unknown/exposed → learning → learned → unknown (manual). */
export function cycleCharStatus(char, srsMap = null) {
  const cur = charStatus(char, srsMap);
  // Exposed is auto-derived; one tap starts deliberate "learning".
  const next = (cur === 'unknown' || cur === 'exposed')
    ? 'learning'
    : cur === 'learning'
      ? 'learned'
      : 'unknown';
  if (next === 'unknown') {
    setCharStatus(char, 'unknown');
    return charStatus(char, srsMap);
  }
  setCharStatus(char, next, { source: 'manual' });
  try {
    // Path checklist: need several manual marks today — not a single tap.
    import('./pathProgress.js').then((m) => m.recordCharPathMark?.()).catch(() => {});
  } catch { /* */ }
  try {
    import('./learnerTruth.js').then((m) => {
      m.creditManualCharWriting?.(char, { asLearned: next === 'learned' });
    }).catch(() => {});
  } catch { /* */ }
  return next;
}

/** Jump to learned (detail sheet / Study Next). Toggle off if already learned+manual. */
export function markCharLearned(char, srsMap = null) {
  const led = readLedger();
  const entry = led.chars[char];
  if (entry?.source === 'manual' && entry.status === 'learned') {
    setCharStatus(char, 'unknown');
    return charStatus(char, srsMap);
  }
  setCharStatus(char, 'learned', { source: 'manual' });
  try {
    import('./pathProgress.js').then((m) => m.recordCharPathMark?.()).catch(() => {});
  } catch { /* */ }
  try {
    import('./learnerTruth.js').then((m) => {
      m.creditManualCharWriting?.(char, { asLearned: true });
    }).catch(() => {});
  } catch { /* */ }
  return 'learned';
}

export function getCharPrefs() {
  return { ...readLedger().prefs };
}

export function setCharPrefs(partial) {
  const led = readLedger();
  led.prefs = { ...led.prefs, ...partial };
  writeLedger(led);
  return led.prefs;
}

/**
 * Counts by effective status across the full CHAR_LIST.
 */
export function charProgressCounts(srsMap = null) {
  const led = readLedger();
  const compounds = buildCompoundExposureSet(srsMap);
  let learning = 0;
  let learned = 0;
  let exposed = 0;
  let withSingle = 0;
  for (const item of CHAR_LIST) {
    if (item.singleIds?.length) withSingle += 1;
    const st = charStatus(item.char, srsMap, led, compounds);
    if (st === 'learned') learned += 1;
    else if (st === 'learning') learning += 1;
    else if (st === 'exposed') exposed += 1;
  }
  return {
    total: CHAR_TOTAL,
    learning,
    learned,
    exposed,
    unknown: CHAR_TOTAL - learning - learned - exposed,
    withSingle,
    tracked: learning + learned + exposed,
  };
}

/**
 * Build a status map for the whole list (one ledger read). Used by the grid.
 * @returns {Map<string, string>}
 */
export function buildStatusMap(srsMap = null) {
  const led = readLedger();
  const compounds = buildCompoundExposureSet(srsMap);
  const map = new Map();
  for (const item of CHAR_LIST) {
    map.set(item.char, charStatus(item.char, srsMap, led, compounds));
  }
  return map;
}

// Ultra-generic strokes / marks that often show up as IDS noise and rarely help
// a learner ("一" inside almost everything). Dropped when a more specific part
// is already listed; kept only as a last resort when they're the only parts.
const COMPONENT_NOISE = new Set(['一', '丨', '丶', '丿', '乙', '亅', '二']);

function filterComponentNoise(glyphs) {
  const list = [...glyphs].filter(Boolean);
  const meaningful = list.filter((g) => !COMPONENT_NOISE.has(g));
  return meaningful.length ? meaningful : list;
}

/**
 * Component glyphs for a character that also exist on our frequency map.
 * Prefers IDS-derived CHAR_COMPONENTS_OF; falls back to radical family heads
 * only when IDS has nothing usable. Strips pure-stroke noise when real parts
 * exist so "known parts" / detail don't drown in 一 / 二.
 */
export function mapComponentsOf(char) {
  if (!char) return [];
  const ids = new Set();
  for (const g of getComponentsForChar(char)) {
    if (g && g !== char && CHAR_BY_GLYPH[g]) ids.add(g);
  }
  let parts = filterComponentNoise(ids);
  if (parts.length === 0) {
    // Radical family heads only as a sparse fallback (not a full radical dump).
    const rads = new Set();
    for (const key of getRadicalsForChar(char)) {
      const def = RADICAL_DEFS[key];
      if (!def) continue;
      for (const g of [def.hz, def.form]) {
        if (g && g !== char && CHAR_BY_GLYPH[g]) rads.add(g);
      }
    }
    parts = filterComponentNoise(rads);
  }
  // Frequency order (common parts first), hard cap so sheets stay scannable.
  return parts
    .sort((a, b) => (CHAR_BY_GLYPH[a]?.rank || 9999) - (CHAR_BY_GLYPH[b]?.rank || 9999))
    .slice(0, 4);
}

/**
 * Structural components for the detail sheet: IDS-only (no radical-family dump),
 * noise-filtered, capped. Prefer this over mapComponentsOf for UI lists.
 */
export function detailComponentsOf(char) {
  if (!char) return [];
  const ids = new Set();
  for (const g of getComponentsForChar(char)) {
    if (g && g !== char && CHAR_BY_GLYPH[g]) ids.add(g);
  }
  return filterComponentNoise(ids)
    .sort((a, b) => (CHAR_BY_GLYPH[a]?.rank || 9999) - (CHAR_BY_GLYPH[b]?.rank || 9999))
    .slice(0, 4);
}

/**
 * Unknown char whose mapped components are all already *learned*.
 * Visual-only hint (does not change status filters / counts).
 */
export function isKnownPartsHint(char, statusMap) {
  if (!statusMap || (statusMap.get(char) || 'unknown') !== 'unknown') return false;
  const parts = mapComponentsOf(char);
  if (parts.length === 0) return false;
  return parts.every((p) => statusMap.get(p) === 'learned');
}

/** Set of chars that should render with the “known parts” lighter grey. */
export function buildKnownPartsHintSet(statusMap) {
  const out = new Set();
  if (!statusMap) return out;
  for (const item of CHAR_LIST) {
    if (isKnownPartsHint(item.char, statusMap)) out.add(item.char);
  }
  return out;
}

/**
 * First-open seed: write SRS-derived statuses as soft 'srs' entries for any
 * glyph that has progress, without clobbering existing manual marks.
 * Idempotent and safe to call often.
 */
export function seedCharLedgerFromSrs(srsMap) {
  if (!srsMap || typeof srsMap !== 'object') return 0;
  const led = readLedger();
  let wrote = 0;
  for (const item of CHAR_LIST) {
    if (!item.singleIds?.length) continue;
    if (led.chars[item.char]?.source === 'manual') continue;
    const derived = srsStatusForChar(item.char, srsMap);
    if (derived === 'unknown') {
      if (led.chars[item.char]?.source === 'srs') {
        delete led.chars[item.char];
        wrote += 1;
      }
      continue;
    }
    const prev = led.chars[item.char];
    if (prev && prev.source === 'srs' && prev.status === derived) continue;
    led.chars[item.char] = { status: derived, source: 'srs', updatedAt: Date.now() };
    wrote += 1;
  }
  if (wrote) writeLedger(led);
  return wrote;
}

/**
 * Meanings from our HSK 1–3 vocabulary bank that contain this character.
 * Never invents outside-bank glosses — only VOCAB_BY_ID entries.
 *
 * @param {string} char
 * @param {number} [limit=12]
 * @param {{ preferHsk?: number[] }} [opts]  if set, fill from these levels first
 *   (user's study bucket), then other HSK 1–3 entries in the bank.
 */
export function wordsContaining(char, limit = 12, opts = {}) {
  if (!char) return [];
  const prefer = new Set(
    (Array.isArray(opts.preferHsk) ? opts.preferHsk : [])
      .map(Number)
      .filter((n) => n >= 1 && n <= 3),
  );

  const hits = [];
  const seen = new Set();
  const push = (v) => {
    if (!v || seen.has(v.id)) return;
    if ((v.hsk ?? 0) < 1 || v.hsk > 3) return;
    if (!v.hanzi?.includes(char)) return;
    seen.add(v.id);
    hits.push(v);
  };

  // Single-char meaning entries first (studyable as the character itself)
  const meta = CHAR_BY_GLYPH[char];
  if (meta?.singleIds) {
    for (const id of meta.singleIds) push(VOCAB_BY_ID[id]);
  }

  // Then every other bank meaning containing the glyph
  for (const id of Object.keys(VOCAB_BY_ID)) {
    push(VOCAB_BY_ID[id]);
  }

  // Prefer learner's selected HSK levels, then lower HSK first, then shorter headwords
  hits.sort((a, b) => {
    const ap = prefer.size && prefer.has(a.hsk) ? 0 : 1;
    const bp = prefer.size && prefer.has(b.hsk) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    if (a.hsk !== b.hsk) return a.hsk - b.hsk;
    const al = [...(a.hanzi || '')].length;
    const bl = [...(b.hanzi || '')].length;
    if (al !== bl) return al - bl;
    return (a.id || '').localeCompare(b.id || '');
  });

  return hits.slice(0, limit);
}

export function rawLedgerForTests() {
  return readLedger();
}

export function clearCharLedgerForTests() {
  try { localStorage.removeItem(CHAR_LEDGER_KEY); } catch { /* */ }
}
