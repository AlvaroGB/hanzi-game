// ── Cloud-synced learning side stores ────────────────────────────────────────
// Everything that is "your progress" must ride the Firestore game save — not
// live only in device localStorage. Vocab SRS already does; charLedger was
// wired next; this module bags the remaining progress keys so saveGame embeds
// them, loadGame hydrates them, and mergeSaves unions them across devices.
//
// Preferences (theme, volume, session length, daily goal minutes, pinyin toggle)
// stay device-local on purpose. Home drill pins are NOT a preference here: they
// are the learner's chosen shelf and follow the account (pinnedDrills below).

// saveLoad.js imports this module, so this is a cycle — safe because nothing
// here calls into saveLoad at module-evaluation time, only inside functions
// that run long after both modules have initialised.
import { getScopedStorageKey } from './saveLoad.js';

const PATH_DONE_PREFIX = 'hanzi_path_done_';
const PATH_PROGRESS_PREFIX = 'hanzi_path_progress_';

// Simple JSON localStorage keys that store progress objects/arrays/scalars.
const JSON_KEYS = {
  phoneticsLedger: 'hanzi_phonetics_ledger',
  blooms: 'hanzi_blooms',
  belts: 'hanzi_belt_wins',
  modeMix: 'hanzi_mode_mix_meta',
  drillsAnnounced: 'hanzi_drills_announced',
  drillsPractised: 'hanzi_drills_practised',
  drillsNew: 'hanzi_drills_new',
  drillsDismissed: 'hanzi_drills_dismissed',
  notifLog: 'hanzi_notif_log',
  streakAnnounced: 'hanzi_streak_announced',
  hskAnnounced: 'hanzi_hsk_beaten_announced',
  welcomeAnnounced: 'hanzi_welcome_announced',
  talesRusty: 'hanzi_tales_rusty',
  talesUnlocked: 'hanzi_tales_unlocked',
  talesUnseen: 'hanzi_tales_unseen',
  talesCardDismissed: 'hanzi_tales_card_dismissed',
  talesRead: 'hanzi_tales_read',
  talesReadAt: 'hanzi_tales_read_at',
  grammarSrs: 'hanzi_samurai_grammar_srs',
  grammarSeen: 'hanzi_grammar_seen',
  errorPairs: 'hanzi_samurai_error_pairs',
  milestones: 'hanzi_milestones',
  studyActivity: 'hanziSamurai_studyActivity',
  dailyWords: 'hanziSamurai_daily_words',
  streak: 'hanziSamurai_streak',
  dailyMinutes: 'hanziSamurai_daily',
  // Home "Your drills" pins (the learner's chosen shelf). Stored as
  // { ids, updatedAt } and merged last-writer-wins — see mergePinnedDrills.
  pinnedDrills: 'hanzi_pinned_drills',
  // Numbers & time difficulty ramp counters (numberTimeProgress.js): flat number map, merged by per-key max.
  numberTime: 'hanzi_numtime_progress',
};

// streak.js stores these PER ACCOUNT (`<base>__<saveKey>`) and deletes the bare
// key on write. Reading only the bare name meant that after the very first
// updateStreak() the streak vanished from the cloud bag — so streaks never
// survived a reinstall or a second device. Read the ACTIVE account's scoped key
// first, then the bare name as a pre-scoping legacy fallback. Never scan for
// other accounts' scoped keys: that would upload one learner's stats into
// another's save.
// pinnedDrills is scoped too: two accounts on one device must never share (or
// cross-upload) each other's pinned shelf. The bare key is the pre-sync legacy
// copy and is still read as a fallback, then retired on the next write.
const SCOPED_JSON_FIELDS = new Set(['streak', 'dailyMinutes', 'studyActivity', 'dailyWords', 'pinnedDrills', 'numberTime']);

// ── Pinned drills ────────────────────────────────────────────────────────────
// An ordered list with removals, so a union across devices would resurrect
// drills the learner unpinned. Record format { ids: string[], updatedAt: ms };
// the legacy format is a bare string[] (treated as updatedAt 0, so any real
// toggle on any device beats it). Ids are only shape-checked here — drills.js
// filters them against the live catalogue on read.
export const PINNED_DRILLS_KEY = 'hanzi_pinned_drills';
const PINNED_DRILLS_CAP = 6; // HOME_DRILL_ROW in drills.js

export function normalizePinnedDrillsRecord(raw) {
  let ids;
  let updatedAt = 0;
  if (Array.isArray(raw)) {
    ids = raw;
  } else if (raw && typeof raw === 'object' && Array.isArray(raw.ids)) {
    ids = raw.ids;
    const t = Number(raw.updatedAt);
    updatedAt = Number.isFinite(t) && t > 0 ? t : 0;
  } else {
    return null;
  }
  const out = [];
  const seen = new Set();
  for (const id of ids) {
    if (typeof id !== 'string' || !id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= PINNED_DRILLS_CAP) break;
  }
  return { ids: out, updatedAt };
}

/** Last-writer-wins by updatedAt. Tie → `a` (local) unless it is empty. Pure. */
export function mergePinnedDrills(a, b) {
  const na = normalizePinnedDrillsRecord(a);
  const nb = normalizePinnedDrillsRecord(b);
  if (!na) return nb;
  if (!nb) return na;
  if (nb.updatedAt > na.updatedAt) return nb;
  if (na.updatedAt > nb.updatedAt) return na;
  return na.ids.length || !nb.ids.length ? na : nb;
}

/** Active account's pins: scoped key first, bare legacy key as fallback. */
export function readPinnedDrillsRecord() {
  const scoped = normalizePinnedDrillsRecord(readJsonKey(getScopedStorageKey(PINNED_DRILLS_KEY)));
  if (scoped) return scoped;
  return normalizePinnedDrillsRecord(readJsonKey(PINNED_DRILLS_KEY));
}

/** Write the active account's pins (stamped now) and retire the bare copy. */
export function writePinnedDrillsRecord(ids, { now = Date.now() } = {}) {
  const rec = normalizePinnedDrillsRecord({ ids: Array.isArray(ids) ? ids : [], updatedAt: now })
    || { ids: [], updatedAt: now };
  writeJsonKey(getScopedStorageKey(PINNED_DRILLS_KEY), rec);
  try { localStorage.removeItem(PINNED_DRILLS_KEY); } catch { /* */ }
  return rec;
}

const SCALAR_KEYS = {
  wordsStudied: 'hanzi_words_studied',
  talesLastUnlock: 'hanzi_tales_last_unlock',
};

function safeParse(raw, fallback = null) {
  if (raw == null || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function readJsonKey(key) {
  try {
    return safeParse(localStorage.getItem(key), null);
  } catch {
    return null;
  }
}

function writeJsonKey(key, value) {
  if (value == null) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* quota / private */ }
}

function writeScalarKey(key, value) {
  if (value == null || value === '') return;
  try {
    localStorage.setItem(key, String(value));
  } catch { /* */ }
}

/** Collect date-keyed path keys into a map. */
function collectPrefixed(prefix) {
  const out = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const date = k.slice(prefix.length);
      if (!date) continue;
      const v = readJsonKey(k);
      if (v != null) out[date] = v;
    }
  } catch { /* */ }
  return out;
}

function hydratePrefixed(prefix, map) {
  if (!map || typeof map !== 'object') return;
  for (const [date, value] of Object.entries(map)) {
    if (!date || value == null) continue;
    writeJsonKey(`${prefix}${date}`, value);
  }
}

/**
 * Snapshot every learning side-store from this device into one plain object
 * suitable for embedding on the game save as `sideProgress`.
 */
export function collectSideProgress() {
  const bag = {};
  for (const [field, key] of Object.entries(JSON_KEYS)) {
    const v = SCOPED_JSON_FIELDS.has(field)
      ? (readJsonKey(getScopedStorageKey(key)) ?? readJsonKey(key))
      : readJsonKey(key);
    if (v != null) bag[field] = v;
  }
  if (bag.pinnedDrills != null) {
    // Legacy bare array → { ids, updatedAt: 0 }; junk → dropped.
    const rec = normalizePinnedDrillsRecord(bag.pinnedDrills);
    if (rec) bag.pinnedDrills = rec;
    else delete bag.pinnedDrills;
  }
  for (const [field, key] of Object.entries(SCALAR_KEYS)) {
    try {
      const v = localStorage.getItem(key);
      if (v != null && v !== '') bag[field] = v;
    } catch { /* */ }
  }
  // Yun chat/events: prefer bare keys; also scoop any __scoped variant with max content.
  for (const base of ['hanzi_yun_chat_v1', 'hanzi_yun_events_v1']) {
    const field = base.includes('chat') ? 'yunChat' : 'yunEvents';
    let best = readJsonKey(base);
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(`${base}__`)) continue;
        const v = readJsonKey(k);
        if (v == null) continue;
        const score = Array.isArray(v) ? v.length : (typeof v === 'object' ? Object.keys(v).length : 0);
        const bestScore = Array.isArray(best) ? best.length : (best && typeof best === 'object' ? Object.keys(best).length : 0);
        if (score >= bestScore) best = v;
      }
    } catch { /* */ }
    if (best != null) bag[field] = best;
  }
  const pathDone = collectPrefixed(PATH_DONE_PREFIX);
  if (Object.keys(pathDone).length) bag.pathDone = pathDone;
  const pathProgress = collectPrefixed(PATH_PROGRESS_PREFIX);
  if (Object.keys(pathProgress).length) bag.pathProgress = pathProgress;
  // Never push a lie to Firestore — align daily counter to the heatmap day log.
  if (bag.studyActivity) {
    bag.studyActivity = sanitizeStudyActivity(bag.studyActivity);
  }
  if (bag.dailyWords) {
    bag.dailyWords = alignDailyWordsWithActivity(bag.dailyWords, bag.studyActivity);
  }
  return bag;
}

const MUSEUM_SIDE_FIELDS = [
  'blooms',
  'grammarSrs',
  'grammarSeen',
  'talesUnlocked',
  'talesUnseen',
  'talesCardDismissed',
  'talesRead',
  'talesReadAt',
  'talesLastUnlock',
  'wordsStudied',
];

/** Drop bags that paint Today as already-started (empty first-session accounts). */
export function stripMuseumFromSideProgress(bag) {
  if (!bag || typeof bag !== 'object') return bag;
  const next = { ...bag };
  for (const field of MUSEUM_SIDE_FIELDS) delete next[field];
  return next;
}

/**
 * Write a sideProgress bag into device localStorage (no cloud push).
 * Merges array/object fields with existing local where both exist.
 */
export function hydrateSideProgress(bag, { replace = false } = {}) {
  if (!bag || typeof bag !== 'object') return;
  // replace: don't re-collect local first (avoids double-merge). Still sanitize
  // dailyWords against activity after merge so cloud Dragon ranks don't land.
  const local = replace ? {} : collectSideProgress();
  const merged = mergeSideProgress(local, bag);
  if (merged.studyActivity) {
    merged.studyActivity = sanitizeStudyActivity(merged.studyActivity);
  }
  if (merged.dailyWords) {
    merged.dailyWords = alignDailyWordsWithActivity(merged.dailyWords, merged.studyActivity);
  }

  for (const [field, key] of Object.entries(JSON_KEYS)) {
    if (merged[field] == null) continue;
    if (SCOPED_JSON_FIELDS.has(field)) {
      // Land it where streak.js actually reads (the active account's scoped
      // key) and clear the stale bare copy, mirroring writeScopedJson.
      writeJsonKey(getScopedStorageKey(key), merged[field]);
      try { localStorage.removeItem(key); } catch { /* */ }
    } else {
      writeJsonKey(key, merged[field]);
    }
  }
  for (const [field, key] of Object.entries(SCALAR_KEYS)) {
    if (merged[field] != null) writeScalarKey(key, merged[field]);
  }
  if (merged.yunChat != null) writeJsonKey('hanzi_yun_chat_v1', merged.yunChat);
  if (merged.yunEvents != null) writeJsonKey('hanzi_yun_events_v1', merged.yunEvents);
  if (merged.pathDone) hydratePrefixed(PATH_DONE_PREFIX, merged.pathDone);
  if (merged.pathProgress) hydratePrefixed(PATH_PROGRESS_PREFIX, merged.pathProgress);

  // Belts/modeMix keep in-memory mirrors — drop so the next read reloads storage.
  try {
    import('../minimal/belts.js').then((m) => m.invalidateBeltWinsCache?.()).catch(() => {});
  } catch { /* */ }
  try {
    import('../minimal/modeMix.js').then((m) => m.invalidateModeMixCache?.()).catch(() => {});
  } catch { /* */ }
  try {
    import('../systems/ErrorPatternEngine.js').then((m) => m.invalidateErrorPairsCache?.()).catch(() => {});
  } catch { /* */ }
}

function isPlainObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function unionStringArrays(a, b, cap = 500) {
  const out = [];
  const seen = new Set();
  for (const x of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    const s = String(x);
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= cap) break;
  }
  return out;
}

function maxNumberMaps(a, b) {
  const out = { ...(isPlainObject(a) ? a : {}) };
  if (!isPlainObject(b)) return out;
  for (const [k, v] of Object.entries(b)) {
    const n = Number(v);
    const m = Number(out[k]);
    if (Number.isFinite(n)) out[k] = Number.isFinite(m) ? Math.max(m, n) : n;
    else if (out[k] == null) out[k] = v;
  }
  return out;
}

/**
 * Merge per-day word counters `{ date: 'YYYY-MM-DD', count: N }`.
 * Same calendar day → max count. Different days → keep the more recent day whole
 * (never Math.max counts across days onto a single date).
 */
function mergeDailyWords(a, b) {
  const normalize = (raw) => {
    if (!isPlainObject(raw)) return null;
    const date = raw.date != null && raw.date !== '' ? String(raw.date) : null;
    const count = Math.max(0, Math.floor(Number(raw.count) || 0));
    if (!date && count === 0) return null;
    return { date, count };
  };
  const na = normalize(a);
  const nb = normalize(b);
  if (!na && !nb) return null;
  if (!na) return nb;
  if (!nb) return na;
  if (na.date && nb.date && na.date === nb.date) {
    return { date: na.date, count: Math.max(na.count, nb.count) };
  }
  // Prefer the more recent YYYY-MM-DD; missing date loses.
  if (!na.date) return nb;
  if (!nb.date) return na;
  return nb.date >= na.date ? { ...nb } : { ...na };
}

/**
 * dailyWords must match studyActivity[date]. Activity is date-keyed and survives
 * merges correctly; dailyWords was historically corrupted by maxNumberMaps.
 * Align both ways: never above activity; catch up if activity is higher.
 * Absurd count with no activity row for that day → 0 (corrupt cloud bag).
 */
/** Mirrors streak.js — keep in sync if either changes. */
const MAX_PLAUSIBLE_DAILY_CARDS = 120;

export function alignDailyWordsWithActivity(dailyWords, studyActivity) {
  if (!isPlainObject(dailyWords)) return dailyWords;
  const date = dailyWords.date != null && dailyWords.date !== ''
    ? String(dailyWords.date)
    : null;
  let count = Math.max(0, Math.floor(Number(dailyWords.count) || 0));
  if (!date) return count > 0 ? { date: null, count: 0 } : dailyWords;

  const act = isPlainObject(studyActivity) ? studyActivity : {};
  const hasRow = Object.prototype.hasOwnProperty.call(act, date);
  let logged = hasRow ? Math.max(0, Math.floor(Number(act[date]) || 0)) : 0;
  // Poisoned activity day cell (lifetime total written onto today).
  if (logged > MAX_PLAUSIBLE_DAILY_CARDS) logged = 0;
  if (hasRow) {
    count = logged;
  } else if (count > 0) {
    // No per-day log for this date but a positive counter — almost always the
    // cross-day maxNumberMaps bug. Don't re-upload Dragon ranks.
    count = 0;
  }
  if (count > MAX_PLAUSIBLE_DAILY_CARDS) count = 0;
  return { date, count };
}

/**
 * Drop absurd spikes on a single heatmap day (same Dragon bug family).
 * Mutates a copy; returns cleaned map.
 */
export function sanitizeStudyActivity(studyActivity) {
  if (!isPlainObject(studyActivity)) return studyActivity;
  const out = { ...studyActivity };
  for (const [day, v] of Object.entries(out)) {
    const n = Math.max(0, Math.floor(Number(v) || 0));
    out[day] = n > MAX_PLAUSIBLE_DAILY_CARDS ? 0 : n;
  }
  return out;
}

/**
 * Merge GrammarSrs card maps. Prefer the richer SM-2 card (more reps), then the
 * sooner nextReview when reps tie — maxNumberMaps would corrupt nested cards.
 */
function mergeGrammarSrsMaps(a, b) {
  const out = { ...(isPlainObject(a) ? a : {}) };
  if (!isPlainObject(b)) return out;
  for (const [id, card] of Object.entries(b)) {
    if (!isPlainObject(card)) continue;
    const local = out[id];
    if (!isPlainObject(local)) {
      out[id] = { ...card };
      continue;
    }
    const lr = Number(local.repetitions) || 0;
    const rr = Number(card.repetitions) || 0;
    if (rr > lr) out[id] = { ...card };
    else if (rr < lr) continue;
    else {
      // Same reps: keep whichever was seen more recently / is further along.
      const lt = Number(local.lastSeen) || 0;
      const rt = Number(card.lastSeen) || 0;
      if (rt >= lt) out[id] = { ...card };
    }
  }
  return out;
}

function mergePhonetics(a, b) {
  if (!isPlainObject(a)) return isPlainObject(b) ? structuredCloneSafe(b) : null;
  if (!isPlainObject(b)) return structuredCloneSafe(a);
  const out = {
    version: 1,
    elements: {},
    suggestions: [],
    syllables: {},
  };
  const ek = new Set([
    ...Object.keys(a.elements || {}),
    ...Object.keys(b.elements || {}),
  ]);
  for (const k of ek) {
    const x = a.elements?.[k];
    const y = b.elements?.[k];
    if (!x) { out.elements[k] = { ...y }; continue; }
    if (!y) { out.elements[k] = { ...x }; continue; }
    // Sticky pass: any passedAt wins; else longer/more-correct window.
    const passedAt = x.passedAt || y.passedAt || null;
    const wx = Array.isArray(x.window) ? x.window : [];
    const wy = Array.isArray(y.window) ? y.window : [];
    // Prefer the window with more samples; if equal, prefer more correct.
    let window = wx;
    if (wy.length > wx.length) window = wy;
    else if (wy.length === wx.length) {
      const sx = wx.reduce((s, v) => s + (v ? 1 : 0), 0);
      const sy = wy.reduce((s, v) => s + (v ? 1 : 0), 0);
      if (sy > sx) window = wy;
    }
    out.elements[k] = { window: window.slice(-6), ...(passedAt ? { passedAt } : {}) };
  }
  // Suggestions: newest-last union by key
  const byKey = new Map();
  for (const s of [...(a.suggestions || []), ...(b.suggestions || [])]) {
    if (s?.key) byKey.set(s.key, s);
  }
  out.suggestions = [...byKey.values()].slice(-5);

  const mergeWindowEntry = (x, y) => {
    const xHasWindow = Array.isArray(x?.window);
    const yHasWindow = Array.isArray(y?.window);
    if (!xHasWindow && !yHasWindow) {
      const plays = Math.max(Number(x?.plays) || 0, Number(y?.plays) || 0);
      if (!plays) return null;
      return {
        plays,
        heardAt: Math.max(Number(x?.heardAt) || 0, Number(y?.heardAt) || 0) || Date.now(),
      };
    }
    if (!xHasWindow) return { ...y, window: y.window.slice(-6) };
    if (!yHasWindow) return { ...x, window: x.window.slice(-6) };
    const passedAt = x.passedAt || y.passedAt || null;
    const wx = x.window;
    const wy = y.window;
    let window = wx;
    if (wy.length > wx.length) window = wy;
    else if (wy.length === wx.length) {
      const sx = wx.reduce((s, v) => s + (v ? 1 : 0), 0);
      const sy = wy.reduce((s, v) => s + (v ? 1 : 0), 0);
      if (sy > sx) window = wy;
    }
    return { window: window.slice(-6), ...(passedAt ? { passedAt } : {}) };
  };

  const sk = new Set([
    ...Object.keys(a.syllables || {}),
    ...Object.keys(b.syllables || {}),
  ]);
  for (const k of sk) {
    const merged = mergeWindowEntry(a.syllables?.[k], b.syllables?.[k]);
    if (merged) out.syllables[k] = merged;
  }
  return out;
}

function mergeBlooms(a, b) {
  if (!isPlainObject(a)) return isPlainObject(b) ? structuredCloneSafe(b) : {};
  if (!isPlainObject(b)) return structuredCloneSafe(a);
  const out = { ...a };
  for (const [seedId, listB] of Object.entries(b)) {
    if (!Array.isArray(listB)) continue;
    const listA = Array.isArray(out[seedId]) ? out[seedId] : [];
    const byOpener = new Map();
    for (const entry of [...listA, ...listB]) {
      if (!entry?.steps?.[0]?.hanzi) continue;
      const opener = entry.steps[0].hanzi;
      const prev = byOpener.get(opener);
      if (!prev || (entry.steps?.length || 0) > (prev.steps?.length || 0)) {
        byOpener.set(opener, entry);
      } else if ((entry.steps?.length || 0) === (prev.steps?.length || 0)
        && (Number(entry.ts) || 0) > (Number(prev.ts) || 0)) {
        byOpener.set(opener, entry);
      }
    }
    out[seedId] = [...byOpener.values()]
      .sort((x, y) => (Number(y.ts) || 0) - (Number(x.ts) || 0))
      .slice(0, 8);
  }
  return out;
}

function mergeNotifLog(a, b) {
  const byKey = new Map();
  for (const e of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    if (!e?.key) continue;
    const prev = byKey.get(e.key);
    if (!prev || (Number(e.ts) || 0) >= (Number(prev.ts) || 0)) byKey.set(e.key, e);
  }
  return [...byKey.values()]
    .sort((x, y) => (Number(x.ts) || 0) - (Number(y.ts) || 0))
    .slice(-60);
}

function mergeDateStringMaps(a, b) {
  // pathDone: date → string[]
  const out = { ...(isPlainObject(a) ? a : {}) };
  if (!isPlainObject(b)) return out;
  for (const [date, list] of Object.entries(b)) {
    out[date] = unionStringArrays(out[date], list, 50);
  }
  return out;
}

function mergePathProgressMaps(a, b) {
  const out = { ...(isPlainObject(a) ? a : {}) };
  if (!isPlainObject(b)) return out;
  for (const [date, obj] of Object.entries(b)) {
    out[date] = maxNumberMaps(out[date], obj);
  }
  return out;
}

function structuredCloneSafe(v) {
  try {
    return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
  } catch {
    return v;
  }
}

function mergeStreak(a, b) {
  if (!isPlainObject(a)) return isPlainObject(b) ? { ...b } : null;
  if (!isPlainObject(b)) return { ...a };
  // Prefer higher streak count; if equal, later lastStudyDate.
  const ca = Number(a.count) || 0;
  const cb = Number(b.count) || 0;
  if (cb > ca) return { ...b };
  if (ca > cb) return { ...a };
  const da = String(a.lastStudyDate || '');
  const db = String(b.lastStudyDate || '');
  return db >= da ? { ...b } : { ...a };
}

/**
 * Union two sideProgress bags. Pure.
 */
export function mergeSideProgress(local, cloud) {
  const a = isPlainObject(local) ? local : {};
  const b = isPlainObject(cloud) ? cloud : {};
  const out = {};

  // Phonetics
  const ph = mergePhonetics(a.phoneticsLedger, b.phoneticsLedger);
  if (ph) out.phoneticsLedger = ph;

  // Blooms
  const bl = mergeBlooms(a.blooms, b.blooms);
  if (bl && Object.keys(bl).length) out.blooms = bl;

  // Belts / mode mix / maps of numbers: max
  if (a.belts || b.belts) out.belts = maxNumberMaps(a.belts, b.belts);
  if (a.modeMix || b.modeMix) {
    // Prefer richer object; shallow max numbers inside
    out.modeMix = { ...(isPlainObject(a.modeMix) ? a.modeMix : {}), ...(isPlainObject(b.modeMix) ? b.modeMix : {}) };
  }
  if (a.studyActivity || b.studyActivity) {
    out.studyActivity = sanitizeStudyActivity(
      maxNumberMaps(a.studyActivity, b.studyActivity),
    );
  }
  // dailyWords is { date, count } for ONE day — NOT a date→count map. maxNumberMaps
  // would take Math.max of counts across different dates and keep today's date,
  // instantly awarding Dragon (e.g. yesterday 50 + today 0 → { date: today, count: 50 }).
  if (a.dailyWords || b.dailyWords) {
    const dw = mergeDailyWords(a.dailyWords, b.dailyWords);
    if (dw) {
      out.dailyWords = alignDailyWordsWithActivity(
        dw,
        out.studyActivity || a.studyActivity || b.studyActivity,
      );
    }
  }
  if (a.grammarSrs || b.grammarSrs) out.grammarSrs = mergeGrammarSrsMaps(a.grammarSrs, b.grammarSrs);
  if (a.errorPairs || b.errorPairs) out.errorPairs = maxNumberMaps(a.errorPairs, b.errorPairs);
  // Numbers & time ramp: counters and pass flags only ever grow, so max never loses a richer record.
  if (a.numberTime || b.numberTime) out.numberTime = maxNumberMaps(a.numberTime, b.numberTime);
  if (a.milestones || b.milestones) out.milestones = { ...(a.milestones || {}), ...(b.milestones || {}) };
  if (a.talesRusty || b.talesRusty) out.talesRusty = { ...(a.talesRusty || {}), ...(b.talesRusty || {}) };
  if (a.talesReadAt || b.talesReadAt) out.talesReadAt = maxNumberMaps(a.talesReadAt, b.talesReadAt);

  // String arrays: union
  for (const field of [
    'drillsAnnounced', 'drillsPractised', 'drillsNew', 'drillsDismissed',
    'streakAnnounced', 'hskAnnounced', 'grammarSeen',
    'talesUnlocked', 'talesUnseen', 'talesCardDismissed', 'talesRead',
  ]) {
    if (a[field] || b[field]) out[field] = unionStringArrays(a[field], b[field]);
  }

  if (a.welcomeAnnounced || b.welcomeAnnounced) {
    out.welcomeAnnounced = a.welcomeAnnounced || b.welcomeAnnounced;
  }

  if (a.notifLog || b.notifLog) out.notifLog = mergeNotifLog(a.notifLog, b.notifLog);

  // Scalars: max number or prefer longer string
  const wa = parseInt(a.wordsStudied, 10);
  const wb = parseInt(b.wordsStudied, 10);
  if (Number.isFinite(wa) || Number.isFinite(wb)) {
    out.wordsStudied = String(Math.max(Number.isFinite(wa) ? wa : 0, Number.isFinite(wb) ? wb : 0));
  }
  const ta = Number(a.talesLastUnlock);
  const tb = Number(b.talesLastUnlock);
  if (Number.isFinite(ta) || Number.isFinite(tb)) {
    out.talesLastUnlock = String(Math.max(Number.isFinite(ta) ? ta : 0, Number.isFinite(tb) ? tb : 0));
  }

  const st = mergeStreak(a.streak, b.streak);
  if (st) out.streak = st;
  // Pins: last-writer-wins (an unpin must not be resurrected by a union).
  if (a.pinnedDrills != null || b.pinnedDrills != null) {
    const pins = mergePinnedDrills(a.pinnedDrills, b.pinnedDrills);
    if (pins) out.pinnedDrills = pins;
  }
  if (a.dailyMinutes || b.dailyMinutes) {
    // Prefer the day that matches; max minutes
    const da = isPlainObject(a.dailyMinutes) ? a.dailyMinutes : {};
    const db = isPlainObject(b.dailyMinutes) ? b.dailyMinutes : {};
    if (da.date && db.date && da.date === db.date) {
      out.dailyMinutes = { date: da.date, minutes: Math.max(Number(da.minutes) || 0, Number(db.minutes) || 0) };
    } else {
      // keep more recent date string
      const pick = String(db.date || '') >= String(da.date || '') ? db : da;
      out.dailyMinutes = { ...pick };
    }
  }

  if (a.pathDone || b.pathDone) out.pathDone = mergeDateStringMaps(a.pathDone, b.pathDone);
  if (a.pathProgress || b.pathProgress) out.pathProgress = mergePathProgressMaps(a.pathProgress, b.pathProgress);

  // Yun chat/events: prefer longer history
  for (const field of ['yunChat', 'yunEvents']) {
    const x = a[field];
    const y = b[field];
    if (x == null && y == null) continue;
    if (x == null) { out[field] = y; continue; }
    if (y == null) { out[field] = x; continue; }
    const sx = Array.isArray(x) ? x.length : (isPlainObject(x) ? Object.keys(x).length : 0);
    const sy = Array.isArray(y) ? y.length : (isPlainObject(y) ? Object.keys(y).length : 0);
    out[field] = sy >= sx ? y : x;
  }

  return out;
}

/** True if bag has any meaningful content. */
export function sideProgressHasData(bag) {
  if (!bag || typeof bag !== 'object') return false;
  return Object.keys(bag).length > 0;
}
