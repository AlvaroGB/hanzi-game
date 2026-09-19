// Data adapter for the minimal UI prototype.
// Reads the same save store as the main app — non-destructive.
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import {
  getStreak, getDailyWordProgress, getHeatmapData,
  incrementDailyWordCount,
  DAILY_WORD_GOAL_DEFAULT,
} from '../utils/streak.js';
import { updateSrsSkill, updateSrsSkillWithSiblings, applyExposureCredit, isStruggling, isMultiEntry, newMultiSrsEntry, isSkillCardDue } from '../utils/srs.js';
import { getDailyTier, DAILY_TIERS } from './dailyTiers.js';
import { VOCAB_BY_ID, ALL_VOCAB, HANZI_TO_IDS, HSK_TOTALS } from '../constants/vocabData.js';

// Re-export the live totals object (mutated when HSK 2/3 packs merge) so Home /
// Stats / beatenHskLevels always read the same denominators as VOCAB_BY_ID.
export { HSK_TOTALS };
import { detectProducedWords } from '../utils/teaHouseContext.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import { creditCharsFromVocabId } from './charLedger.js';
import { recordErrorPair } from '../systems/ErrorPatternEngine.js';
import {
  readMeaningOverrides,
  isProgressMastered,
  isProgressSeen,
  isProgressEverStudied,
  progressMeaningIds,
} from './meaningOverrides.js';
import {
  isMeaningLearned,
  isMeaningMastered,
  meaningReviewState,
  recordMeaningProof,
  learningStockStats,
  maxFreshForSession,
  nearLearnedScore,
  LEARNING_STOCK_ELEVATED,
  LEARNING_STOCK_OVERLOAD,
} from './knowledgeState.js';

export {
  learningStockStats,
  maxFreshForSession,
  nearLearnedScore,
  LEARNING_STOCK_ELEVATED,
  LEARNING_STOCK_OVERLOAD,
};

const GOAL_KEY = 'hanzi_daily_word_goal';

// ── Cumulative "items studied" ───────────────────────────────────────────────
// The progress axis the drill-unlock ladder rides on (see drills.js): drills
// unlock at milestones measured in DISTINCT STUDIED WORDS — words with at least
// one successful rep on any skill (see isStudied). This is the very same figure
// the Home/Library "Studied" stat shows, so the picker's "147/220 words studied"
// reads as a count the learner already recognises, not a 3×-larger reps tally.
//
// Stored on its own localStorage key as a strictly monotonic high-water mark. The
// live studied-word count can DROP — an SRS lapse resets a skill's repetitions to
// 0, and if that was a word's only studied skill the word stops counting — and if
// the number followed it down, a drill would re-lock after already firing its
// unlock notification (the "notification for a still-locked drill" bug). So on
// read we raise `stored` to the live count whenever that's higher (which also
// backfills existing users and seeds the mark) and otherwise return the stored
// mark, guaranteeing the count never decreases.
//
// The key is intentionally distinct from the retired reps-based
// `hanzi_items_studied` so existing users re-seed cleanly in the new (words) unit
// rather than inheriting a stale, ~3×-inflated reps figure.
const STUDIED_KEY = 'hanzi_words_studied';

// App scope is HSK 1–3 only — the very same filter the Library applies (see
// Library.jsx). A studied card for a word outside that range, or a stale id no
// longer in the dictionary, must NOT count, or the Today "Studied" number would
// exceed the meanings the Library can ever list and the two would disagree.
function inScope(id) {
  const w = VOCAB_BY_ID[id];
  return !!w && w.hsk >= 1 && w.hsk <= 3;
}

export function isStudiedInScope(id, card) {
  return inScope(id) && isStudied(card);
}

function studiedWordCount(srsMap) {
  let n = 0;
  if (!srsMap) return 0;
  for (const [id, card] of Object.entries(srsMap)) if (isStudiedInScope(id, card)) n += 1;
  return n;
}

export function getItemsStudied(srsMap) {
  let stored = 0;
  try { stored = parseInt(localStorage.getItem(STUDIED_KEY) || '0', 10) || 0; } catch { /* storage unavailable */ }
  const floor = studiedWordCount(srsMap);
  if (floor > stored) {
    try { localStorage.setItem(STUDIED_KEY, String(floor)); } catch { /* storage unavailable */ }
    return floor;
  }
  return stored;
}

export function getDailyGoal() {
  try {
    const v = parseInt(localStorage.getItem(GOAL_KEY) || '', 10);
    return Number.isFinite(v) && v > 0 ? v : DAILY_WORD_GOAL_DEFAULT;
  } catch { return DAILY_WORD_GOAL_DEFAULT; }
}

// ── Lifetime daily-rank records (best form + 龙 days) ────────────────────────
// Persisted on the save blob so cloud sync carries them. Updated whenever a
// session sees a higher daily-rank index or a first 龙 (Dragon) day of a date.
export function getRankRecords(save = null) {
  const s = save || loadGame() || {};
  const rec = s.rankRecords || {};
  return {
    bestIndex: Number.isFinite(rec.bestIndex) ? rec.bestIndex : -1,
    dragonDays: Number.isFinite(rec.dragonDays) ? rec.dragonDays : 0,
    lastDragonDate: typeof rec.lastDragonDate === 'string' ? rec.lastDragonDate : null,
  };
}

/** Local calendar date string YYYY-MM-DD (matches heatmap / dueTomorrow). */
function localDateStr(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Note that the learner has reached daily-rank `index` today.
 * Raises best-ever index; on a first Dragon of the calendar day, bumps dragonDays.
 * Returns the updated records object.
 */
export function noteRankProgress(index, now = Date.now()) {
  const idx = Number.isFinite(index) ? index : -1;
  if (idx < 0) return getRankRecords();
  const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
  const prev = getRankRecords(save);
  const next = { ...prev };
  let changed = false;
  if (idx > next.bestIndex) {
    next.bestIndex = idx;
    changed = true;
  }
  // 龙 is the last tier — count distinct calendar days that reached apex.
  if (idx >= DAILY_TIERS.length - 1) {
    const today = localDateStr(now);
    if (next.lastDragonDate !== today) {
      next.dragonDays = (next.dragonDays || 0) + 1;
      next.lastDragonDate = today;
      changed = true;
    }
  }
  if (changed) {
    saveGame(save.srsMap || {}, save.stats || defaultStats(), save.hskLevels, { rankRecords: next });
  }
  return next;
}

/**
 * Personal confusion hotspots from srsMap.confusedWith — bidirectional merge,
 * highest miss-count first. Used on Progress (Stats) for a remediation entry.
 */
export function topConfusedPairs(srsMap, limit = 6) {
  const counts = new Map(); // "idA|idB" (sorted) → total misses either way
  if (!srsMap) return [];
  for (const [id, entry] of Object.entries(srsMap)) {
    if (!entry?.confusedWith || !VOCAB_BY_ID[id]) continue;
    for (const [otherId, n] of Object.entries(entry.confusedWith)) {
      const count = Number(n) || 0;
      if (count <= 0 || !VOCAB_BY_ID[otherId]) continue;
      const a = id < otherId ? id : otherId;
      const b = id < otherId ? otherId : id;
      const key = `${a}|${b}`;
      counts.set(key, (counts.get(key) || 0) + count);
    }
  }
  return [...counts.entries()]
    .sort((x, y) => y[1] - x[1])
    .slice(0, Math.max(0, limit))
    .map(([key, count]) => {
      const [idA, idB] = key.split('|');
      const wordA = VOCAB_BY_ID[idA];
      const wordB = VOCAB_BY_ID[idB];
      return {
        idA, idB, count,
        wordA: { id: idA, hanzi: wordA.hanzi, pinyin: wordA.pinyin, english: wordA.english },
        wordB: { id: idB, hanzi: wordB.hanzi, pinyin: wordB.pinyin, english: wordB.english },
      };
    });
}

// Cards per Smart Mix / drill session. Discrete presets; default 12.
const SESSION_KEY = 'hanzi_session_length';
export const SESSION_LENGTHS = [8, 12, 20];
export const SESSION_LENGTH_DEFAULT = 12;

export function getSessionLength() {
  try {
    const v = parseInt(localStorage.getItem(SESSION_KEY) || '', 10);
    return SESSION_LENGTHS.includes(v) ? v : SESSION_LENGTH_DEFAULT;
  } catch { return SESSION_LENGTH_DEFAULT; }
}

export function setSessionLength(n) {
  try { localStorage.setItem(SESSION_KEY, String(n)); } catch {}
}

// Quality grade for SM-2 (see sm2UpdateTuned):
//   Again=1 → full lapse (reps 0, due now)
//   Hard=3  → "barely" — interval drops to 1 day, ease dips (NOT a lapse)
//   Good=4  → standard success
//   Easy=5  → success with faster ease growth
// Hard was previously mapped to 2, which hit quality < 3 and wiped mature cards.
export const RATING_QUALITY = { again: 1, hard: 3, good: 4, easy: 5 };

// Persist a single rating for one (word, skill) pair — writes through the same
// save store the main app uses so progress stays unified.
// `options` is forwarded straight to updateSrsSkill (e.g. { confusedWithId } so a
// wrong Look-alikes pick records the confused foil for the teacher analytics).
// Optional + defaulted so every existing caller stays unaffected.
// For reading / listening / phonetics, also fans the grade out to studied
// multi-meaning siblings (same hanzi, and same pinyin for sound skills) via
// updateSrsSkillWithSiblings — recall/production stay meaning-specific.
export function rateWord(vocabId, skill, ratingKey, options = {}) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality)) return;
  const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
  let srsMap = updateSrsSkillWithSiblings(
    save.srsMap || {}, vocabId, skill, quality, options, ALL_VOCAB, HANZI_TO_IDS,
  );
  // One assessed response earns at most one certification sample. Secondary
  // drill credit, sibling fan-out and soft pathways intentionally bypass this.
  // Writing/phonetics remain valuable SRS tracks but do not certify a meaning.
  if (['recall', 'reading', 'listening', 'production'].includes(skill) && srsMap[vocabId]) {
    srsMap = {
      ...srsMap,
      [vocabId]: recordMeaningProof(srsMap[vocabId], skill, quality),
    };
  }
  const stats = save.stats || defaultStats();
  saveGame(srsMap, stats, save.hskLevels);
  // Wrong MC foil → ErrorPatternEngine (sideProgress.errorPairs / guest localStorage).
  if (options.confusedWithId && quality < 3) {
    try { recordErrorPair(vocabId, options.confusedWithId); } catch { /* */ }
  }
  // Daily progress + heatmap: a graded card counts as study effort, even when
  // the SRS grade is a miss. Mastery still comes from quality; the daily rank is
  // the "cards finished today" meter the Home UI promises.
  incrementDailyWordCount(1);
  // The drill-unlock ladder (see drills.js) rides on DISTINCT studied words, not
  // a per-grade tally, so there's nothing to bump here: getItemsStudied derives
  // the count straight from the SRS map (a word newly crossing into "studied"
  // raises it; re-grading an already-studied word doesn't).
  if (quality >= 3) {
    // Character map: writing / character-focused drills raise glyph status only
    // on successful evidence so misses never promote glyph knowledge.
    try {
      creditCharsFromVocabId(vocabId, quality, { skill, mode: options.mode || null });
    } catch { /* ledger/storage unavailable — non-fatal */ }
  }
}

// Shared "seen" stamp for one entry on one skill track. Pure: takes an existing
// entry (or undefined) and returns a NEW entry with lastSeen set on `skill` and the
// top-level lastSeen rollup recomputed (phonetics intentionally excluded — mirrors
// updateSrsSkill's rollup at the lines this comment used to reference). Never touches
// repetitions / easeFactor. `introduced:true` is stamped only when the caller is the
// study teach-card path (so the first-encounter teach card fires correctly); tale
// reading passes it false. Keeping this one helper means markSeen and
// markTaleStorySeen can never drift on how a "seen" stamp is shaped.
function stampSeen(existing, skill, now, { introduced = false } = {}) {
  const base = isMultiEntry(existing) ? existing : newMultiSrsEntry();
  const entry = { ...base, [skill]: { ...base[skill], lastSeen: now } };
  entry.lastSeen = Math.max(
    entry.recall.lastSeen, entry.reading.lastSeen, entry.listening.lastSeen,
    entry.production.lastSeen, entry.writing.lastSeen,
  );
  if (introduced) entry.introduced = true;
  return entry;
}

// Mark a word as SEEN (introduced) the moment it's presented in STUDY — WITHOUT
// grading it. Stamps lastSeen on the given skill track so the word lands in the
// Library immediately (isSeen in Library.jsx keys off lastSeen, not repetitions),
// even if the learner never rates it or exits the session mid-card. Never touches
// repetitions / easeFactor, so an introduced-but-ungraded word reads as "seen" not
// "passed", and its first real grade still schedules from a clean slate. Also stamps
// `introduced:true` — this is the study teach-card path, so the word is now taught
// and won't re-trigger the first-encounter teach card. Idempotent: a word already
// seen on this skill is left untouched, so re-presentation never churns the review
// schedule or the daily counters (those ride on rateWord only).
export function markSeen(vocabId, skill = 'recall') {
  if (!vocabId) return;
  const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
  const existing = save.srsMap[vocabId];
  // Re-stamp if either signal is missing: lastSeen (Library) OR introduced (teach
  // gate) — a tale-seen word has lastSeen but not introduced, and study must set it.
  if (isMultiEntry(existing) && (existing[skill]?.lastSeen || 0) > 0 && existing.introduced === true) return;
  const entry = stampSeen(existing, skill, Date.now(), { introduced: true });
  const srsMap = { ...save.srsMap, [vocabId]: entry };
  saveGame(srsMap, save.stats || defaultStats(), save.hskLevels);
}

/**
 * Preemptive “I know this meaning” from the Meanings shelf (Characters-style).
 * Lands on the shelf as Seen + skips the teach card; does not grade SRS.
 */
export function markKnownMeaning(vocabId) {
  markSeen(vocabId, 'recall');
}

/**
 * Soft-known only: discovered via markKnown / tale exposure, never a successful
 * study rep. Safe to clear back to Not yet (Characters-style cycle undo).
 */
export function isSoftKnownMeaning(card) {
  if (!isWordSeen(card)) return false;
  if (card.everCorrect === true) return false;
  // Skill keys mirrored from SKILLS — avoid forward-ref; cycle runs after load.
  for (const s of ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']) {
    if ((card[s]?.repetitions || 0) > 0) return false;
  }
  return true;
}

/**
 * Undo markKnownMeaning (and soft tale exposure) — returns true if cleared.
 * Never touches cards with real study history.
 */
export function clearKnownMeaning(vocabId) {
  if (!vocabId) return false;
  const save = loadGame();
  if (!save?.srsMap) return false;
  const existing = save.srsMap[vocabId];
  if (!isSoftKnownMeaning(existing)) return false;
  const next = { ...save.srsMap };
  delete next[vocabId];
  saveGame(next, save.stats, save.hskLevels, { replaceSrsMap: true });
  return true;
}

/**
 * Soft-only SRS cycle (Seen ↔ Not yet). Meanings shelf right-click uses
 * cycleMeaningOverride in meaningOverrides.js so Learning / Mastered never
 * mutate SM-2.
 * @returns {'seen'|'cleared'|null}
 */
export function cycleMeaningStatus(vocabId) {
  if (!vocabId) return null;
  const save = loadGame();
  const card = save?.srsMap?.[vocabId];
  if (!isWordSeen(card)) {
    markKnownMeaning(vocabId);
    return 'seen';
  }
  if (isSoftKnownMeaning(card)) {
    clearKnownMeaning(vocabId);
    return 'cleared';
  }
  return null;
}

/**
 * Soft discovery timestamp (max meaning-skill lastSeen). 0 if never.
 */
function softKnownSeenAt(card) {
  if (!card) return 0;
  let max = 0;
  for (const s of ['recall', 'reading', 'listening', 'production', 'phonetics']) {
    const ls = card[s]?.lastSeen || 0;
    if (ls > max) max = ls;
  }
  return max;
}

/**
 * Remove accidental Meanings "I know this" / Not-yet tap marks.
 * Only touches soft-known entries (no everCorrect, no reps) that were stamped
 * as introduced (markKnownMeaning / teach mount) — never tale-only soft, never
 * graded study. Optional `sinceMs` limits to recent stamps (default: last 48h).
 * Returns { removed, ids }.
 */
export function scrubSoftKnownMeanings({ sinceMs } = {}) {
  const cutoff = sinceMs == null ? Date.now() - 48 * 3600 * 1000 : sinceMs;
  const save = loadGame();
  if (!save?.srsMap) return { removed: 0, ids: [] };
  const next = { ...save.srsMap };
  const ids = [];
  for (const [id, card] of Object.entries(next)) {
    if (!isSoftKnownMeaning(card)) continue;
    // markKnownMeaning / markSeen teach path set introduced; tale exposure does not.
    if (card.introduced !== true) continue;
    const at = softKnownSeenAt(card);
    if (cutoff > 0 && at < cutoff) continue;
    delete next[id];
    ids.push(id);
  }
  if (ids.length === 0) return { removed: 0, ids: [] };
  saveGame(next, save.stats, save.hskLevels, { replaceSrsMap: true });
  return { removed: ids.length, ids };
}

/**
 * Diagnostic breakdown of discovered meanings — used to explain sudden jumps
 * after Not-yet browse / mark-known testing.
 */
export function discoveredBreakdown(srsMap = loadGame()?.srsMap) {
  const out = {
    discovered: 0,
    softKnown: 0,
    softIntroduced: 0, // markKnown / teach mount (no reps)
    softTale: 0,       // lastSeen, not introduced
    studiedEver: 0,
    writingOnlyStubs: 0,
  };
  if (!srsMap) return out;
  for (const [id, card] of Object.entries(srsMap)) {
    if (!inScope(id)) continue;
    if (isCharMapOnlyDiscovery(card)) {
      out.writingOnlyStubs += 1;
      continue;
    }
    if (!isWordSeen(card)) continue;
    out.discovered += 1;
    if (everStudied(card)) out.studiedEver += 1;
    if (isSoftKnownMeaning(card)) {
      out.softKnown += 1;
      if (card.introduced === true) out.softIntroduced += 1;
      else out.softTale += 1;
    }
  }
  return out;
}

// Mark every vocab word in a finished tale as SEEN — batched and sense-aware.
// Reading a story is genuine exposure, so each word the learner read should land in
// the Library (lastSeen>0). But it is NOT study: words are marked seen WITHOUT being
// taught (no `introduced` flag), so a tale-seen word still gets its gentle teach
// card on its first DRILL appearance.
//
// Sense-awareness — the meaning-unit principle: a surface form can map to several
// vocab meanings (e.g. 还 hái "still" vs huán "to return"). Reading it credits the
// ONE meaning that actually appeared, never all of them. Single-meaning words
// resolve directly; multi-meaning words read the validated `sentence.sense[form]`.
// If a multi-meaning token has no/invalid sense entry (shouldn't happen — validation
// enforces it), we SKIP it and warn rather than guess or over-credit.
//
// Batched: resolves the unique set of meaning-ids across the WHOLE story, then does
// ONE load → stamp → ONE saveGame, instead of 60–100 sequential localStorage
// round-trips (calling markSeen in a loop). Idempotent: words already seen are left
// untouched, so re-finishing a tale never churns entries or triggers a needless save.
// Returns the array of NEWLY-seen meaning-ids (empty on a re-read / no-op) so the
// reader can surface "N new words added to your Library".
export function markTaleStorySeen(story) {
  if (!story || !Array.isArray(story.sentences)) return [];
  const ids = new Set();
  for (const sentence of story.sentences) {
    if (!sentence || !sentence.zh) continue;
    const sense = sentence.sense || null;
    for (const tok of segmentSentence(sentence.zh)) {
      if (tok.type !== 'word') continue; // punct/unknown carry no ids → skipped
      const vocabIds = tok.vocabIds || [];
      let id;
      if (vocabIds.length === 1) {
        id = vocabIds[0];
      } else {
        id = sense?.[tok.text];
        if (!id || !vocabIds.includes(id)) {
          // Validation guarantees a valid sense entry for every multi-meaning token;
          // defend anyway — never guess, never mark all (that would violate the
          // meaning-unit principle and over-credit unread senses).
          console.warn('markTaleStorySeen: missing/invalid sense for multi-meaning token', tok.text, 'in story', story.id);
          continue;
        }
      }
      if (id) ids.add(id);
    }
  }
  if (ids.size === 0) return [];

  const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
  const now = Date.now();
  let srsMap = save.srsMap;
  const newlySeen = [];
  for (const id of ids) {
    const existing = srsMap[id];
    // Idempotent: already seen on recall → nothing to do (don't reset introduced).
    if (isMultiEntry(existing) && (existing.recall?.lastSeen || 0) > 0) continue;
    srsMap = { ...srsMap, [id]: stampSeen(existing, 'recall', now, { introduced: false }) };
    newlySeen.push(id);
  }
  if (newlySeen.length === 0) return []; // re-finish of an already-read tale: no write, no churn
  saveGame(srsMap, save.stats || defaultStats(), save.hskLevels);
  return newlySeen;
}

// Sentence Bloom is a production/speaking drill: the learner grows a sentence
// around a seed word and says each stage aloud. Completing a grown bloom counts
// as one production rep on the seed, so the word actually becomes "studied"
// (repetitions > 0) and surfaces in the Library and the Studied count — which,
// like the Bloom picker, count only *passed* words (see isStudied), so a word
// you practised at length no longer reads as untouched.
// Self-graded as "good": there's no correctness check, but it is deliberate
// output practice, and it counts toward the daily goal like any other drill.
export function creditBloomPractice(vocabId) {
  if (!vocabId) return;
  rateWord(vocabId, 'production', 'good');
}

// A grown Bloom sentence rehearses more than its seed: every KNOWN word inside
// it is read (and ideally said) in context. That's genuine but WEAK evidence, so
// each such incidental word earns a LIGHT passive-exposure nudge on its READING
// track — the skill Bloom exercises for a word that isn't the deliberate output
// target — via applyExposureCredit: lastSeen is stamped and the reading due-date
// slides a little later, but repetitions/easeFactor are untouched, so this can
// NEVER inflate the reps-based mastery metrics nor turn an unknown word
// "studied". The SEED/anchor is credited more strongly (a full production rep)
// via creditBloomPractice — NOT here; pass it in `excludeIds` so it isn't also
// nudged as an incidental. Rules mirroring the meaning-unit principle:
//   • Only KNOWN words (isStudied) are touched — unknown/never-studied words get
//     nothing (Bloom is not a discovery path; Library/tales own that).
//   • Only UNAMBIGUOUS tokens (a surface form mapping to exactly one vocab id)
//     are credited. A multi-meaning surface form has no validated sense map in a
//     Bloom sentence, so we SKIP it rather than guess which sense appeared.
// Deliberately does NOT touch the daily goal / heatmap / drill-unlock counters:
// a passive exposure isn't a graded session (mirrors creditChatProduction). One
// load → credit → one save. Returns the vocab ids credited (for a session cap).
export function creditBloomExposure(sentenceHanzi, excludeIds = []) {
  if (!sentenceHanzi) return [];
  const exclude = excludeIds instanceof Set ? excludeIds : new Set(excludeIds || []);
  const ids = new Set();
  for (const tok of segmentSentence(sentenceHanzi)) {
    if (tok.type !== 'word') continue;
    const vocabIds = tok.vocabIds || [];
    if (vocabIds.length !== 1) continue; // unambiguous single-meaning tokens only
    const id = vocabIds[0];
    if (exclude.has(id) || !inScope(id)) continue;
    ids.add(id);
  }
  if (ids.size === 0) return [];
  const save = loadGame();
  if (!save?.srsMap) return [];
  let srsMap = save.srsMap;
  const credited = [];
  for (const id of ids) {
    const entry = srsMap[id];
    if (!isStudied(entry)) continue; // known words only — no state for unknown words
    srsMap = { ...srsMap, [id]: applyExposureCredit(entry, 'reading') };
    credited.push(id);
  }
  if (credited.length === 0) return [];
  saveGame(srsMap, save.stats || defaultStats(), save.hskLevels);
  return credited;
}

// Tea House chat is genuine output practice: when the learner writes a message,
// every word they already know that appears in it is evidence they can *produce*
// it. Credit a production rep on each (capped, deduped) so chatting reinforces the
// SRS like Sentence Bloom does — but WITHOUT touching the daily goal / drill
// ladder / heatmap, since a casual chat turn isn't a deliberate graded session and
// shouldn't inflate those "study" counters. Returns the credited vocab ids.
const CHAT_PRODUCTION_CAP = 8; // don't let one long message credit dozens of words
export function creditChatProduction(userText) {
  if (!userText) return [];
  const save = loadGame();
  if (!save?.srsMap) return [];
  const ids = detectProducedWords(userText, save.srsMap).slice(0, CHAT_PRODUCTION_CAP);
  if (ids.length === 0) return [];
  let srsMap = save.srsMap;
  for (const id of ids) {
    srsMap = { ...srsMap, [id]: updateSrsSkill(srsMap[id], 'production', RATING_QUALITY.good) };
  }
  saveGame(srsMap, save.stats || defaultStats(), save.hskLevels);
  return ids;
}

export const SKILLS = [
  { key: 'recall',     label: 'Recall',     glyph: '意', hint: 'Meaning from character', color: 'var(--mn-skill-recall)' },
  { key: 'reading',    label: 'Reading',    glyph: '读', hint: 'Word in a sentence',     color: 'var(--mn-skill-reading)' },
  { key: 'listening',  label: 'Listening',  glyph: '听', hint: 'Sound → meaning',        color: 'var(--mn-skill-listening)' },
  { key: 'production', label: 'Production', glyph: '说', hint: 'Speak & write back',     color: 'var(--mn-skill-production)' },
  { key: 'phonetics',  label: 'Phonetics',  glyph: '声', hint: 'Tones & sound pairs',    color: 'var(--mn-skill-phonetics)' },
  { key: 'writing',    label: 'Writing',    glyph: '写', hint: 'Stroke order',           color: 'var(--mn-skill-writing)' },
];

// Canonical "studied" test: a word counts as studied once it has at least one
// successful rep on any skill — NOT merely introduced (lastSeen set). Plain
// "ever seen" overcounts words that were only shown once, which is why Home's
// "Studied" stat and Sentence Bloom's word list disagreed. Both now use this.
// Does this card carry per-skill sub-objects at all? Legacy v6 flat cards (and
// anything a partial merge degrades to that shape) have none, so every
// predicate that reads `card[skill]?.…` silently reports "never seen / never
// studied" for them — while charExposureStats, which falls back to the card's
// TOP-LEVEL fields, still counts the very same card. That split is what made the
// Characters detail sheet say "Not known" directly above "1 time seen".
export function hasSkillTracks(card) {
  if (!card || typeof card !== 'object') return false;
  return SKILLS.some((s) => card[s.key] && typeof card[s.key] === 'object');
}

// Evidence of study/exposure carried by a flat card's top-level fields. Only
// meaningful when hasSkillTracks() is false — a card WITH tracks keeps its
// top-level lastSeen as a derived rollup, and reading that rollup directly would
// re-open the Characters-map leak that MEANING_DISCOVERY_SKILLS exists to close.
export function legacyCardEvidence(card) {
  if (!card || typeof card !== 'object') return { seen: false, studied: false };
  const reps = Number(card.repetitions) || 0;
  const lastSeen = Number(card.lastSeen) || 0;
  return {
    seen: lastSeen > 0 || reps > 0 || card.everCorrect === true,
    studied: reps > 0,
  };
}

export function isStudied(card) {
  if (!card || typeof card !== 'object') return false;
  if (SKILLS.some(s => (card[s.key]?.repetitions || 0) > 0)) return true;
  return !hasSkillTracks(card) && legacyCardEvidence(card).studied;
}

const MASTERY_TARGET = 7; // arbitrary "mature" threshold — repetitions ≥ this counts as mastered

// Skill mastery: fraction of studied words where repetitions >= target for that skill.
export function computeSkillMastery(srsMap) {
  const out = {};
  for (const s of SKILLS) out[s.key] = { studied: 0, mastered: 0 };
  if (!srsMap) return out;
  const entries = Object.values(srsMap);
  for (const card of entries) {
    if (!card || typeof card !== 'object') continue;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (!sk) continue;
      const reps = sk.repetitions || 0;
      if (reps > 0) out[s.key].studied += 1;
      if (reps >= MASTERY_TARGET) out[s.key].mastered += 1;
    }
  }
  return out;
}

// A word counts as "mastered" when it's been studied on recall and its mean
// strength across the skills it's been practised on is high (≥ 0.8 of the
// mature threshold). Word-level — distinct from the per-skill mastery used on
// the Progress radar — so it can headline a single "words mastered" figure.
/** Official, sticky HSK milestone: multi-skill direct study evidence. */
export function isWordLearned(card) {
  return isMeaningLearned(card);
}

/** Current deep-retention badge. It may drop after a real lapse. */
export function isWordMastered(card) {
  return isMeaningMastered(card);
}

export function masteredWordCount(srsMap) {
  const ledger = readMeaningOverrides();
  let n = 0;
  for (const id of progressMeaningIds(srsMap, ledger)) {
    if (isProgressMastered(id, srsMap?.[id], ledger)) n += 1;
  }
  return n;
}

// Compatibility name for older consumers. This is the sticky Learned count.
export const learnedWordCount = masteredWordCount;

// ── Vocabulary-progress funnel (NESTED, monotonic headlines) ─────────────────
// Four states, scoped to HSK 1–3 by callers via inScope:
//   discovered  = ever seen (meaning-facing lastSeen, or a graded writing rep) —
//                 Library's isSeen. Monotonic. Writing.lastSeen alone does NOT
//                 discover (Characters map taps used to leak HSK 2/3 meanings).
//   studied     = everCorrect (ever had a successful rep) — monotonic, ⊆ discovered.
//   mastered    = isWordMastered — ⊆ studied.
//   forgotten   = was studied, currently every track lapsed to reps 0, not mastered.
// studied DELIBERATELY counts forgotten + mastered words too; that nesting is what
// keeps "studied" from ever decreasing. Do NOT subtract forgotten from studied.

// Skills that put a meaning on the Meanings shelf. Writing is excluded: a glyph
// mark on Characters stamps writing.lastSeen on matching 1-char vocab, which must
// not invent "discovered" meanings the learner never met as words.
export const MEANING_DISCOVERY_SKILLS = [
  'recall', 'reading', 'listening', 'production', 'phonetics',
];

// Discovered = ever met as a meaning. Mirrors Library.jsx isSeen.
export function isWordSeen(card) {
  if (!card || typeof card !== 'object') return false;
  if (MEANING_DISCOVERY_SKILLS.some((s) => (card[s]?.lastSeen || 0) > 0)) return true;
  // A graded writing rep (Study writing drills) still counts as having met it.
  if ((card.writing?.repetitions || 0) > 0) return true;
  if (card.everCorrect === true) return true;
  // Legacy v6 flat card: its evidence lives at the top level. Gated on having no
  // skill tracks so a Characters-map writing stamp still can't invent a
  // discovered meaning (that card HAS tracks and is excluded above).
  if (!hasSkillTracks(card)) return legacyCardEvidence(card).seen;
  return false;
}

/** True when the only exposure is Characters-map writing.lastSeen — not a meaning. */
export function isCharMapOnlyDiscovery(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.everCorrect === true || entry.introduced === true) return false;
  const tracks = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
  if (tracks.some((s) => (entry[s]?.repetitions || 0) > 0)) return false;
  if (MEANING_DISCOVERY_SKILLS.some((s) => (entry[s]?.lastSeen || 0) > 0)) return false;
  return (entry.writing?.lastSeen || 0) > 0;
}

/** Drop Characters-only stubs from an srsMap. Returns { map, removed }. */
export function scrubCharMapOnlyDiscoveries(srsMap) {
  if (!srsMap || typeof srsMap !== 'object') return { map: {}, removed: 0 };
  const map = { ...srsMap };
  let removed = 0;
  for (const [id, entry] of Object.entries(map)) {
    if (!isCharMapOnlyDiscovery(entry)) continue;
    delete map[id];
    removed += 1;
  }
  return { map, removed };
}

// Monotonic "ever learned" marker (set by srs.js, never unset). In-scope checked
// by callers.
export function everStudied(card) {
  return !!card && typeof card === 'object' && card.everCorrect === true;
}

// "To refresh": was learned, not mastered, and every track has currently lapsed to
// reps 0 (i.e. no longer live-studied). A rising/falling actionable subset of
// studied — never a headline. In-scope checked by callers.
export function isWordForgotten(card) {
  return everStudied(card) && !isWordLearned(card) && !isStudied(card);
}

// ── HSK level completion ─────────────────────────────────────────────────────
// "Beating" an HSK level = mastering (not merely touching) at least BEAT_RATIO of
// its words. This is the headline milestone behind the Tea House ping and a Today
// card. Totals are computed from the same vocab source the Progress screen uses
// so the denominator matches what the learner sees there. HSK_TOTALS lives on
// vocabData and refreshes when HSK 2/3 packs merge (see rebuildIndexes).
export const HSK_BEAT_RATIO = 0.9;

export const normalizeHskFocusLevel = (value) => {
  const level = Number(value);
  return [1, 2, 3].includes(level) ? level : null;
};

// Learned-meaning count per HSK level (1–3). Study-earned only via
// isProgressMastered (= study isWordLearned) — same source as Home's HSK ring.
export function masteredByHsk(srsMap) {
  const out = { 1: 0, 2: 0, 3: 0 };
  const ledger = readMeaningOverrides();
  for (const id of progressMeaningIds(srsMap, ledger)) {
    const v = VOCAB_BY_ID[id];
    if (!v || out[v.hsk] == null) continue;
    if (isProgressMastered(id, srsMap?.[id], ledger)) out[v.hsk] += 1;
  }
  return out;
}

export const learnedByHsk = masteredByHsk;

// Studied-word count per HSK level (1–3). Looser bar than masteredByHsk: a word
// counts once it has any successful rep (isStudied), matching the Progress
// screen's "X / total words touched" metric. Drives the Tea House study gate.
export function studiedByHsk(srsMap) {
  const out = { 1: 0, 2: 0, 3: 0 };
  if (!srsMap) return out;
  for (const id of Object.keys(srsMap)) {
    const v = VOCAB_BY_ID[id];
    if (!v || out[v.hsk] == null) continue;
    if (isStudied(srsMap[id])) out[v.hsk] += 1;
  }
  return out;
}

// Ever-studied-word count per HSK level (1–3). Mirrors studiedByHsk but counts a
// word once it has EVER had a successful rep (everStudied → card.everCorrect),
// rather than a *live* rep. This makes the count MONOTONIC: an SRS lapse resets a
// skill's live repetitions to 0, but never clears everCorrect, so the count can
// only rise. Drives the Tea House gate so a lapse can never re-lock it, and feeds
// the Stats screen's per-level progress bars so they never run backward.
export function everStudiedByHsk(srsMap) {
  const out = { 1: 0, 2: 0, 3: 0 };
  const ledger = readMeaningOverrides();
  for (const id of progressMeaningIds(srsMap, ledger)) {
    const v = VOCAB_BY_ID[id];
    if (!v || out[v.hsk] == null) continue;
    if (isProgressEverStudied(id, srsMap?.[id], ledger)) out[v.hsk] += 1;
  }
  return out;
}

// Discovered-word count per HSK level (1–3). Same shape as everStudiedByHsk, but
// counts a word once it has ever been SEEN (isWordSeen → any skill's lastSeen>0),
// which is the same test the Library uses for its seen list — so this count and
// the Library agree. Also monotonic: lastSeen is stamped on presentation and never
// cleared, so the number can only rise. Feeds Home's HSK ring, which asks "how many
// meanings of this level have I still not met?" rather than "…not yet drilled
// correctly" (that's everStudiedByHsk, which still drives Stats' bars and the Tea
// House gate).
export function discoveredByHsk(srsMap) {
  const out = { 1: 0, 2: 0, 3: 0 };
  const ledger = readMeaningOverrides();
  for (const id of progressMeaningIds(srsMap, ledger)) {
    const v = VOCAB_BY_ID[id];
    if (!v || out[v.hsk] == null) continue;
    if (isProgressSeen(id, srsMap?.[id], ledger)) out[v.hsk] += 1;
  }
  return out;
}

// Which HSK levels the learner has beaten (mastered ≥ HSK_BEAT_RATIO of). Returns
// an ascending array, e.g. [1, 2]. Drives the HSK-beat notification.
export function beatenHskLevels(srsMap) {
  const mastered = masteredByHsk(srsMap);
  const beaten = [];
  for (const lvl of [1, 2, 3]) {
    const total = HSK_TOTALS[lvl] || 0;
    if (total > 0 && mastered[lvl] / total >= HSK_BEAT_RATIO) beaten.push(lvl);
  }
  return beaten;
}

/**
 * HSK level the learner is currently working toward (next unbeaten level).
 * HSK 1 until beaten, then 2, then 3. A learner who deliberately begins at a
 * higher level carries an explicit focus floor: it opens that curriculum without
 * pretending lower-level meanings have been learned.
 */
export function currentHskTarget(srsMap, focusLevel = null) {
  const floor = normalizeHskFocusLevel(focusLevel) || 1;
  const beaten = beatenHskLevels(srsMap);
  for (let level = floor; level <= 3; level += 1) {
    if (!beaten.includes(level)) return level;
  }
  return 3;
}

/**
 * Point new-word study at an HSK band. Never touches srsMap — existing
 * memory, streaks, and ledgers stay put. Reviews of already-studied words
 * still surface even when they sit below this focus (see pickPool).
 */
export function setStudyHskFocus(level, { srsMap, stats } = {}) {
  const focus = normalizeHskFocusLevel(level);
  if (!focus) return null;
  const save = loadGame() || {};
  const map = srsMap ?? save.srsMap ?? {};
  const nextStats = stats ?? save.stats ?? defaultStats();
  saveGame(map, nextStats, [focus], {
    hskFocusLevel: focus,
    hskFocusSetAt: Date.now(),
  });
  return { hskFocusLevel: focus, hskLevels: [focus] };
}

// Given a save's current unlocked levels + srsMap, return the levels that SHOULD
// be unlocked: HSK 1 always, plus one level above the highest beaten level (cap 3).
// GROW-ONLY — never drops a level the learner already had. Returns a new ascending
// array. Because the study pool is sequential (you can only beat HSK 1 while your
// pool is [1]), `beaten` is contiguous from 1, so this yields [1] → [1,2] → [1,2,3].
export function nextUnlockedHskLevels(current, srsMap) {
  const beaten = beatenHskLevels(srsMap);           // ascending subset of [1,2,3]
  const maxBeaten = beaten.length ? Math.max(...beaten) : 0;
  const highest = Math.min(3, maxBeaten + 1);        // next level above highest beaten
  const target = new Set([1]);
  for (let l = 1; l <= highest; l++) target.add(l);
  for (const l of (Array.isArray(current) ? current : [])) if (l >= 1 && l <= 3) target.add(l); // grow-only
  return [...target].sort((a, b) => a - b);
}

export function loadSnapshot() {
  const save = loadGame();
  const srsMap = save?.srsMap || {};
  const stats  = save?.stats || defaultStats();
  const hsk    = save?.hskLevels || [1];
  const hskFocusLevel = normalizeHskFocusLevel(save?.hskFocusLevel);

  const streak = getStreak();
  const rawDaily = getDailyWordProgress();
  const goal = getDailyGoal();
  const current = rawDaily.count || 0;
  const daily = {
    current,
    goal,
    percentage: goal > 0 ? Math.min(100, Math.round((current / goal) * 100)) : 0,
    remaining: Math.max(0, goal - current),
    tier: getDailyTier(current, goal), // daily rank ladder, snake→dragon (see dailyTiers.js)
  };
  const heat   = getHeatmapData();

  // "Studied" = words actually practiced (≥1 skill with a successful rep), to
  // match the per-skill mastery denominators and the Progress HSK "touched"
  // metric. Plain deck size (Object.keys(srsMap).length) overcounts words that
  // were only introduced, producing the contradiction of a high "Studied" count
  // sitting next to "0% touched" and every skill reading "Not started".
  let studiedCount = 0;
  // New vocabulary-progress funnel counts (all scoped to HSK 1–3, all NESTED:
  // discovered ⊇ studiedEver ⊇ mastered, and studiedEver ⊇ forgotten). These are
  // additive — studiedCount (live-reps) stays untouched for the unlock ladder.
  // Manual meaning overrides feed discovered / studiedEver (domain marks).
  // Progress “mastered” stays study-earned via isProgressMastered → isWordMastered.
  let discoveredCount = 0, studiedEverCount = 0, forgottenCount = 0;
  const overrideLedger = readMeaningOverrides();
  for (const id of progressMeaningIds(srsMap, overrideLedger)) {
    const card = srsMap[id];
    if (isStudiedInScope(id, card)) studiedCount += 1;
    if (!inScope(id)) continue;
    if (isProgressSeen(id, card, overrideLedger)) discoveredCount += 1;
    if (isProgressEverStudied(id, card, overrideLedger)) studiedEverCount += 1;
    // Forgotten stays study-derived (overrides that master a word clear it;
    // demoting via override does not invent a "to refresh" state).
    if (isWordForgotten(card) && !isProgressMastered(id, card, overrideLedger)) {
      forgottenCount += 1;
    }
  }
  const skillMastery = computeSkillMastery(srsMap);
  const learnedCount = learnedWordCount(srsMap);
  // HSK-1 study gate for the Tea House: Yun opens only once every HSK 1 word has
  // been studied (touched), so beginners aren't dropped into open conversation.
  // Use the MONOTONIC ever-studied count (everCorrect) rather than live reps so
  // an SRS lapse can never re-lock an already-opened Tea House. This is safe:
  // everCorrect ⊇ live-reps (set true the first time any skill reaches reps>0,
  // never unset, and backfilled at the v10→v11 migration), so
  // everStudiedByHsk[1] >= studiedByHsk[1] always — no currently-unlocked user
  // can become re-locked; the gate can only ever open, never close.
  const studiedHsk = everStudiedByHsk(srsMap);
  const discoveredHsk = discoveredByHsk(srsMap);
  const learnedHsk = learnedByHsk(srsMap);

  // Aggregate mastery — average of per-skill mastery fractions (only counting skills with any studied)
  let masterySum = 0, masteryDen = 0;
  for (const s of SKILLS) {
    const { studied, mastered } = skillMastery[s.key];
    if (studied > 0) {
      masterySum += mastered / studied;
      masteryDen += 1;
    }
  }
  const overallMastery = masteryDen ? (masterySum / masteryDen) : 0;

  return {
    srsMap,
    stats,
    hsk,
    hskFocusLevel,
    activeHskFocus: currentHskTarget(srsMap, hskFocusLevel),
    streak,
    daily,        // { current, goal, percentage, remaining }
    heat,         // array<{ date, count, level }>
    studiedCount,
    learnedCount,
    masteredCount: learnedCount,
    // Vocabulary-progress funnel (monotonic headlines, scoped to HSK 1–3):
    // discovered ⊇ studiedEver ⊇ mastered; forgotten ⊆ studiedEver.
    discoveredCount,    // ever seen — Library's seen-total, the headline
    studiedEverCount,   // everCorrect — monotonic, never drops after a lapse
    forgottenCount,     // studied but currently lapsed & not mastered ("to refresh")
    skillMastery,
    overallMastery,
    itemsStudied: getItemsStudied(srsMap), // cumulative reps → drill-unlock ladder
    hskBeaten: beatenHskLevels(srsMap),    // HSK levels mastered → HSK-beat ping
    hsk1Studied: studiedHsk[1],            // HSK 1 words ever-studied → Tea House gate (monotonic)
    hsk1Complete: studiedHsk[1] >= (HSK_TOTALS[1] || Infinity),
    studiedByHskLevel: studiedHsk,         // {1,2,3} monotonic per-level → Stats HSK bars
    discoveredByHskLevel: discoveredHsk,   // {1,2,3} monotonic per-level ever-seen → Home HSK ring (pale arc)
    learnedByHskLevel: learnedHsk,
    masteredByHskLevel: learnedHsk,
    rankRecords: getRankRecords(save),     // best-ever daily form + 龙 day count
  };
}

// Words due now — any skill with nextReview <= now and repetitions>0.
// Scoped to HSK 1–3, exactly like the funnel counts above: a stale/out-of-scope
// id (e.g. a pre-meaning-migration word-level id no longer in VOCAB_BY_ID, or a
// retired id) must NOT count as due, or Due could exceed Studied — impossible
// in-scope, since due ⇒ reps>0 ⇒ everCorrect ⇒ studied.
export function dueCount(srsMap, now = Date.now()) {
  if (!srsMap) return 0;
  let n = 0;
  for (const [id, card] of Object.entries(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    if (!inScope(id)) continue;
    for (const s of SKILLS) {
      if (isSkillCardDue(card[s.key], now)) { n += 1; break; }
    }
  }
  return n;
}

// Per-skill due counts — how many studied words are overdue on each skill right
// now. Powers the drill picker so each skill drill can show its own review debt
// ("3 due") instead of one global figure. Mirrors dueCount's per-skill test.
export function dueBySkill(srsMap, now = Date.now()) {
  const out = {};
  for (const s of SKILLS) out[s.key] = 0;
  if (!srsMap) return out;
  for (const [id, card] of Object.entries(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    if (!inScope(id)) continue; // scope to HSK 1–3, like dueCount / the funnel
    for (const s of SKILLS) {
      if (isSkillCardDue(card[s.key], now)) out[s.key] += 1;
    }
  }
  return out;
}

// Words that fall due TOMORROW (local calendar day) — the quiet forecast line on
// Today. Mirrors dueCount's semantics exactly so the two figures stay consistent:
// same HSK 1–3 scope (inScope), same per-skill test (reps>0 && nextReview set),
// and each word counted at most once (break on the first qualifying skill). The
// only difference is the time window:
//   • NOT already in today's pile — a word with ANY skill due now (nextReview
//     <= now) is excluded, so today's Due count and tomorrow's forecast can never
//     overlap (no double-counting the same word).
//   • due tomorrow — some studied skill's nextReview lands on the local calendar
//     day after today, i.e. within [start of tomorrow, start of the day after).
//     "Later today" (now < nextReview < next local midnight) is neither due-now
//     nor due-tomorrow, so it is intentionally not forecast by this line.
// Day edges are the machine's LOCAL midnight (built via the Date constructor, so
// they're DST-correct), matching how a learner reads the word "tomorrow". Pure;
// safe on empty/null.
export function dueTomorrowCount(srsMap, now = Date.now()) {
  if (!srsMap) return 0;
  const d = new Date(now);
  const startOfTomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const startOfDayAfter = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2).getTime();
  let n = 0;
  for (const [id, card] of Object.entries(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    if (!inScope(id)) continue;
    let dueNow = false;
    let dueTomorrow = false;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (!sk || !(sk.repetitions > 0)) continue;
      // Unscheduled-but-studied (nextReview 0) is due NOW, not tomorrow — same
      // test the counter and the session builder use (isSkillCardDue).
      if (isSkillCardDue(sk, now)) { dueNow = true; break; } // in today's pile → skip word
      if (!sk.nextReview) continue;
      if (sk.nextReview >= startOfTomorrow && sk.nextReview < startOfDayAfter) dueTomorrow = true;
    }
    if (!dueNow && dueTomorrow) n += 1;
  }
  return n;
}

// Per-skill studied counts — words with at least one successful rep on a skill.
export function studiedBySkill(srsMap) {
  const out = {};
  for (const s of SKILLS) out[s.key] = 0;
  if (!srsMap) return out;
  for (const card of Object.values(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    for (const s of SKILLS) {
      if ((card[s.key]?.repetitions || 0) > 0) out[s.key] += 1;
    }
  }
  return out;
}

// Lower rank = more demanding skill, used only to break exact ties. Active
// output (production/writing) and recall earn priority over the more passive
// reading/listening/phonetics when overdue-ness and weakness are equal.
const DRILL_DEMAND_RANK = { production: 0, writing: 1, recall: 2, listening: 3, phonetics: 4, reading: 5 };

// Ordered drill preference for one word's SRS card. This is the pedagogical
// core of Smart Mix: a word that's due on a given skill should be drilled —
// and graded — on THAT skill, so the review debt that surfaced it actually
// clears (random mode assignment never cleared it). Order is:
//   1. skills actually DUE (nextReview <= now): most-overdue, then weakest
//      (lowest ease), then most-demanding;
//   2. other studied skills by weakness (shortest interval first) — so filler
//      cards still target a real gap instead of defaulting to recall;
//   3. recall last, as the always-available fallback (and the gentle default
//      for brand-new, unstudied words with no tracks yet).
// Renderability (needs a sentence / tone pair / hanzi) is layered on by the
// caller. Pure + deterministic for a given `now`, so it's unit-testable.
export function drillSkillPrefs(card, now = Date.now()) {
  const due = [], rest = [];
  if (card && typeof card === 'object') {
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (!sk || (sk.repetitions || 0) === 0) continue;
      const ease = sk.easeFactor || 2.5;
      if (sk.nextReview && sk.nextReview <= now) {
        due.push({ skill: s.key, overdue: now - sk.nextReview, ease });
      } else {
        rest.push({ skill: s.key, interval: sk.interval || 0, ease });
      }
    }
  }
  due.sort((a, b) =>
    (b.overdue - a.overdue) ||                               // most overdue first
    (a.ease - b.ease) ||                                     // then weakest
    (DRILL_DEMAND_RANK[a.skill] - DRILL_DEMAND_RANK[b.skill]));
  rest.sort((a, b) =>
    (a.interval - b.interval) ||                             // weakest (shortest interval) first
    (a.ease - b.ease) ||
    (DRILL_DEMAND_RANK[a.skill] - DRILL_DEMAND_RANK[b.skill]));
  const ordered = [...due.map(d => d.skill), ...rest.map(r => r.skill), 'recall'];
  const seen = new Set();
  return ordered.filter(s => (seen.has(s) ? false : seen.add(s)));
}

// Struggling words — any skill track failed repeatedly (live app's isStruggling).
// Returns the set of vocab ids so the Study pool can target them directly.
export function weakIds(srsMap) {
  if (!srsMap) return [];
  const out = [];
  for (const id of Object.keys(srsMap)) {
    if (isStruggling(srsMap[id])) out.push(id);
  }
  return out;
}

export function weakCount(srsMap) {
  return weakIds(srsMap).length;
}

// Forgotten words — ever learned, not mastered, every track currently lapsed
// (isWordForgotten). This is the "To refresh" set: the same predicate that
// feeds Home's forgottenCount, so the count and the review session it opens
// agree. Distinct from weakIds (struggling = repeatedly-failed tracks): a word
// can lapse from plain disuse without ever failing, so it's forgotten but not
// weak.
export function forgottenIds(srsMap) {
  if (!srsMap) return [];
  const out = [];
  for (const id of Object.keys(srsMap)) {
    if (isWordForgotten(srsMap[id])) out.push(id);
  }
  return out;
}

// Review is an overlay, not a fifth knowledge level. It includes historic
// lapsed cards for compatibility and learned meanings with a recent direct
// miss, while never taking their Learned/HSK achievement away.
export function refreshIds(srsMap) {
  if (!srsMap) return [];
  const out = [];
  for (const id of Object.keys(srsMap)) {
    const card = srsMap[id];
    if (isWordForgotten(card) || meaningReviewState(card) === 'refresh') out.push(id);
  }
  return out;
}

// Forgotten words restricted to a set of HSK levels — the refresh session's
// ACTUAL pool membership (pickPool intersects forgotten with allowedHskLevels).
// Home's "to refresh" CTA count must use this with the learner's allowed
// (paywall-aware) levels: forgottenCount alone is scoped to all of HSK 1–3, so a
// forgotten word in a level the learner can't currently study (unselected, or
// paywall-locked) would inflate the count yet never enter the session — the
// "N words to refresh" → "nothing to refresh" mismatch.
export function forgottenIdsInLevels(srsMap, levels) {
  if (!srsMap) return [];
  const allowed = new Set(levels || []);
  const out = [];
  for (const id of Object.keys(srsMap)) {
    if (!isWordForgotten(srsMap[id])) continue;
    const v = VOCAB_BY_ID[id];
    if (v && allowed.has(v.hsk)) out.push(id);
  }
  return out;
}

export function refreshIdsInLevels(srsMap, levels) {
  if (!srsMap) return [];
  const allowed = new Set(levels || []);
  return refreshIds(srsMap).filter((id) => {
    const word = VOCAB_BY_ID[id];
    return !!word && allowed.has(word.hsk);
  });
}
