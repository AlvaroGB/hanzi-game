// ============================================================
// SM-2 SPACED REPETITION — Multi-Dimensional Mastery Tracking
// ============================================================
// lastDrillType is stored per-word in srsMap entries to avoid repeating same drill back-to-back.

import { isWordOnlyExample } from '../minimal/redundantExample.js';
import { getLoadedSentenceVocab } from './sentenceVocab.js';
import SEMANTIC_DISTRACTORS from '../constants/semanticDistractors.json';

// ============================================================
// SMART-DISTRACTOR BANK — pedagogically confusable MC foils
// ============================================================
// `semanticDistractors.json` is keyed by meaning-based vocab id and maps each
// target to a RANK-ORDERED array of { id, tag, reason } foil entries (the LLM's
// best foil first). Coverage is partial and grows over time (a background job
// backfills all ~2,668 words in the same shape), so code depends only on the
// SHAPE, never on any word being present.
//
// `bankDistractors` draws up to `count` foils for a target, resolving each
// candidate id to a real vocab object via the caller's `resolve` fn (so this
// module never has to import the vocab index and risk a cycle). Rules:
//   - No entry / nothing resolves → returns []  (caller MUST fall back to its
//     own same-HSK random logic to fill the shortfall; a word with no entry then
//     behaves exactly as before).
//   - Skips the target itself, anything in `exclude`, unresolvable ids, and dupes.
//   - When more foils survive than needed, samples WITH RANK WEIGHTING (top foils
//     favoured, weaker ones still possible) so repeat encounters aren't identical.
//   - When `count` or fewer survive, returns them all (caller shuffles the final
//     option list, as every MC card already does).
// `excludeComponentsOf: '<target hanzi>'` — OPT-IN meaning-comprehension filter,
//   see `isComponentOverlap` below. Off by default: writing/recognition callers
//   (PickCharacterCard, mock-exam cloze / pick-character) WANT component foils.
// Never throws.
export function bankDistractors(targetId, { count = 3, exclude, resolve, rng = Math.random, excludeComponentsOf = null } = {}) {
  if (!targetId || typeof resolve !== 'function' || count <= 0) return [];
  const entry = SEMANTIC_DISTRACTORS[targetId];
  if (!Array.isArray(entry) || entry.length === 0) return [];
  const ex = exclude instanceof Set ? exclude : new Set(exclude || []);
  ex.add(targetId);
  // Resolve ranked candidates to real vocab, preserving rank order, de-duping by id.
  const seen = new Set();
  const resolved = [];
  for (const d of entry) {
    const id = d && d.id;
    if (!id || ex.has(id) || seen.has(id)) continue;
    const v = resolve(id);
    if (!v) continue; // id not in this build's vocab (partial coverage) → skip
    if (excludeComponentsOf && isComponentOverlap(excludeComponentsOf, v.hanzi)) continue;
    seen.add(id);
    resolved.push(v);
  }
  if (resolved.length <= count) return resolved; // take all → caller fills remainder
  // Rank-weighted sampling without replacement: weight 1/(rank+1) favours the
  // higher-ranked foils while still surfacing lower ones on repeat encounters.
  const pool = resolved.map((v, i) => ({ v, w: 1 / (i + 1) }));
  const out = [];
  while (out.length < count && pool.length) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let r = (typeof rng === 'function' ? rng() : Math.random()) * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) { r -= pool[idx].w; if (r <= 0) break; }
    out.push(pool[idx].v);
    pool.splice(idx, 1);
  }
  return out;
}

// ── Meaning-comprehension foil filter ────────────────────────────────────────
// True when two written forms are NESTED — one hanzi is a proper substring of the
// other (干 and 什么 are both inside 干什么; 听 inside 听到; 来 inside 来到).
//
// Such a pair is a GOOD foil for a WRITING / RECOGNITION drill (PickCharacterCard,
// mock-exam cloze & pick-character): the options render as bare hanzi, and sharing
// characters with the answer is exactly what forces the learner to read the WHOLE
// word instead of recognising one piece. Those callers must keep getting them.
//
// It is a BAD foil for a MEANING-COMPREHENSION drill (options render as English):
// a component's gloss is, by construction, a piece of the compound's own meaning,
// so the "wrong" option isn't meaningfully wrong. Reported case: 干什么 "do what"
// was offered against 什么 "what" and 干 "to do (colloquial)" — three ways of
// saying the same thing, none of which tests comprehension.
//
// Equal hanzi is deliberately NOT overlap: two meaning-entries of the same
// character (钟 "bell" vs 钟 "clock") are legitimate meaning foils, and callers
// that render bare glyphs already have their own same-hanzi guard.
export function isComponentOverlap(aHanzi, bHanzi) {
  const a = typeof aHanzi === 'string' ? aHanzi.trim() : '';
  const b = typeof bHanzi === 'string' ? bHanzi.trim() : '';
  if (!a || !b || a === b) return false;
  return a.includes(b) || b.includes(a);
}

// Why a given wrong choice is a plausible foil for a target, per the smart-
// distractor bank — used to seed the micro-coach prompt (B1) with the bank's own
// reason tag when the confused pair is one it predicted. Returns a short string
// ("same-radical: shares '到' character") or null when the pair isn't in the bank.
export function bankReasonFor(targetId, wrongId) {
  if (!targetId || !wrongId) return null;
  const entry = SEMANTIC_DISTRACTORS[targetId];
  if (!Array.isArray(entry)) return null;
  const hit = entry.find((d) => d && d.id === wrongId);
  if (!hit) return null;
  return hit.tag ? `${hit.tag}: ${hit.reason || ''}`.trim() : (hit.reason || null);
}

// ============================================================
// PER-SKILL SM-2 PARAMETERS (SLA-based decay tuning)
// ============================================================
// SLA research shows different retention curves per skill type:
//   Reading     — passive ID is durable, decays slowest
//   Phonetics   — tonal memory stabilizes quickly once acquired
//   Recall      — active retrieval fades faster than reading
//   Listening   — moderately durable, exposure-dependent
//   Production  — active output is the most fragile skill
//   Writing     — motor/visual memory needs frequent reinforcement
//
// initialInterval: days until first review after a successful rep
// easeFactor:      starting ease multiplier for new cards in this skill
// easeFloor:       minimum ease multiplier (lower → more frequent reviews)
export const SKILL_SRS_PARAMS = {
  recall:      { initialInterval: 1, easeFactor: 2.5, easeFloor: 1.3 },
  reading:     { initialInterval: 2, easeFactor: 2.7, easeFloor: 1.6 }, // slower decay
  listening:   { initialInterval: 1, easeFactor: 2.5, easeFloor: 1.3 },
  production:  { initialInterval: 1, easeFactor: 2.2, easeFloor: 1.1 }, // faster decay
  phonetics:   { initialInterval: 2, easeFactor: 2.6, easeFloor: 1.5 }, // stable once learned
  writing:     { initialInterval: 1, easeFactor: 2.1, easeFloor: 1.1 }, // fast decay
};

// Hard ceiling on any single review interval (in days). SM-2 grows the interval
// as `prev * easeFactor`, which compounds exponentially: after a streak of
// good/easy grades an uncapped interval pushes `nextReview` years — and, once a
// corrupt/merged value gets multiplied in, quadrillions of days — into the
// future, which then renders as a garbage countdown in the UI. DuōMiàn is
// scoped to HSK 1–3; a word that has earned a full year between reviews is
// mastered for our purposes and gains nothing from being scheduled further out.
// So we clamp here. This is a SCHEDULING ceiling only: it never touches the
// early-rep schedule (initialInterval, ×3) or the ease math — only the runaway
// tail once the interval would exceed one year.
export const MAX_INTERVAL_DAYS = 365;

// --- Easy vs Got it -----------------------------------------------------------
// Easy (quality 5) used to share Got it's (quality 4) interval at every stage:
// the step table (rep 0 → initialInterval, rep 1 → ×3) ignored quality, and in
// review Easy only nudged the ease, which pays off one review LATER. So the
// rating row read "tomorrow / tomorrow", "8 days / 8 days". Now Easy always
// lands strictly further out than Got it for the same card:
//   • new card (rep 0): graduate straight to initialInterval × EASY_GRADUATE
//     (recall: Got it 1 day → Easy 4 days);
//   • otherwise: Got it's interval × EASY_BONUS, and at least one day more.
// Both clamp to MAX_INTERVAL_DAYS; only when Got it already sits at the cap
// do the two meet. The ease boost (+0.1 on quality 5) still applies on top.
// Speed-adjusted 4.5 counts as Got it; only a full 5 is Easy.
export const EASY_GRADUATE = 4;
export const EASY_BONUS = 1.4;

const goodInterval = (card, initialInterval) => {
  let days;
  if (card.repetitions === 0) days = initialInterval;
  // Never shrink below the gap already earned (e.g. an Easy graduate at 4
  // days must not drop to 3 on its next Got it).
  else if (card.repetitions === 1) days = Math.max(initialInterval * 3, card.interval || 0);
  else days = Math.round((card.interval || 0) * card.easeFactor);
  // ≥ 1 so Got it never drops below Tough's 1 day (e.g. a healed card with
  // interval 0 but repetitions ≥ 2).
  return Math.min(Math.max(1, days), MAX_INTERVAL_DAYS);
};

// Interval (days) for a successful rep (quality ≥ 3.5). Pure.
const successInterval = (card, quality, initialInterval) => {
  const good = goodInterval(card, initialInterval);
  if (quality < 5) return good;
  const easy = card.repetitions === 0
    ? Math.round(initialInterval * EASY_GRADUATE)
    : Math.round(good * EASY_BONUS);
  return Math.min(Math.max(easy, good + 1), MAX_INTERVAL_DAYS);
};

// --- Flat SM-2 card (still used internally per skill track) ---
// Pass skill name to seed easeFactor from per-skill params.
export const newSrsCard = (skill = null) => {
  const easeFactor = skill && SKILL_SRS_PARAMS[skill] ? SKILL_SRS_PARAMS[skill].easeFactor : 2.5;
  return { interval: 0, repetitions: 0, easeFactor, nextReview: 0, lastSeen: 0 };
};

// Legacy flat SM-2 update (kept for backward compat — use updateSrsSkill for new code)
export const sm2Update = (card, quality) => {
  const c = { ...card };
  c.lastSeen = Date.now();
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else {
    c.interval = successInterval(c, quality, 1);
    c.repetitions++;
    c.easeFactor = Math.max(1.3, c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    c.nextReview = Date.now() + c.interval * 86400000;
  }
  return c;
};

// ============================================================
// MULTI-DIMENSIONAL MASTERY SYSTEM
// ============================================================
// Each word has SIX independent skill tracks — see ALL_SKILLS below:
//   recall · reading · listening · production · phonetics · writing
// Each carries its own SM-2 state (interval, repetitions, easeFactor,
// nextReview, lastSeen) and its own tuning in SKILL_SRS_PARAMS, so a word can
// be mature for reading and overdue for production at the same time.
// Plus enhancement dimensions: context, speed, confusable pairs.
//
// (This said "3 tracks: recall, reading, listening" long after the other three
// shipped. That was stale doc, not the model — but note two DELIBERATE
// asymmetries that are easy to mistake for the same thing:
//   • the top-level `lastSeen` rollup excludes phonetics, so a phonetics-only
//     encounter doesn't mark a word studied in the main vocab flow;
//   • MEANING_DISCOVERY_SKILLS excludes writing's lastSeen, so a Characters-map
//     glyph mark can't invent a discovered meaning — writing REPS still count.
// The v6→v7 migration and toMultiEntry also seed only recall/reading/listening,
// because a v6 save predates the other three tracks; they start empty and fill
// as those drills are played.)

// SM-2 with per-skill tuning parameters (see SKILL_SRS_PARAMS above)
// params shape: { initialInterval, easeFloor }
// Got it: rep 0 → initialInterval days; rep 1 → initialInterval*3 days; rep n → prev*easeFactor
// Easy:   always further out than Got it (see successInterval above)
export const sm2UpdateTuned = (card, quality, params = {}) => {
  const c = { ...(card || newSrsCard()) };
  c.lastSeen = Date.now();
  const { initialInterval = 1, easeFloor = 1.3 } = params;
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else if (quality === 3) {
    // Barely: shorten the interval so the card comes back sooner (shows tomorrow)
    c.interval = 1;
    c.easeFactor = Math.max(easeFloor, c.easeFactor - 0.15);
    c.nextReview = Date.now() + c.interval * 86400000;
  } else {
    c.interval = successInterval(c, quality, initialInterval);
    c.repetitions++;
    c.easeFactor = Math.max(easeFloor,
      c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    c.nextReview = Date.now() + c.interval * 86400000;
  }
  return c;
};

// Check if an entry is the new multi-dimensional format (v7+)
export const isMultiEntry = (entry) =>
  entry != null && typeof entry.recall === 'object' && entry.recall !== null;

// All skill names in the multi-entry
export const ALL_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

// ── Corrupt-interval healing (load-time) ─────────────────────────────────────
// Saves written before MAX_INTERVAL_DAYS existed — or corrupted by a bad merge —
// can hold per-skill cards whose `interval` compounded past the ceiling (or went
// NaN/negative), ballooning `nextReview` to absurd values that render as a garbage
// countdown. Clamp any offending card back into a sane range: interval → [0, MAX],
// and nextReview → at most now + (clamped) interval. Pure and idempotent — a
// well-formed card is left byte-identical, so this is safe to run on every load
// and never resets progress.
const healSrsCard = (card, now) => {
  if (!card || typeof card !== 'object') return false;
  let changed = false;
  // interval → [0, MAX_INTERVAL_DAYS]; NaN / negative repair to 0
  if (!Number.isFinite(card.interval) || card.interval < 0) {
    if (card.interval !== 0) { card.interval = 0; changed = true; }
  } else if (card.interval > MAX_INTERVAL_DAYS) {
    card.interval = MAX_INTERVAL_DAYS; changed = true;
  }
  // nextReview must never sit further out than now + (clamped) interval; NaN/neg → 0
  if (!Number.isFinite(card.nextReview) || card.nextReview < 0) {
    if (card.nextReview !== 0) { card.nextReview = 0; changed = true; }
  } else {
    const ceiling = now + card.interval * 86400000;
    if (card.nextReview > ceiling) { card.nextReview = ceiling; changed = true; }
  }
  return changed;
};

// Clamp every per-skill card in an srsMap so no stored interval/nextReview can
// exceed the ceiling. Mutates in place and returns whether anything changed (so
// callers can decide to persist). Handles both v7+ multi-entries and legacy flat
// v6 cards. Idempotent and safe for well-formed data.
export const healSrsIntervals = (srsMap, now = Date.now()) => {
  if (!srsMap || typeof srsMap !== 'object') return false;
  let changed = false;
  for (const entry of Object.values(srsMap)) {
    if (!entry || typeof entry !== 'object') continue;
    if (isMultiEntry(entry)) {
      for (const skill of ALL_SKILLS) {
        if (healSrsCard(entry[skill], now)) changed = true;
      }
    } else if ('interval' in entry || 'nextReview' in entry) {
      // legacy flat v6 card
      if (healSrsCard(entry, now)) changed = true;
    }
  }
  return changed;
};

// Has this word been TAUGHT in study (shown its first-encounter teach card)?
// Distinct from "seen" (lastSeen>0): a word can become seen by reading a tale, but
// must still get its gentle teach card on its first DRILL appearance. Only the
// study teach-card path stamps `introduced`; markTaleStorySeen never does. Existing
// users are backfilled at load (saveLoad v9→v10) so their known words aren't
// re-taught. After that backfill the flag is authoritative — do NOT fall back to
// lastSeen here, or tale-seen words would wrongly read as already taught.
export const isIntroduced = (entry) => !!(entry && entry.introduced === true);

// A word is "struggling" if ANY skill track has easeFactor < 1.5 AND repetitions > 2
// (i.e. has been seen and failed repeatedly, not just new)
export const isStruggling = (entry) => {
  if (!entry || !isMultiEntry(entry)) return false;
  return ALL_SKILLS.some(skill => {
    const card = entry[skill] || newSrsCard();
    return card.easeFactor < 1.5 && card.repetitions > 2;
  });
};

// Create a full multi-dimensional entry (each skill seeded with its own easeFactor)
export const newMultiSrsEntry = () => ({
  recall:      newSrsCard('recall'),
  reading:     newSrsCard('reading'),
  listening:   newSrsCard('listening'),
  production:  newSrsCard('production'),
  phonetics:   newSrsCard('phonetics'),
  writing:     newSrsCard('writing'),
  context:     { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
  speed:       { recall: null, reading: null, listening: null, production: null, phonetics: null, writing: null },
  confusedWith: {},
  lastSeen: 0,
  // Monotonic "ever learned" marker: set true the first time ANY skill reaches
  // repetitions>0 and NEVER unset (a later lapse to reps 0 does not clear it).
  // Backs the user-facing "studied" funnel count so it can never decrease.
  everCorrect: false,
  recoveryShown: null, // timestamp of last recovery card shown; cleared when word recovers
  lastDrillType: null, // last drill mode used for this word (avoids back-to-back repetition)
});

// Promote a legacy v6 flat card to the v7 multi-skill shape, preserving its
// progress. Mirrors the v6→v7 save migration (saveLoad.js): the flat card's
// SM-2 state seeds recall/reading/listening, which are the only tracks a v6
// save ever had.
//
// Needed OUTSIDE that migration because the migration is gated on
// `data.version < 7` and runs on the stored blob, while the cloud↔local merge
// can mint a flat entry into an already-v10 save. A flat entry there is not a
// cosmetic wart: every predicate in the app reads `card[skill]?.…`, so a flat
// card silently reports "never seen / never studied" and its word drops out of
// the Library, the discovered counts, and the Characters exposure map.
//
// Pure and idempotent — a well-formed multi entry is returned untouched.
export const toMultiEntry = (entry) => {
  if (!entry || typeof entry !== 'object') return entry;
  if (isMultiEntry(entry)) return entry;
  const flat = {
    interval: Number(entry.interval) || 0,
    repetitions: Number(entry.repetitions) || 0,
    easeFactor: Number(entry.easeFactor) || 2.5,
    nextReview: Number(entry.nextReview) || 0,
    lastSeen: Number(entry.lastSeen) || 0,
  };
  const upgraded = newMultiSrsEntry();
  upgraded.recall = { ...flat };
  upgraded.reading = { ...flat };
  upgraded.listening = { ...flat };
  upgraded.lastSeen = flat.lastSeen;
  // A flat card with reps has genuinely been answered correctly before; latch
  // the monotonic marker so the studied funnel doesn't lose it.
  upgraded.everCorrect = entry.everCorrect === true || flat.repetitions > 0;
  if (entry.introduced === true) upgraded.introduced = true;
  if (entry.confusedWith && typeof entry.confusedWith === 'object') {
    upgraded.confusedWith = { ...entry.confusedWith };
  }
  return upgraded;
};

// Safe accessor: get a skill sub-card from either v6 flat or v7 multi entry
export const getSkillCard = (entry, skill) => {
  if (!entry) return newSrsCard();
  if (isMultiEntry(entry)) return { ...(entry[skill] || newSrsCard()) };
  // Flat v6 card: return itself as the skill card
  return { ...entry };
};

// Adjust quality based on response time (speed/confidence tracking)
const adjustQualityForSpeed = (quality, responseTimeMs, skill) => {
  if (!responseTimeMs || responseTimeMs <= 0 || quality < 3) return quality;
  const thresholds = {
    recall:      { fast: 3000, slow: 12000 },
    reading:     { fast: 2000, slow: 8000 },
    listening:   { fast: 4000, slow: 15000 },
    production:  { fast: 4000, slow: 15000 },
  };
  const t = thresholds[skill] || thresholds.recall;
  if (responseTimeMs < t.fast && quality < 5) return Math.min(5, quality + 0.5);
  if (responseTimeMs > t.slow && quality > 3) return Math.max(3, quality - 0.5);
  return quality;
};

// Unified SRS update: routes to the correct skill track + tracks context/speed/confusables
// skill: any of ALL_SKILLS —
//   'recall' | 'reading' | 'listening' | 'production' | 'phonetics' | 'writing'
// ('recognition' is accepted as a legacy alias for 'reading'; see below.)
// options: { isContext?: boolean, responseTimeMs?: number, confusedWithId?: string }
export const updateSrsSkill = (entry, skill, quality, options = {}) => {
  const normalizedSkill = skill === 'recognition' ? 'reading' : skill;
  const e = isMultiEntry(entry) ? { ...entry,
    recall: { ...entry.recall }, reading: { ...entry.reading }, listening: { ...entry.listening },
    production: { ...(entry.production || newSrsCard('production')) },
    phonetics: { ...(entry.phonetics || newSrsCard('phonetics')) },
    writing: { ...(entry.writing || newSrsCard('writing')) },
    context: { ...entry.context }, speed: { ...entry.speed },
    confusedWith: { ...(entry.confusedWith || {}) },
    everCorrect: entry.everCorrect === true, // carry forward — must NOT be dropped on rebuild
  } : newMultiSrsEntry();

  // 1. Apply speed adjustment to quality
  const adjustedQuality = adjustQualityForSpeed(quality, options.responseTimeMs, normalizedSkill);

  // 2. Update the specific skill card via tuned SM-2
  const params = SKILL_SRS_PARAMS[normalizedSkill] || {};
  e[normalizedSkill] = sm2UpdateTuned(e[normalizedSkill], adjustedQuality, params);

  // 2b. Monotonic everCorrect marker: latch true the first time ANY skill has a
  // successful rep, and never clear it (the `entry?.everCorrect===true ||` clause
  // preserves it even after a lapse resets that skill's repetitions to 0).
  e.everCorrect = entry?.everCorrect === true ||
    ALL_SKILLS.some(s => (e[s]?.repetitions || 0) > 0);

  // 3. Update top-level lastSeen (max across core vocab skills + writing — phonetics intentionally
  //    excluded so phonetics-only encounters don't count a word as "studied" for the main vocab flow.
  //    Writing IS counted: it's a first-class skill in the minimal UI and a writing-only encounter
  //    should mark the word as studied, e.g. for the Sentence Bloom seed picker.)
  e.lastSeen = Math.max(e.recall.lastSeen, e.reading.lastSeen, e.listening.lastSeen, e.production.lastSeen, e.writing.lastSeen);

  // 4. Context vs isolation tracking
  if (options.isContext !== undefined) {
    if (options.isContext) {
      if (quality >= 3) e.context.contextHits++;
      else e.context.contextMisses++;
    } else {
      if (quality >= 3) e.context.isolationHits++;
      else e.context.isolationMisses++;
    }
  }

  // 5. Speed tracking (exponential moving average)
  if (options.responseTimeMs && options.responseTimeMs > 0) {
    const prev = e.speed[normalizedSkill] ?? null;
    e.speed[normalizedSkill] = prev === null
      ? options.responseTimeMs
      : Math.round(prev * 0.7 + options.responseTimeMs * 0.3);
  }

  // 6. Confusable pair tracking
  if (options.confusedWithId && quality < 3) {
    e.confusedWith[options.confusedWithId] = (e.confusedWith[options.confusedWithId] || 0) + 1;
  }

  // 7. Clear recoveryShown when word has recovered above struggling threshold
  if (e.recoveryShown && !isStruggling(e)) {
    e.recoveryShown = null;
  }

  return e;
};

// ============================================================
// PASSIVE-EXPOSURE CREDIT — Sentence Bloom incidental-word nudge
// ============================================================
// When a learner grows a Bloom sentence, its KNOWN incidental words (the ones
// that aren't the deliberate seed/anchor) are read — and ideally said — in
// context. That is genuine but WEAK evidence: much weaker than a graded review,
// and unverified (we never check the learner actually retrieved the word). So a
// Bloom exposure must NOT be scored like a review. `applyExposureCredit` models
// it as the lightest honest schedule touch:
//
//   • repetitions   — NEVER incremented. Every reps-based mastery metric
//     (isStudied, isWordMastered, computeSkillMastery, the studied/mastered
//     funnel) is therefore untouched: a passive exposure can never inflate
//     mastery or turn an unknown word "studied".
//   • easeFactor    — never changed.
//   • lastSeen      — stamped (records that the word was encountered recently).
//   • nextReview    — the existing due-date SLIDES a little later (bounded), to
//     reflect that recent contact slows forgetting a touch. It is slid from the
//     card's CURRENT nextReview, never reset from `now`, so an already-overdue
//     card keeps (almost all of) its review debt — a passive glimpse can't clear
//     a real review. The slide is capped two ways (a small fraction of interval,
//     and an absolute day cap) and is additionally clamped BELOW where a real
//     'good' review would push the card (interval × ease), so it can never jump
//     the schedule past what an actual review grants.
//
// Only KNOWN words earn it (some skill has repetitions > 0); an unknown/unseen
// word returns unchanged, so no schedule is fabricated from Bloom (discovery is
// the Library/tales' job, not Bloom's). The skill credited is `reading` by
// default — the skill Bloom exercises for an incidental word (seeing a known
// word inside a sentence). A reading track that has itself never been graded
// (reps 0) records ONLY the lastSeen exposure and gets NO due-date, so we never
// invent a review schedule for a skill the learner hasn't been tested on.
//
// The stronger, deliberate-output credit for the SEED/anchor word is a full
// production rep, applied separately (see data.js creditBloomPractice) — this
// function is only for the lighter incidental credit. Pure + idempotent-ish:
// re-applying it slides the same card by at most the same bounded step and can
// never run past the real-review clamp.
export const EXPOSURE_SKILL = 'reading';
export const EXPOSURE_BONUS_FRACTION = 0.2;  // slide nextReview by ≤20% of the current interval…
export const EXPOSURE_MAX_BONUS_DAYS = 2;    // …but never more than 2 days.

export const applyExposureCredit = (entry, skill = EXPOSURE_SKILL, now = Date.now()) => {
  if (!isMultiEntry(entry)) return entry; // never-seen word → no state created
  const known = ALL_SKILLS.some(s => (entry[s]?.repetitions || 0) > 0);
  if (!known) return entry; // Bloom is not a discovery path — unknown words get nothing
  const card = entry[skill] || newSrsCard(skill);
  const next = { ...card, lastSeen: now };
  if ((card.repetitions || 0) > 0) {
    // Bounded slide of the existing due-date; never reset from `now` (keeps
    // overdue debt), and clamped below a real 'good' review's reach.
    const bonusDays = Math.min(EXPOSURE_MAX_BONUS_DAYS, Math.max(0, (card.interval || 0) * EXPOSURE_BONUS_FRACTION));
    const realReviewReach = now + Math.min(MAX_INTERVAL_DAYS, (card.interval || 0) * (card.easeFactor || 2.5)) * 86400000;
    const slid = (card.nextReview || now) + bonusDays * 86400000;
    next.nextReview = Math.min(slid, realReviewReach);
  }
  const e = { ...entry, [skill]: next };
  e.lastSeen = Math.max(
    e.recall?.lastSeen || 0, e.reading?.lastSeen || 0, e.listening?.lastSeen || 0,
    e.production?.lastSeen || 0, e.writing?.lastSeen || 0,
  );
  return e;
};

// Shared SRS update for multi-meaning words (same hanzi, different meanings).
// For reading: apply same update to ALL siblings (same hanzi).
// For listening: apply same update to siblings with identical pinyin (skip polyphonics).
// recall and production are meaning-specific — NOT shared.
// allVocab: array of all vocab objects; hanziToIds: { hanzi → [id, ...] }
export const updateSrsSkillWithSiblings = (srsMap, vocabId, skill, quality, options = {}, allVocab, hanziToIds) => {
  const updated = { ...srsMap };
  // Update primary entry
  updated[vocabId] = updateSrsSkill(updated[vocabId], skill, quality, options);

  if (!allVocab || !hanziToIds) return updated;
  const vocab = allVocab.find(v => v.id === vocabId);
  if (!vocab) return updated;

  const siblingIds = (hanziToIds[vocab.hanzi] || []).filter(id => id !== vocabId);
  for (const sibId of siblingIds) {
    if (!updated[sibId] || !(updated[sibId].lastSeen > 0)) continue; // only update studied entries
    if (skill === 'reading') {
      updated[sibId] = updateSrsSkill(updated[sibId], skill, quality, options);
    } else if (skill === 'listening') {
      const sibVocab = allVocab.find(v => v.id === sibId);
      if (sibVocab && sibVocab.pinyin === vocab.pinyin) {
        updated[sibId] = updateSrsSkill(updated[sibId], skill, quality, options);
      }
    } else if (skill === 'phonetics') {
      // Phonetics shared across homophones (same pinyin = same sound patterns)
      const sibVocab = allVocab.find(v => v.id === sibId);
      if (sibVocab && sibVocab.pinyin === vocab.pinyin) {
        updated[sibId] = updateSrsSkill(updated[sibId], skill, quality, options);
      }
    }
    // recall and production are NOT shared
  }
  return updated;
};

// Get composite mastery level (0-5) for display purposes
export const getDisplayMastery = (entry) => {
  if (!entry) return 0;
  if (isMultiEntry(entry)) {
    // Mastery = average of core vocab skills + phonetics (if tested)
    const prodReps = (entry.production || newSrsCard()).repetitions;
    const phonTested = entry.phonetics && entry.phonetics.lastSeen > 0;
    const phonReps = phonTested ? entry.phonetics.repetitions : null;
    const divisor = phonReps !== null ? 5 : 4;
    const reps = Math.round((entry.recall.repetitions + entry.reading.repetitions + entry.listening.repetitions + prodReps + (phonReps || 0)) / divisor);
    return Math.min(5, Math.floor(reps / 2));
  }
  // Flat v6 card
  return Math.min(5, Math.floor((entry.repetitions || 0) / 2));
};

// ── Cross-word skill gap inference — learner profile ────────────────────────
// Aggregates per-word skill data into a normalized profile.
// Memoized on srsMap identity — O(1) on repeated calls with the same map.

const PROFILE_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const PROFILE_MAX_INTERVAL = 14; // 2-week mastery ceiling for normalization

let _profileCacheKey = null;
let _profileCacheData = null;

export const computeSkillProfile = (srsMap) => {
  if (_profileCacheKey === srsMap && _profileCacheData) return _profileCacheData;

  const sums = Object.fromEntries(PROFILE_SKILLS.map(s => [s, 0]));
  const counts = Object.fromEntries(PROFILE_SKILLS.map(s => [s, 0]));

  for (const entry of Object.values(srsMap)) {
    if (!entry || !isMultiEntry(entry) || !(entry.lastSeen > 0)) continue;
    for (const skill of PROFILE_SKILLS) {
      const card = entry[skill];
      // Count a track only once it's actually been TESTED, not merely seen.
      // markSeen() stamps lastSeen on the recall track of every introduced word
      // (the teach card) while leaving interval:0 — counting those would flood
      // recall's average with 0% data points no other skill collects, sinking
      // the score. A graded card always has nextReview > 0; a merely-seen one
      // never does, so this is the clean "has been reviewed" discriminator.
      if (!card || !(card.nextReview > 0)) continue;
      sums[skill] += Math.min(card.interval / PROFILE_MAX_INTERVAL, 1);
      counts[skill]++;
    }
  }

  const scores = {};
  for (const skill of PROFILE_SKILLS) {
    scores[skill] = counts[skill] > 0 ? +(sums[skill] / counts[skill]).toFixed(3) : 0;
  }

  const tested = PROFILE_SKILLS.filter(s => counts[s] > 0);
  const weakestSkill = tested.length > 0 ? tested.reduce((a, b) => scores[a] <= scores[b] ? a : b) : null;
  const strongestSkill = tested.length > 0 ? tested.reduce((a, b) => scores[a] >= scores[b] ? a : b) : null;

  const result = { ...scores, weakestSkill, strongestSkill };
  _profileCacheKey = srsMap;
  _profileCacheData = result;
  return result;
};

// ── Module-level memoisation caches ─────────────────────────────────────────
// These avoid re-scanning the full vocabulary array on back-to-back calls that
// receive the same object references (e.g. multiple selectStudyCardsMulti
// calls while the mode-picker is open, or repeated selectStudyCardsMulti calls
// during a session before any SRS rating has occurred).
//
// _getVocabStatic   keyed on allVocab identity — rebuilt once per vocab list.
//   Provides byHsk (Map<hsk, word[]>) for O(1) HSK-level look-ups.
//
// _getSrsIndex      keyed on (allVocab, srsMap) identity — rebuilt whenever
//   srsMap is replaced with a new object (i.e. after every card rating).
//   Provides: studied (words with lastSeen > 0), unseen (others),
//             unseenByHsk (Map<hsk, word[]> of unseen words only).

let _vocabStaticRef = null;
let _vocabStaticData = null;

const _getVocabStatic = (allVocab) => {
  if (_vocabStaticRef === allVocab && _vocabStaticData) return _vocabStaticData;
  const byHsk = new Map();
  for (const v of allVocab) {
    if (!byHsk.has(v.hsk)) byHsk.set(v.hsk, []);
    byHsk.get(v.hsk).push(v);
  }
  _vocabStaticRef = allVocab;
  _vocabStaticData = { byHsk };
  return _vocabStaticData;
};

let _srsIndexKey = null; // [allVocab, srsMap] tuple (compared by identity)
let _srsIndexData = null;

const _getSrsIndex = (allVocab, srsMap) => {
  if (_srsIndexKey && _srsIndexKey[0] === allVocab && _srsIndexKey[1] === srsMap && _srsIndexData) {
    return _srsIndexData;
  }
  const studied = [];
  const unseen = [];
  const unseenByHsk = new Map();
  for (const v of allVocab) {
    const entry = srsMap[v.id];
    if (entry && entry.lastSeen > 0) {
      studied.push(v);
    } else {
      unseen.push(v);
      if (!unseenByHsk.has(v.hsk)) unseenByHsk.set(v.hsk, []);
      unseenByHsk.get(v.hsk).push(v);
    }
  }
  _srsIndexKey = [allVocab, srsMap];
  _srsIndexData = { studied, unseen, unseenByHsk };
  return _srsIndexData;
};

// ── Study Smart Mix — session composition constants ──
// Core drills always appear; bonus drills are selected by which skill has the most overdue cards.
const CORE_RECALL_CAP      = 20;
const CORE_READING_CAP     = 15;
const CORE_LISTENING_CAP   = 12;
const BONUS_PRIMARY_CAP    = 8;
const BONUS_SECONDARY_CAP  = 6;
const MIN_BONUS_ELIGIBLE   = 3;
const DISCOVERY_ALLOWED_HSK_LEVELS = [1];
const CORE_REVIEW_MODES = ['activeRecall', 'reading', 'listening'];
const CORE_MODE_META = {
  activeRecall: { skill: 'recall', mode: 'activeRecall', weight: CORE_RECALL_CAP },
  reading: { skill: 'reading', mode: 'reading', weight: CORE_READING_CAP },
  listening: { skill: 'listening', mode: 'listening', weight: CORE_LISTENING_CAP },
};
const DISCOVERY_TYPE_PRIORITY = {
  verb: 0,
  noun: 1,
  adjective: 2,
  pronoun: 3,
  particle: 4,
  phrase: 5,
  number: 6,
  adverb: 7,
};
export const DISCOVERY_PRIORITY_IDS = [
  '我', '你', '是', '不', '人', '有', '这', '那', '好', '吃', '喝', '看',
  '大', '小', '一', '二', '三', '他', '她', '没', '在', '吗', '谢谢', '再见',
];

const getDiscoveryTypeKey = (vocab) => String(vocab?.type || 'unknown').trim().toLowerCase();

const compareDiscoveryFallback = (a, b) => {
  const hskDelta = (Number(a?.hsk) || 999) - (Number(b?.hsk) || 999);
  if (hskDelta !== 0) return hskDelta;
  const aTypeRank = DISCOVERY_TYPE_PRIORITY[getDiscoveryTypeKey(a)] ?? Number.MAX_SAFE_INTEGER;
  const bTypeRank = DISCOVERY_TYPE_PRIORITY[getDiscoveryTypeKey(b)] ?? Number.MAX_SAFE_INTEGER;
  if (aTypeRank !== bTypeRank) return aTypeRank - bTypeRank;
  const lenDelta = (a?.hanzi?.length || 99) - (b?.hanzi?.length || 99);
  if (lenDelta !== 0) return lenDelta;
  return String(a?.id || '').localeCompare(String(b?.id || ''));
};

const normalizeDiscoveryHskLevels = (levels) => {
  if (!Array.isArray(levels) || levels.length === 0) return DISCOVERY_ALLOWED_HSK_LEVELS;
  const normalized = levels
    .map((level) => Number(level))
    .filter((level, index, array) => Number.isInteger(level) && level >= 1 && level <= 6 && array.indexOf(level) === index)
    .sort((a, b) => a - b);
  return normalized.length > 0 ? normalized : DISCOVERY_ALLOWED_HSK_LEVELS;
};

const getDiscoveryPool = (unseenByHsk, excludedIds = new Set(), allowedHskLevels = DISCOVERY_ALLOWED_HSK_LEVELS) => {
  const pool = [];
  for (const hsk of normalizeDiscoveryHskLevels(allowedHskLevels)) {
    for (const vocab of unseenByHsk.get(hsk) || []) {
      if (!excludedIds.has(vocab.id)) pool.push(vocab);
    }
  }
  return pool;
};

const pickDiscoveryWords = (unseenByHsk, excludedIds = new Set(), limit = 0, allowedHskLevels = DISCOVERY_ALLOWED_HSK_LEVELS) => {
  if (limit <= 0) return [];
  const pool = getDiscoveryPool(unseenByHsk, excludedIds, allowedHskLevels);
  if (pool.length === 0) return [];

  const takenPriorityIds = new Set();
  const priorityCandidates = DISCOVERY_PRIORITY_IDS.map((hanzi) => {
    const match = pool
      .filter(vocab => !takenPriorityIds.has(vocab.id) && vocab.hanzi === hanzi)
      .sort(compareDiscoveryFallback)[0];
    if (match) takenPriorityIds.add(match.id);
    return match || null;
  }).filter(Boolean);

  const fallbackCandidates = pool
    .filter(vocab => !takenPriorityIds.has(vocab.id))
    .sort(compareDiscoveryFallback);

  const picks = [];
  const pickedIds = new Set();
  const usedTypes = new Set();

  const takeUniqueTypes = (candidates) => {
    for (const vocab of candidates) {
      if (pickedIds.has(vocab.id)) continue;
      const typeKey = getDiscoveryTypeKey(vocab);
      if (usedTypes.has(typeKey)) continue;
      picks.push(vocab);
      pickedIds.add(vocab.id);
      usedTypes.add(typeKey);
      if (picks.length >= limit) return true;
    }
    return false;
  };

  const takeAny = (candidates) => {
    for (const vocab of candidates) {
      if (pickedIds.has(vocab.id)) continue;
      picks.push(vocab);
      pickedIds.add(vocab.id);
      if (picks.length >= limit) return true;
    }
    return false;
  };

  if (takeUniqueTypes(priorityCandidates)) return picks;
  if (takeAny(priorityCandidates)) return picks;
  if (takeUniqueTypes(fallbackCandidates)) return picks;
  takeAny(fallbackCandidates);
  return picks;
};

const allocateWeightedReviewCounts = (total) => {
  const allocation = { activeRecall: 0, reading: 0, listening: 0 };
  if (total <= 0) return allocation;
  const modes = CORE_REVIEW_MODES.map(mode => ({
    mode,
    weight: CORE_MODE_META[mode].weight,
  }));
  const totalWeight = modes.reduce((sum, item) => sum + item.weight, 0);
  let assigned = 0;
  const remainders = modes.map(({ mode, weight }) => {
    const raw = (total * weight) / totalWeight;
    const whole = Math.floor(raw);
    allocation[mode] = whole;
    assigned += whole;
    return { mode, remainder: raw - whole, weight };
  });
  remainders.sort((a, b) => (b.remainder - a.remainder) || (b.weight - a.weight));
  for (let i = 0; assigned < total; i += 1) {
    allocation[remainders[i % remainders.length].mode] += 1;
    assigned += 1;
  }
  return allocation;
};

/**
 * Canonical "does this skill track owe a review right now?" test, operating on a
 * single skill sub-card.
 *
 * THE one definition of due. The UI counters in data.js (dueCount, dueBySkill,
 * dueTomorrowCount) used to inline their own copy that additionally required
 * `nextReview` to be truthy, so a track with repetitions>0 and nextReview===0
 * was due to the session builder but invisible to Home and the drill picker —
 * "0 due" on screen while the session served reviews. That state is reachable:
 * healSrsCard() resets a NaN/negative nextReview to 0 without touching
 * repetitions, and toMultiEntry() carries a legacy flat card's reps onto tracks
 * whose nextReview is 0. A studied track with no scheduled date is review debt,
 * so it reads as due — matching what the session actually serves.
 *
 * A track that has never been successfully reviewed (repetitions===0) carries no
 * debt: its default nextReview of 0 must NOT read as due. This matters because
 * tale reading marks a word seen (lastSeen>0, so it joins `studied`) while
 * leaving every track at reps 0; without the guard those words would inflate the
 * due count and suppress new-word discovery (the throttle keys on dueCount).
 */
export const isSkillCardDue = (card, now = Date.now()) => {
  if (!card || typeof card !== 'object') return false;
  if ((card.repetitions || 0) === 0) return false;
  return !card.nextReview || card.nextReview <= now;
};

const isSkillDue = (entry, skill, now) => isSkillCardDue(getSkillCard(entry, skill), now);

// ── Skill → preferred drill type mapping ──
// Used to bias card ordering so words with a given weakest skill surface first
// in the drill slot that exercises that skill.
export const drillTypeForSkill = {
  recall:      'activeRecall',
  reading:     'reading',
  listening:   'listening',
  production:  'production',
  writing:     'writing',
  phonetics:   'phonetics',
};

// Returns the skill name with the lowest SRS interval among studied skills,
// or null if the word has no SRS entry or hasn't been studied yet.
// A skill is "studied" when it has at least one repetition recorded.
export const getWeakestSkill = (wordId, srsMap) => {
  const entry = srsMap[wordId];
  if (!entry) return null;
  const skills = Object.keys(drillTypeForSkill);
  let weakest = null;
  let lowestInterval = Infinity;
  for (const skill of skills) {
    const card = entry[skill];
    if (!card || (card.repetitions || 0) === 0) continue;
    if (card.interval < lowestInterval) {
      lowestInterval = card.interval;
      weakest = skill;
    }
  }
  return weakest;
};

const countOccurrences = (text, needle) => {
  if (!text || !needle) return 0;
  let count = 0;
  let idx = 0;
  while (idx <= text.length - needle.length) {
    const pos = text.indexOf(needle, idx);
    if (pos === -1) break;
    count++;
    idx = pos + needle.length;
  }
  return count;
};

const getPrimaryGloss = (english = '') => english.split(/[,;]/)[0]?.trim() || english;

// ============================================================
// COMPREHENSIBLE-INPUT SCORER (Krashen i+1)
// ============================================================
// Given a sentence's coverage (from the sentence-vocab index) and the learner's
// studied set, return a preference score in [0, 1]: higher = more comprehensible
// (the learner already knows almost every word except the drill target).
//
//   knownRatio = |{studied vocabIds}| / |{vocabIds excluding the target word}|
//   A word counts as studied if ANY of its sense-IDs is in the studied set,
//   which is exactly why the index over-includes sense-IDs per surface form.
//   The drill target is EXEMPT — it's the thing being taught, so it neither
//   helps nor hurts the ratio.
//   unknownCount (CJK tokens matching no HSK 1–3 word) is the strongest drag on
//   comprehensibility, so each out-of-vocab token applies a multiplicative
//   penalty.
//
// This is a PREFERENCE, not a filter. When `coverage` is null (index not loaded
// or sentence not indexed) it returns a neutral score so a stable sort leaves
// today's ordering untouched — a drill is never starved.
const UNKNOWN_TOKEN_PENALTY = 0.35; // each out-of-vocab token multiplies score by (1 - this), floored
export const NEUTRAL_INPUT_SCORE = 0.5;    // score used when coverage is unavailable

// coverage: { ids: string[], unknownCount: number } | null
// studiedIds: Set<string> of vocab ids with lastSeen > 0
// targetId: the drill's own word id (exempt from the known requirement)
// Exported as `comprehensibleInputScore` (a.k.a. the knownRatio scorer).
export const comprehensibleInputScore = (coverage, studiedIds, targetId) => {
  if (!coverage || !Array.isArray(coverage.ids)) return NEUTRAL_INPUT_SCORE;
  // Exempt the target word's own id from both numerator and denominator.
  const others = coverage.ids.filter(id => id !== targetId);
  let ratio;
  if (others.length === 0) {
    // Sentence is just the target (+ non-vocab glue) → maximally comprehensible.
    ratio = 1;
  } else {
    const known = others.reduce((n, id) => (studiedIds.has(id) ? n + 1 : n), 0);
    ratio = known / others.length;
  }
  const unknown = Math.max(0, coverage.unknownCount || 0);
  // Multiplicative, monotonically decreasing penalty; never negative.
  const penalty = Math.pow(1 - UNKNOWN_TOKEN_PENALTY, unknown);
  return ratio * penalty;
};

// Convenience: score an exampleSentences[word.id] entry by its array index using
// the loaded sync index. Returns NEUTRAL_INPUT_SCORE when the index isn't ready.
const scoreSentenceByIndex = (wordId, sentenceIndex, studiedIds, getCoverage = getLoadedSentenceVocab) => {
  const coverage = getCoverage(wordId, sentenceIndex);
  return comprehensibleInputScore(coverage, studiedIds, wordId);
};

// Build the studied-id set (lastSeen > 0) once per pool build. Memo-free: pool
// builders already iterate srsMap, and this keeps the scorer a pure function.
// Exported so render-time pickers (Study.jsx) can build the same set from the
// session's frozen srsMap snapshot.
export const buildStudiedIdSet = (srsMap) => {
  const set = new Set();
  for (const id in srsMap) {
    if (srsMap[id]?.lastSeen > 0) set.add(id);
  }
  return set;
};

// ============================================================
// EXAMPLE-SENTENCE VARIETY (anti-memorisation)
// ============================================================
// Every picker below used to end its comparator on `a.i - b.i`, so among
// candidates the scorer rates EQUALLY — the common case, and the ONLY case
// before the comprehensible-input index loads or once everything relevant is
// studied — the lowest array index always won. A word's example was therefore
// the same string forever, and learners started RECALLING the example instead of
// reading it. Growing the pool per meaning doesn't help while the final tiebreak
// is deterministic: sentence 0 still wins every time.
//
// The fix leaves the pedagogy intact. The ordering — hard contains-hanzi tier,
// then Krashen i+1 score, then the length preference — is untouched, and only
// the leading group of candidates that are genuinely COMPARABLE (same hard tier,
// i+1 within CI_TIE_TOLERANCE of the leader, soft key within its own tolerance)
// gets rotated. A less comprehensible sentence is never promoted for variety's
// sake; with a pool of one, behaviour is identical to before.
//
// Why a SEEDED rotation and not `Math.random()` at the pick site: one word must
// resolve to the SAME sentence from every call site inside one session — the
// pool-building renderability gate, the card that displays it, the runner's
// cardExampleSentence (which feeds the E-key audio fallback) and every re-render
// of that card. A raw random would let a card show one sentence and speak
// another, or reshuffle the text on each render. So the pick is a pure function
// of (variety key, session salt): fixed for the session, different next session.

// How close two i+1 scores must be to count as "comparable". Scores are known-
// ratios in [0,1]; a single out-of-vocab token already costs 35% (see
// UNKNOWN_TOKEN_PENALTY), so this band never lets a genuinely harder sentence in
// — it only absorbs rounding-scale differences.
export const CI_TIE_TOLERANCE = 0.05;
// How close two length-based soft keys must be to count as comparable (chars).
export const LEN_TIE_TOLERANCE = 4;

let varietySalt = (Math.random() * 0xffffffff) >>> 0;

// Re-seed the rotation. Called once per session when the card pool is built
// (pickPool), so a learner meets different examples next time round. Tests pass
// an explicit salt to pin the pick; `getSentenceVarietySalt` reads it back.
export const rerollSentenceVariety = (salt) => {
  varietySalt = salt === undefined ? (Math.random() * 0xffffffff) >>> 0 : (salt >>> 0);
  return varietySalt;
};
export const getSentenceVarietySalt = () => varietySalt;

// FNV-1a over the key, seeded with the session salt: cheap, well-mixed for the
// short keys we use, and stable for as long as the salt is.
const varietyHash = (key) => {
  let h = (0x811c9dc5 ^ varietySalt) >>> 0;
  const s = String(key);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

// Same hash, exported for drills that rotate a NON-sentence bank on the session
// salt (Register's curated near-synonym items). Same contract as the sentence
// pickers: stable for as long as the pool is on screen, so a gate, its card and
// the runner all resolve one word to the same item; re-rolled once per session.
export const sessionVarietyHash = (key) => varietyHash(key);

// Rotate the leading (comparable) group so a different member leads, keeping the
// group's internal order otherwise — callers that walk the list looking for a
// candidate that passes a further check still see every option. Pure: returns a
// new array.
const rotateLeadingGroup = (sorted, cut, key) => {
  if (cut < 2) return sorted;
  const off = varietyHash(key) % cut;
  return [...sorted.slice(off, cut), ...sorted.slice(0, off), ...sorted.slice(cut)];
};

// Size of the leading group in an already-sorted candidate list: entries that
// match the leader on the hard key and sit within tolerance on the soft keys.
// `soft` is optional (an ascending "worse is bigger" key, e.g. sentence length).
const leadingGroupSize = (sorted, { hard = null, soft = null, softTolerance = 0 } = {}) => {
  const lead = sorted[0];
  const leadHard = hard ? hard(lead) : 0;
  const leadSoft = soft ? soft(lead) : 0;
  let cut = 1;
  while (cut < sorted.length) {
    const e = sorted[cut];
    if (hard && hard(e) !== leadHard) break;
    if (e.ci < lead.ci - CI_TIE_TOLERANCE) break;
    if (soft && soft(e) > leadSoft + softTolerance) break;
    cut++;
  }
  return cut;
};

// ============================================================
// GENERIC comprehensible-input sentence picker (reading / listen-sentence)
// ============================================================
// Orders a word's example array best-first, preferring the sentence the learner
// can most comprehend (Krashen i+1), then rotates the comparable leading group
// so the same sentence isn't served forever (see the variety block above).
//
//   entries      : the resolved sentence array (e.g. sentences[word.id]).
//   headword     : the index key those entries live under (== word.id normally;
//                  pass the hanzi when the array was resolved via the hanzi key).
//   targetHanzi  : the drilled word's hanzi (for the contains-hanzi preference
//                  and target-word exemption in scoring).
//   studiedIds   : Set of studied vocab ids, or null → every score is neutral,
//                  which makes the whole pool one comparable group (pure variety).
//   preferContains: when true, sentences that contain targetHanzi rank above
//                   those that don't, and the two tiers NEVER mix.
//   requireContains: hard filter — drop sentences without targetHanzi entirely.
//   variety      : a purpose tag ('reading', 'cloze', …) folded into the rotation
//                  key so two different drills on the same word in the same
//                  session don't lock onto the same example.
//
// Returns the ordered sentence objects (best first), or [] when nothing
// qualifies. Callers that need a single sentence use pickComprehensibleSentence;
// callers with an extra post-pick constraint (cloze blanking, tile segmentation)
// walk the list and take the first that passes, so variety never starves a drill.
export const orderComprehensibleSentences = (
  entries,
  { headword, targetHanzi, studiedIds = null, preferContains = false, requireContains = false, variety = '' } = {},
) => {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const contains = (s) => !!(s?.zh && targetHanzi && s.zh.includes(targetHanzi));
  let scored = entries.map((s, i) => ({
    s,
    i,
    rank: preferContains && contains(s) ? 1 : 0,
    // Neutral (0.5) for every sentence when the index isn't loaded or no studied
    // set was passed, so the i+1 preference simply doesn't fire — a drill is
    // never starved, and the whole pool stays comparable.
    ci: studiedIds ? scoreSentenceByIndex(headword, i, studiedIds) : NEUTRAL_INPUT_SCORE,
  }));
  if (requireContains) {
    scored = scored.filter(({ s }) => contains(s));
    if (scored.length === 0) return [];
  }
  const sorted = scored.sort((a, b) =>
    (b.rank - a.rank)      // (optional) contains-hanzi first — a HARD tier
    || (b.ci - a.ci)       // then most comprehensible
    || (a.i - b.i)         // then original order (stable within the group)
  );
  const cut = leadingGroupSize(sorted, { hard: (e) => e.rank });
  return rotateLeadingGroup(sorted, cut, `${headword}|${variety}`).map(e => e.s);
};

// The single best sentence — the head of the ordered list above, or null.
export const pickComprehensibleSentence = (entries, opts = {}) =>
  orderComprehensibleSentences(entries, opts)[0] || null;

// Exported for direct testing of the comprehensible-input sentence preference.
export const pickSentenceShadowSentence = (word, exampleSentences, { preferShort = false, studiedIds = null } = {}) => {
  const entries = exampleSentences?.[word.id] || [];
  if (!entries.length) return null;
  // Keep the original array position so we can look the sentence up in the
  // comprehensible-input index (keyed by sentenceKey(word.id, arrayIndex)).
  // Comprehensible-input preference: higher = learner knows more of the sentence.
  // Neutral (0.5) for every sentence when the index isn't loaded, so ties fall
  // straight through to the length ordering — and then to the variety rotation.
  const withIdx = entries.map((s, i) => ({
    s,
    i,
    ci: studiedIds ? scoreSentenceByIndex(word.id, i, studiedIds) : NEUTRAL_INPUT_SCORE,
  }));
  const exactOnce = withIdx.filter(({ s }) => countOccurrences(s.zh, word.hanzi) === 1 && !isWordOnlyExample(s.zh, word.hanzi));
  const key = `${word.id}|shadow`;
  const preferredMax = preferShort ? 10 : 18;
  const preferred = exactOnce
    .filter(({ s }) => s.zh.length >= 5 && s.zh.length <= preferredMax)
    .sort((a, b) => (b.ci - a.ci) || (a.s.zh.length - b.s.zh.length) || (a.i - b.i));
  if (preferred.length > 0) {
    // Every candidate here already sits inside the preferred length band, so
    // "shortest" is a soft nudge — anything within LEN_TIE_TOLERANCE of it is an
    // equally good thing to shadow.
    const cut = leadingGroupSize(preferred, { soft: (e) => e.s.zh.length, softTolerance: LEN_TIE_TOLERANCE });
    return rotateLeadingGroup(preferred, cut, key)[0].s;
  }
  const targetLength = preferShort ? 8 : 11;
  const penalty = (e) => Math.abs(e.s.zh.length - targetLength);
  const fallback = exactOnce
    .filter(({ s }) => s.zh.length >= 4)
    .sort((a, b) =>
      (b.ci - a.ci) || (penalty(a) - penalty(b)) || (a.s.zh.length - b.s.zh.length) || (a.i - b.i));
  if (fallback.length === 0) return null;
  const cut = leadingGroupSize(fallback, { soft: penalty, softTolerance: LEN_TIE_TOLERANCE });
  return rotateLeadingGroup(fallback, cut, key)[0].s;
};

const resolveNounMwKeys = (word, nounMW) => nounMW?.[word.id] || nounMW?.[word.hanzi] || null;

const LIANG_FRIENDLY_MW = new Set([
  'ge', 'zhi3', 'tiao', 'zhang', 'ben', 'ba', 'jian4', 'bei', 'ping', 'kuai',
  'shuang', 'liang', 'tai', 'wei', 'jian1', 'suo', 'jia', 'zuo', 'ke', 'duo',
  'feng', 'fen4', 'zhi1', 'shou', 'pian', 'bu4', 'jia4', 'fu', 'tao', 'pian4',
  'ke4', 'li', 'pan', 'wan', 'dai', 'he', 'shan', 'mian', 'zhan',
]);

const buildClassifierChunkCard = (word, nounMW, mwDefs) => {
  const mwKeys = resolveNounMwKeys(word, nounMW);
  if (!mwKeys?.length) return null;
  const mwKey = mwKeys[0];
  const mw = mwDefs?.[mwKey];
  if (!mw) return null;

  const roll = Math.random();
  const useLiang = LIANG_FRIENDLY_MW.has(mwKey);
  const numeral = useLiang && roll < 0.2
    ? { hz: '两', py: 'liǎng', en: 'two', spanish: 'dos' }
    : roll < 0.32
      ? { hz: '三', py: 'sān', en: 'three', spanish: 'tres' }
      : { hz: '一', py: 'yī', en: 'one', spanish: 'uno' };

  return {
    ...word,
    _drillType: 'classifierChunk',
    _chunkHanzi: `${numeral.hz}${mw.hz}${word.hanzi}`,
    _chunkPinyin: `${numeral.py} ${mw.py} ${word.pinyin}`,
    _chunkGloss: `${numeral.en} ${getPrimaryGloss(word.english)}`,
    _chunkGlossSpanish: `${numeral.spanish} ${(word.spanish || word.english || '').split(/[,;]/)[0].trim()}`,
    _mwAnswer: mw,
    _numeral: numeral,
  };
};

// Build one bonus batch for the given drill type.
// The card pool is sorted most-overdue-first for srsMap-backed skills.
// Returns { skill, mode, cards } or null if not enough eligible cards.
const buildBonusBatch = (type, studied, srsMap, coreIds, now, drillData, allVocab, cap, options = {}) => {
  const { preferShortSentenceShadow = false } = options;
  // Studied-id set for the comprehensible-input scorer; built lazily so it's
  // only paid for on the sentence-backed drill types that actually use it.
  let _studiedIds = null;
  const studiedIds = () => (_studiedIds ??= buildStudiedIdSet(srsMap));
  switch (type) {
    case 'writing': {
      const complexityScore = (v) => v.hanzi.length * 20 + (v.hsk || 5);
      const radicalKeys = drillData?.radicalDefs ? new Set(
        Object.values(drillData.radicalDefs).map(d => d.form || d.hz).filter(Boolean)
      ) : new Set();
      const isEligible = (v, entry) => {
        if (!entry || entry.lastSeen === 0) return false;
        const len = v.hanzi.length;
        if (len === 1) return true;
        return (entry.recall?.repetitions || 0) >= len;
      };
      // Unique hanzi pool. The OLD floor (max(8, cap/3)) drew only a tiny fixed
      // set; combined with complexity-ascending ordering it re-served the same
      // simplest chars every session. We now draw a generous window — up to `cap`
      // distinct chars — selected least-recently-written-first (see sort below).
      // Because selection is keyed on writing-track lastSeen, the window slides:
      // once you practise these chars they sink to the bottom and the next-stalest
      // rotate in. Bounded by `cap` (not the whole vocab) so ordering stays the
      // real lever and we don't generate cards for hundreds of words per session.
      const uniqueCap = Math.max(cap, Math.ceil(cap / 3));
      const rawPool = studied
        .filter(v => !coreIds.has(v.id) && isEligible(v, srsMap[v.id]))
        .map(v => {
          const wCard = getSkillCard(srsMap[v.id], 'writing');
          // Least-recently-written first: a never-written char (lastSeen 0) sorts
          // earliest so brand-new hanzi earn their first writing rep, then the
          // longest-ago-practiced cycle back in. This replaces the old
          // complexity-ascending primary sort that froze the pool on the same chars.
          const lastWritten = wCard.lastSeen || 0;
          const overdueDays = wCard.lastSeen === 0 ? 9999 : (now - (wCard.nextReview || 0)) / 86400000;
          const isRadical = radicalKeys.has(v.hanzi);
          const weakSkillBonus = getWeakestSkill(v.id, srsMap) === 'writing' ? 1 : 0;
          return { v, complexity: complexityScore(v) - (isRadical ? 5 : 0), lastWritten, overdueDays, weakSkillBonus };
        })
        .sort((a, b) =>
          (b.weakSkillBonus - a.weakSkillBonus) ||           // writing is the weakest skill → prioritise
          (a.lastWritten - b.lastWritten) ||                 // least-recently-written first (0 = never → earliest)
          (a.complexity - b.complexity) ||                   // mild tiebreak: simpler chars first
          (b.overdueDays - a.overdueDays));                  // then most overdue

      // Deduplicate by hanzi
      const hanziSeen = new Map();
      for (const item of rawPool) {
        if (!hanziSeen.has(item.v.hanzi)) hanziSeen.set(item.v.hanzi, item);
        if (hanziSeen.size >= uniqueCap) break;
      }
      if (hanziSeen.size === 0) return null;

      const allRadNames = drillData?.radicalDefs ? Object.keys(drillData.radicalDefs) : [];
      // One bucket of candidate cards per hanzi, kept in `hanziSeen`'s rotation
      // order (least-recently-written / never-written first). We round-robin
      // across these buckets when capping so higher-priority hanzi are always
      // represented before lower-priority ones get a 2nd/3rd card — a global
      // shuffle-then-slice could otherwise drop the stalest char entirely.
      const perHanzi = [];

      for (const item of hanziSeen.values()) {
        const allIds = studied.filter(v => v.hanzi === item.v.hanzi).map(v => v.id);
        const base = { ...item.v, _drillType: 'writing', _allIds: allIds };
        // First entry is ALWAYS the animate card (the always-present subtype),
        // so a single-card-per-hanzi cap still yields a valid writing card. The
        // extra subtypes below are shuffled for variety but never displace it.
        const animateCard = { ...base, _writingSubtype: 'animate' };
        const extraCards = [];
        const cards = extraCards; // subtypes 2–4 push here; animate stays first

        // ── 2. charPick — meaning/pinyin → tap correct hanzi ─────────────────
        {
          const hsk = item.v.hsk || 1;
          const distractors = [];
          // Prefer visually confusable chars
          if (drillData?.confusableMap) {
            for (const ch of item.v.hanzi) {
              const confSet = drillData.confusableMap.get(ch);
              if (confSet) {
                for (const cf of confSet) {
                  const match = studied.find(v => v.hanzi === cf);
                  if (match && match.id !== item.v.id && !distractors.some(d => d.id === match.id)) distractors.push(match);
                  if (distractors.length >= 3) break;
                }
              }
              if (distractors.length >= 3) break;
            }
          }
          // Fill remainder with same-length same-HSK studied words
          if (distractors.length < 3) {
            const fill = studied
              .filter(v => v.id !== item.v.id && v.hanzi.length === item.v.hanzi.length && Math.abs((v.hsk || 1) - hsk) <= 1 && !distractors.some(d => d.id === v.id))
              .sort(() => Math.random() - 0.5);
            for (const p of fill) { distractors.push(p); if (distractors.length >= 3) break; }
          }
          if (distractors.length >= 3) {
            cards.push({ ...base, _writingSubtype: 'charPick', _distractors: distractors.slice(0, 3) });
          }
        }

        // ── 3. radicalSpot — hanzi shown → pick its radical component ─────────
        if (drillData?.getRadicalsForChar && drillData?.radicalDefs) {
          const radNames = drillData.getRadicalsForChar(item.v.hanzi[0]);
          if (radNames?.length > 0) {
            const targetName = radNames[Math.floor(Math.random() * radNames.length)];
            const targetDef = drillData.radicalDefs[targetName];
            if (targetDef) {
              const wrongOpts = allRadNames
                .filter(n => !radNames.includes(n))
                .map(n => drillData.radicalDefs[n])
                .filter(r => r && (r.form || r.hz))
                .sort(() => Math.random() - 0.5)
                .slice(0, 3)
                .map(r => ({ ...r, _isCorrect: false }));
              if (wrongOpts.length >= 3) {
                const radicalOptions = [{ ...targetDef, _isCorrect: true }, ...wrongOpts].sort(() => Math.random() - 0.5);
                cards.push({ ...base, _writingSubtype: 'radicalSpot', _radicalOptions: radicalOptions });
              }
            }
          }
        }

        // ── 4. componentBuild — tap shuffled tiles to assemble the word ───────
        {
          let components = null;
          // Multi-char words → constituent characters from WORD_BREAKDOWN
          if (item.v.hanzi.length > 1 && drillData?.wordBreakdown?.[item.v.hanzi]) {
            const wb = drillData.wordBreakdown[item.v.hanzi];
            if (wb.length >= 2) components = wb.map(c => ({ char: c.char, meaning: c.meaning }));
          }
          // Single chars → radical components (need ≥2)
          if (!components && item.v.hanzi.length === 1 && drillData?.getRadicalsForChar && drillData?.radicalDefs) {
            const rn = drillData.getRadicalsForChar(item.v.hanzi[0]);
            if (rn?.length >= 2) {
              const comps = rn.map(n => drillData.radicalDefs[n]).filter(r => r && (r.form || r.hz)).map(r => ({ char: r.form || r.hz, meaning: r.meaning }));
              if (comps.length >= 2) components = comps;
            }
          }
          if (components) {
            const correctSet = new Set(components.map(c => c.char));
            // Build 2 decoys from radicals or studied single-char vocab
            const decoys = [];
            for (const rk of allRadNames.sort(() => Math.random() - 0.5)) {
              const rd = drillData.radicalDefs[rk];
              const ch = rd?.form || rd?.hz;
              if (ch && !correctSet.has(ch) && !decoys.some(d => d.char === ch)) { decoys.push({ char: ch, meaning: rd.meaning, _isCorrect: false }); }
              if (decoys.length >= 2) break;
            }
            if (decoys.length < 2) {
              for (const sc of studied.filter(v => v.hanzi.length === 1 && !correctSet.has(v.hanzi)).sort(() => Math.random() - 0.5)) {
                decoys.push({ char: sc.hanzi, meaning: sc.english?.split(/[,;]/)[0] || '', _isCorrect: false });
                if (decoys.length >= 2) break;
              }
            }
            const componentOptions = [...components.map(c => ({ ...c, _isCorrect: true })), ...decoys].sort(() => Math.random() - 0.5);
            cards.push({ ...base, _writingSubtype: 'componentBuild', _components: components, _componentOptions: componentOptions });
          }
        }

        // animate first, then the extra subtypes shuffled for variety.
        perHanzi.push([animateCard, ...extraCards.sort(() => Math.random() - 0.5)]);
      }

      // Round-robin across hanzi in rotation order: one card per hanzi per pass,
      // looping until `cap` is reached or every bucket is exhausted. This keeps
      // the rotation priority — as long as cap ≥ distinct eligible hanzi, every
      // hanzi (including the never-written one) contributes at least its animate
      // card — while still mixing subtypes so a session isn't monotonous.
      const finalCards = [];
      let pass = 0;
      let added = true;
      while (finalCards.length < cap && added) {
        added = false;
        for (const bucket of perHanzi) {
          if (finalCards.length >= cap) break;
          if (pass < bucket.length) {
            finalCards.push(bucket[pass]);
            added = true;
          }
        }
        pass += 1;
      }
      return { skill: 'writing', mode: 'writing', cards: finalCards };
    }

    case 'phonetics': {
      if (!drillData?.phoneticsUnlocked) return null;
      if (!drillData?.tonePairs?.length && !drillData?.soundConfusionPairs?.length) return null;
      const phonCards = [];
      if (drillData.tonePairs?.length) {
        const shuffled = [...drillData.tonePairs].sort(() => Math.random() - 0.5);
        for (const pair of shuffled) {
          if (phonCards.length >= Math.floor(cap / 2)) break;
          const words = [...pair.words].sort(() => Math.random() - 0.5);
          const [wordA, wordB] = words;
          const targetId = Math.random() < 0.5 ? 'wordA' : 'wordB';
          phonCards.push({
            id: wordA.id, hanzi: wordA.hanzi, english: wordA.english, pinyin: wordA.pinyin,
            hsk: wordA.hsk || 0, _drillType: 'phonetics',
            _phonCard: { type: 'toneDiscrim', wordA, wordB, targetId, typeLabel: `${wordA.hanzi} (${wordA.pinyin}) vs ${wordB.hanzi} (${wordB.pinyin})` },
            _secondaryId: wordB.id,
          });
        }
      }
      if (drillData.soundConfusionPairs?.length) {
        const shuffled = [...drillData.soundConfusionPairs].sort(() => Math.random() - 0.5);
        for (const pair of shuffled) {
          if (phonCards.length >= cap) break;
          const { wordA, wordB, typeLabel, tip } = pair;
          const targetId = Math.random() < 0.5 ? 'wordA' : 'wordB';
          phonCards.push({
            id: wordA.id, hanzi: wordA.hanzi, english: wordA.english, pinyin: wordA.pinyin,
            hsk: wordA.hsk || 0, _drillType: 'phonetics',
            _phonCard: { type: 'soundConfusion', wordA, wordB, targetId, typeLabel, tip },
            _secondaryId: wordB.id,
          });
        }
      }
      if (drillData.sandhiUnlocked && drillData.sandhiPairs?.length > 0) {
        const pair = drillData.sandhiPairs[Math.floor(Math.random() * drillData.sandhiPairs.length)];
        phonCards.push({ id: pair.id, hanzi: pair.hanzi, english: pair.english, pinyin: pair.writtenPinyin, hsk: 0, _drillType: 'phonetics', _phonCard: pair });
      }
      if (drillData.sandhiUnlocked && drillData.sandhiRules?.length > 0) {
        const rule = drillData.sandhiRules[Math.floor(Math.random() * drillData.sandhiRules.length)];
        phonCards.push({ id: rule.id, hanzi: rule.combinedHanzi, english: rule.contextEnglish, pinyin: rule.writtenPinyin, hsk: 0, _drillType: 'phonetics', _phonCard: rule });
      }
      if (phonCards.length === 0) return null;
      return { skill: 'phonetics', mode: 'phonetics', cards: phonCards };
    }

    case 'sentenceShadow': {
      if (!drillData?.exampleSentences) return null;
      const { exampleSentences } = drillData;
      const shadowOpts = { preferShort: preferShortSentenceShadow, studiedIds: studiedIds() };
      const pool = studied
        .filter(v => !coreIds.has(v.id) && pickSentenceShadowSentence(v, exampleSentences, shadowOpts))
        .map(v => ({
          v,
          sentence: pickSentenceShadowSentence(v, exampleSentences, shadowOpts),
          overdueDays: (now - (getSkillCard(srsMap[v.id], 'production').nextReview || 0)) / 86400000,
          weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'production' ? 1 : 0,
        }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      return {
        skill: 'production',
        mode: 'sentenceShadow',
        cards: pool.map(({ v, sentence }) => ({ ...v, _drillType: 'sentenceShadow', _sentence: sentence })),
      };
    }

    case 'production': {
      const pool = studied
        .filter(v => !coreIds.has(v.id))
        .map(v => {
          const card = getSkillCard(srsMap[v.id], 'production');
          return { v, overdueDays: (now - (card.nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'production' ? 1 : 0 };
        })
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      return { skill: 'production', mode: 'production', cards: pool.map(s => s.v).sort(() => Math.random() - 0.5) };
    }

    case 'cloze': {
      if (!drillData?.exampleSentences) return null;
      const { exampleSentences } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && exampleSentences[v.id]?.some(s => s.zh.includes(v.hanzi) && s.zh.length >= 4 && !isWordOnlyExample(s.zh, v.hanzi)))
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'production').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'production' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      const clozeStudied = studiedIds();
      const cards = pool.map(s => {
        // Carry the original array index for the comprehensible-input lookup.
        const sents = exampleSentences[s.v.id]
          .map((st, i) => ({ st, i }))
          .filter(({ st }) => st.zh.includes(s.v.hanzi) && st.zh.length >= 4 && !isWordOnlyExample(st.zh, s.v.hanzi));
        const sorted = [...sents].sort((a, b) => {
          // Prefer sentences the learner can already mostly read (i+1). Neutral
          // when the index isn't loaded → falls through to the original ordering.
          const ciDelta = scoreSentenceByIndex(s.v.id, b.i, clozeStudied) - scoreSentenceByIndex(s.v.id, a.i, clozeStudied);
          if (ciDelta) return ciDelta;
          const aCount = a.st.zh.split(s.v.hanzi).length - 1;
          const bCount = b.st.zh.split(s.v.hanzi).length - 1;
          if (aCount === 1 && bCount !== 1) return -1;
          if (bCount === 1 && aCount !== 1) return 1;
          return (a.st.zh.length - b.st.zh.length) || (a.i - b.i);
        });
        return { ...s.v, _drillType: 'cloze', _sentence: sorted[0].st };
      });
      return { skill: 'production', mode: 'cloze', cards };
    }

    case 'charMeaning': {
      if (!drillData?.wordBreakdown) return null;
      const { wordBreakdown } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && v.hanzi.length >= 2 && wordBreakdown[v.hanzi]?.length >= 2)
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'reading').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'reading' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      const cards = pool.map(s => {
        const bd = wordBreakdown[s.v.hanzi];
        const targetIdx = Math.floor(Math.random() * bd.length);
        return { ...s.v, _drillType: 'charMeaning', _breakdown: bd, _targetChar: bd[targetIdx], _targetIdx: targetIdx };
      });
      return { skill: 'reading', mode: 'charMeaning', cards };
    }

    case 'antonym': {
      if (!drillData?.antonymMap || !drillData?.vocabById) return null;
      const { antonymMap, vocabById } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && antonymMap.has(v.id) && antonymMap.get(v.id).some(id => srsMap[id]?.lastSeen > 0))
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'reading').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'reading' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      const cards = pool.map(s => {
        const antIds = antonymMap.get(s.v.id) || [];
        const studiedAnt = antIds.map(id => vocabById[id]).find(a => a && srsMap[a.id]?.lastSeen > 0);
        return { ...s.v, _drillType: 'antonym', _antonymVocab: studiedAnt || vocabById[antIds[0]] };
      }).filter(c => c._antonymVocab);
      return { skill: 'reading', mode: 'antonym', cards };
    }

    case 'synonym': {
      // Synonym drill: short ↔ long form pairs (the "Mutant" vocabulary concept).
      // Generates cards in both directions: Long→Short and Short→Long.
      // Requires both forms to be studied (in srsMap).
      if (!drillData?.synonymMap || !drillData?.vocabById) return null;
      const { synonymMap, vocabById } = drillData;
      const cards = [];
      const seenPairs = new Set(); // avoid duplicating the same pair in both directions
      const eligible = studied.filter(v =>
        !coreIds.has(v.id) &&
        synonymMap.has(v.id) &&
        synonymMap.get(v.id).some(id => srsMap[id]?.lastSeen > 0)
      );
      // Sort by how overdue reading is
      eligible.sort((a, b) => {
        const aOverdue = (now - (getSkillCard(srsMap[a.id], 'reading').nextReview || 0)) / 86400000;
        const bOverdue = (now - (getSkillCard(srsMap[b.id], 'reading').nextReview || 0)) / 86400000;
        return bOverdue - aOverdue;
      });
      for (const v of eligible) {
        if (cards.length >= cap) break;
        const synIds = synonymMap.get(v.id) || [];
        const synVocab = synIds.map(id => vocabById[id]).find(s => s && srsMap[s.id]?.lastSeen > 0);
        if (!synVocab) continue;
        const pairKey = [v.id, synVocab.id].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        // Determine which is short and which is long
        const isLong = v.hanzi.length > synVocab.hanzi.length;
        const longV  = isLong ? v : synVocab;
        const shortV = isLong ? synVocab : v;
        // Long→Short: show long form, answer short (easier — short is contained in long)
        if (!coreIds.has(longV.id)) {
          cards.push({ ...longV, _drillType: 'synonym', _synonymDir: 'longToShort', _synonymVocab: shortV });
        }
        // Short→Long: show short form, answer long (harder)
        if (cards.length < cap && !coreIds.has(shortV.id)) {
          cards.push({ ...shortV, _drillType: 'synonym', _synonymDir: 'shortToLong', _synonymVocab: longV });
        }
      }
      if (cards.length === 0) return null;
      return { skill: 'reading', mode: 'synonym', cards };
    }

    case 'classifierChunk': {
      if (!drillData?.nounMW || !drillData?.mwDefs) return null;
      const { nounMW, mwDefs } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && resolveNounMwKeys(v, nounMW)?.length)
        .map(v => ({
          v,
          card: buildClassifierChunkCard(v, nounMW, mwDefs),
          overdueDays: (now - (getSkillCard(srsMap[v.id], 'reading').nextReview || 0)) / 86400000,
          genericPenalty: resolveNounMwKeys(v, nounMW)?.[0] === 'ge' ? 1 : 0,
          weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'reading' ? 1 : 0,
        }))
        .filter(item => item.card)
        .sort((a, b) => (
          (b.weakSkillBonus - a.weakSkillBonus)
          || (a.genericPenalty - b.genericPenalty)
          || (b.overdueDays - a.overdueDays)
        ))
        .slice(0, cap);
      if (pool.length === 0) return null;
      return { skill: 'reading', mode: 'classifierChunk', cards: pool.map(({ card }) => card) };
    }

    case 'measureWord': {
      if (!drillData?.nounMW || !drillData?.mwDefs) return null;
      const { nounMW, mwDefs } = drillData;
      const pool = studied
        .filter(v => {
          if (coreIds.has(v.id)) return false;
          const mwKeys = resolveNounMwKeys(v, nounMW);
          if (!mwKeys?.length) return false;
          if (mwKeys[0] === 'ge' && Math.random() > 0.1) return false;
          return true;
        })
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'reading').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'reading' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      return {
        skill: 'reading',
        mode: 'measureWord',
        cards: pool.map(s => ({ ...s.v, _drillType: 'measureWord', _mwAnswer: mwDefs[resolveNounMwKeys(s.v, nounMW)[0]] })),
      };
    }

    case 'context': {
      if (!drillData?.exampleSentences || !drillData?.vocabById) return null;
      const { exampleSentences, vocabById } = drillData;
      const hanziToVocabs = new Map();
      allVocab.forEach(v => { if (!hanziToVocabs.has(v.hanzi)) hanziToVocabs.set(v.hanzi, []); hanziToVocabs.get(v.hanzi).push(v); });
      const pool = studied
        .filter(v => {
          if (coreIds.has(v.id)) return false;
          const entry = srsMap[v.id];
          if (!isMultiEntry(entry)) return false;
          if ((getSkillCard(entry, 'reading').repetitions || 0) < 3) return false;
          if (entry.context.contextHits >= 3) return false;
          return (exampleSentences[v.id] || []).some(s => s.zh.includes(v.hanzi) && s.zh.length <= 14 && !isWordOnlyExample(s.zh, v.hanzi));
        })
        .map(v => {
          const entry = srsMap[v.id];
          return { v, score: getSkillCard(entry, 'reading').repetitions - (entry.context.contextHits || 0) * 2 };
        })
        .sort((a, b) => b.score - a.score);
      const contextStudied = studiedIds();
      const cards = [];
      for (const { v } of pool) {
        if (cards.length >= cap) break;
        // Carry the original array index for the comprehensible-input lookup.
        const sents = (exampleSentences[v.id] || [])
          .map((s, i) => ({ s, i }))
          .filter(({ s }) => s.zh.includes(v.hanzi) && s.zh.length <= 14 && !isWordOnlyExample(s.zh, v.hanzi));
        if (!sents.length) continue;
        // Prefer sentences the learner mostly knows (i+1); length as tiebreak.
        // Neutral score when the index isn't loaded → original length ordering.
        const sentence = sents.sort((a, b) =>
          (scoreSentenceByIndex(v.id, b.i, contextStudied) - scoreSentenceByIndex(v.id, a.i, contextStudied))
          || (a.s.zh.length - b.s.zh.length) || (a.i - b.i)
        )[0].s;
        const correctMeaning = v.english;
        const normEn = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
        // Bank-first: pedagogically confusable foils for THIS exact meaning, drawn
        // from the smart-distractor bank. Drop any that read as the same meaning as
        // the answer (a true synonym would make a "wrong" option secretly correct).
        // `excludeComponentsOf` drops nested-hanzi foils (什么 / 干 against 干什么):
        // the options here are ENGLISH meanings, and a component's gloss is part of
        // the compound's own meaning, so it isn't a meaningfully wrong answer.
        const bankFoils = bankDistractors(v.id, {
          count: 2,
          exclude: new Set([v.id]),
          resolve: id => (vocabById ? vocabById[id] : allVocab.find(x => x.id === id)),
          excludeComponentsOf: v.hanzi,
        }).filter(d => normEn(d.english) !== normEn(correctMeaning));
        // Same-hanzi siblings then random fill the remainder (unchanged fallback).
        // Siblings share the EXACT hanzi, so they're never component overlap; the
        // random pool is guarded so it can't reintroduce one.
        const siblings = (hanziToVocabs.get(v.hanzi) || []).filter(s => s.id !== v.id && s.english !== correctMeaning);
        const distractorVocabs = [
          ...bankFoils,
          ...(siblings.length >= 1
            ? siblings.slice(0, 8)
            : allVocab.filter(x => x.id !== v.id && x.english !== correctMeaning
                && !isComponentOverlap(v.hanzi, x.hanzi)).sort(() => Math.random() - 0.5).slice(0, 8)),
        ];
        const uniqueDistractors = [];
        const seenIds = new Set();
        const seenEn = new Set([normEn(correctMeaning)]);
        for (const distractor of distractorVocabs) {
          if (seenIds.has(distractor.id)) continue;
          const en = normEn(distractor.english);
          if (seenEn.has(en)) continue; // keep options meaning-distinct
          seenIds.add(distractor.id);
          seenEn.add(en);
          uniqueDistractors.push(distractor);
          if (uniqueDistractors.length >= 2) break;
        }
        if (uniqueDistractors.length < 2) continue;
        cards.push({
          ...v,
          _drillType: 'context',
          _sentence: sentence,
          _correctMeaning: correctMeaning,
          _choices: [correctMeaning, ...uniqueDistractors.map(d => d.english)].sort(() => Math.random() - 0.5),
          _choiceVocabs: [v, ...uniqueDistractors].sort(() => Math.random() - 0.5),
        });
      }
      if (cards.length === 0) return null;
      return { skill: 'production', mode: 'context', cards };
    }

    case 'collocation': {
      if (!drillData?.collocationPairs || !drillData?.vocabById) return null;
      const { collocationPairs } = drillData;
      const hanziToVocab = new Map();
      for (const v of studied) { if (!hanziToVocab.has(v.hanzi)) hanziToVocab.set(v.hanzi, v); }
      const eligible = [];
      for (const pair of collocationPairs) {
        const correctVocab = hanziToVocab.get(pair.correctHanzi);
        const foilVocab = hanziToVocab.get(pair.foilHanzi);
        if (!correctVocab || !foilVocab) continue;
        if ((getSkillCard(srsMap[correctVocab.id], 'reading').repetitions || 0) < 2) continue;
        if ((getSkillCard(srsMap[foilVocab.id], 'reading').repetitions || 0) < 2) continue;
        eligible.push({ pair, correctVocab, foilVocab });
      }
      const cards = [];
      for (const { pair, correctVocab, foilVocab } of eligible.sort(() => Math.random() - 0.5)) {
        if (cards.length >= cap) break;
        if (coreIds.has(correctVocab.id)) continue;
        const options = [correctVocab, foilVocab].sort(() => Math.random() - 0.5);
        cards.push({ ...correctVocab, _drillType: 'collocation', _sentence: { zh: pair.sentence.replace('\uff3f\uff3f', pair.correctHanzi), py: pair.pinyin, en: pair.english }, _blankSentence: pair.sentence, _correctHanzi: pair.correctHanzi, _correctMeaning: correctVocab.english, _note: pair.note, _options: options });
      }
      if (cards.length === 0) return null;
      return { skill: 'production', mode: 'collocation', cards };
    }

    case 'charDisc': {
      if (!drillData?.confusableMap) return null;
      const { confusableMap } = drillData;
      const hanziToFirstVocab = new Map();
      allVocab.forEach(v => { if (!hanziToFirstVocab.has(v.hanzi)) hanziToFirstVocab.set(v.hanzi, v); });
      const pool = studied
        .filter(v => !coreIds.has(v.id) && confusableMap.get(v.hanzi)?.size > 0)
        .map(v => {
          const entry = srsMap[v.id];
          const overdueDays = (now - (getSkillCard(entry, 'reading').nextReview || 0)) / 86400000;
          const confusedBonus = (isMultiEntry(entry) && Object.values(entry.confusedWith || {}).some(c => c >= 1)) ? 4 : 0;
          const weakSkillBonus = getWeakestSkill(v.id, srsMap) === 'reading' ? 1 : 0;
          return { v, score: overdueDays + confusedBonus + weakSkillBonus };
        })
        .sort((a, b) => b.score - a.score);
      const cards = [];
      for (const { v } of pool) {
        if (cards.length >= cap) break;
        const confSet = confusableMap.get(v.hanzi);
        if (!confSet?.size) continue;
        const foilChars = [...confSet];
        const inVocabFoils = foilChars.filter(fc => hanziToFirstVocab.has(fc));
        const foilChar = inVocabFoils.length > 0 ? inVocabFoils[Math.floor(Math.random() * inVocabFoils.length)] : foilChars[Math.floor(Math.random() * foilChars.length)];
        cards.push({ ...v, _drillType: 'charDisc', _foilChar: foilChar, _foilVocab: hanziToFirstVocab.get(foilChar) || null, _targetOnLeft: Math.random() < 0.5 });
      }
      if (cards.length === 0) return null;
      return { skill: 'reading', mode: 'charDisc', cards };
    }

    case 'radicalQuiz': {
      if (!drillData?.radicalDefs || !drillData?.getRadicalsForChar) return null;
      const { radicalDefs, getRadicalsForChar: getRadicals } = drillData;
      const radicalVocab = new Map();
      studied.forEach(v => { getRadicals(v.hanzi).forEach(k => { if (!radicalVocab.has(k)) radicalVocab.set(k, []); radicalVocab.get(k).push(v); }); });
      const eligible = [...radicalVocab.entries()].filter(([k, vList]) => vList.length >= 3 && radicalDefs[k]).sort(() => Math.random() - 0.5);
      const cards = [];
      for (const [radKey, vocabList] of eligible.slice(0, cap)) {
        const def = radicalDefs[radKey];
        const rep = vocabList.filter(v => !coreIds.has(v.id)).sort((a, b) => (getSkillCard(srsMap[a.id], 'reading').nextReview || 0) - (getSkillCard(srsMap[b.id], 'reading').nextReview || 0))[0];
        if (rep) cards.push({ ...rep, _drillType: 'radicalQuiz', _radicalKey: radKey, _radicalDef: def, _studiedWithRadical: vocabList.slice().sort((a, b) => (a.hsk || 0) - (b.hsk || 0)) });
      }
      if (cards.length === 0) return null;
      return { skill: 'recall', mode: 'radicalQuiz', cards };
    }

    case 'wordFamily': {
      if (!drillData?.familyDefs || !drillData?.vocabById) return null;
      const { familyDefs, vocabById } = drillData;

      // Build a map: family id → { fam, studiedMembers[] }
      const eligibleFamilies = [];
      for (const fam of familyDefs) {
        const studiedMembers = fam.members
          .map(id => vocabById[id])
          .filter(v => v && srsMap[v.id]?.lastSeen > 0);
        if (studiedMembers.length >= 3) {
          eligibleFamilies.push({ fam, studiedMembers });
        }
      }
      if (eligibleFamilies.length === 0) return null;

      // Shuffle and cap
      const selected = eligibleFamilies.sort(() => Math.random() - 0.5).slice(0, cap);
      const cards = [];

      for (const { fam, studiedMembers } of selected) {
        // Pick up to 4 family members, most overdue reading first
        const sortedMembers = [...studiedMembers].sort((a, b) => {
          const ao = (now - (getSkillCard(srsMap[a.id], 'reading').nextReview || 0)) / 86400000;
          const bo = (now - (getSkillCard(srsMap[b.id], 'reading').nextReview || 0)) / 86400000;
          return bo - ao;
        });
        const familyMembers = sortedMembers.slice(0, 4);
        const familyMemberIds = new Set(fam.members); // use full member list to exclude

        // Build intruder pool: studied words NOT in this family
        // Prefer words sharing a character with a family member (harder distractors)
        const familyChars = new Set(familyMembers.flatMap(v => v.hanzi.split('')));
        const nonFamily = studied.filter(v => !familyMemberIds.has(v.id) && !coreIds.has(v.id));
        const withShared    = nonFamily.filter(v => v.hanzi.split('').some(c => familyChars.has(c)));
        const withoutShared = nonFamily.filter(v => !v.hanzi.split('').some(c => familyChars.has(c)));
        const intruderPool  = [
          ...withShared.sort(() => Math.random() - 0.5),
          ...withoutShared.sort(() => Math.random() - 0.5),
        ];
        const intruderCount = familyMembers.length >= 4 ? 3 : 2;
        const intruders = intruderPool.slice(0, intruderCount);
        if (intruders.length < 2) continue;

        const allItems = [...familyMembers, ...intruders].sort(() => Math.random() - 0.5);
        const anchor   = familyMembers[0]; // anchor for SRS — most overdue reading word

        cards.push({
          ...anchor,
          _drillType:     'wordFamily',
          _familyDef:     fam,
          _familyMembers: familyMembers,
          _intruders:     intruders,
          _allItems:      allItems,
        });
      }
      if (cards.length === 0) return null;
      return { skill: 'reading', mode: 'wordFamily', cards };
    }

    default:
      return null;
  }
};

// Smart card selection for Study: 3 core SRS drills + 1-2 bonus drills targeting
// the skills with the most overdue cards. Caps sessions at 4-5 drill types to reduce
// cognitive load vs the previous 14-type grab-bag approach.
// Optional drillData: { nounMW, mwDefs, antonymMap, vocabById, ... } for bonus types.
export const selectStudyCardsMulti = (allVocab, srsMap, count = 45, preferredSkill = null, drillData = null) => {
  const now = Date.now();
  const { studied, unseenByHsk } = _getSrsIndex(allVocab, srsMap);
  const allowedDiscoveryHskLevels = normalizeDiscoveryHskLevels(drillData?.allowedDiscoveryHskLevels);
  const hsk1Share = studied.length > 0
    ? studied.filter(v => (v.hsk || 0) <= 1).length / studied.length
    : 0;
  const preferShortSentenceShadow = studied.length <= 24 && hsk1Share >= 0.75;
  const emptyResult = {
    cards: [],
    batches: [],
    recommendedMode: preferredSkill ? (drillTypeForSkill[preferredSkill] || 'activeRecall') : 'activeRecall',
    skillBreakdown: { recall: 0, reading: 0, listening: 0 },
    newWordCount: 0,
  };

  const skillUrgency = (entry, skill) => {
    const card = getSkillCard(entry, skill);
    return (now - (card.nextReview || 0)) / 86400000 + (1 / (card.easeFactor || 2.5)) + Math.random() * 0.5;
  };

  const overdueScore = (skill) => studied.reduce((sum, vocab) => {
    const card = srsMap[vocab.id]?.[skill];
    if (!card) return sum;
    if (card.nextReview === 0) return sum + 1;
    return sum + Math.max(0, (now - card.nextReview) / 86400000);
  }, 0);

  const rankBonusCandidates = () => {
    const candidates = [
      { type: 'writing', score: overdueScore('writing') },
      { type: 'phonetics', score: overdueScore('phonetics') },
      { type: 'sentenceShadow', score: overdueScore('production') },
      { type: 'production', score: overdueScore('production') },
    ];
    if (drillData) {
      const readingScore = overdueScore('reading');
      const productionScore = overdueScore('production');
      if (drillData.exampleSentences)                            candidates.push({ type: 'cloze', score: productionScore });
      if (drillData.wordBreakdown)                               candidates.push({ type: 'charMeaning', score: readingScore });
      if (drillData.antonymMap && drillData.vocabById)           candidates.push({ type: 'antonym', score: readingScore });
      if (drillData.synonymMap && drillData.vocabById)           candidates.push({ type: 'synonym', score: readingScore });
      if (drillData.nounMW && drillData.mwDefs)                  candidates.push({ type: 'classifierChunk', score: readingScore });
      if (drillData.nounMW && drillData.mwDefs)                  candidates.push({ type: 'measureWord', score: readingScore });
      if (drillData.exampleSentences && drillData.vocabById)     candidates.push({ type: 'context', score: productionScore });
      if (drillData.collocationPairs && drillData.vocabById)     candidates.push({ type: 'collocation', score: productionScore });
      if (drillData.confusableMap)                               candidates.push({ type: 'charDisc', score: readingScore });
      if (drillData.radicalDefs && drillData.getRadicalsForChar) candidates.push({ type: 'radicalQuiz', score: overdueScore('recall') });
      if (drillData.familyDefs && drillData.vocabById)           candidates.push({ type: 'wordFamily', score: readingScore });
    }
    return candidates.sort((a, b) => b.score - a.score);
  };

  if (count <= 0) {
    if (studied.length === 0) return emptyResult;
    const batches = [];
    const usedIds = new Set();
    let bonusCount = 0;
    for (const { type } of rankBonusCandidates()) {
      if (bonusCount >= 2) break;
      const rawCap = bonusCount === 0 ? BONUS_PRIMARY_CAP : BONUS_SECONDARY_CAP;
      const minEligible = (batches.length === 0 && bonusCount === 0) ? 1 : MIN_BONUS_ELIGIBLE;
      const batch = buildBonusBatch(type, studied, srsMap, usedIds, now, drillData, allVocab, rawCap, { preferShortSentenceShadow });
      if (batch && batch.cards.length >= minEligible) {
        batch.cards.forEach(card => usedIds.add(card.id));
        batches.push(batch);
        bonusCount += 1;
      }
    }
    const cards = batches.flatMap(batch => batch.cards);
    const skillBreakdown = { recall: 0, reading: 0, listening: 0 };
    batches.forEach(batch => { if (batch.skill in skillBreakdown) skillBreakdown[batch.skill] += batch.cards.length; });
    return {
      cards,
      batches,
      recommendedMode: preferredSkill ? (drillTypeForSkill[preferredSkill] || 'activeRecall') : 'activeRecall',
      skillBreakdown,
      newWordCount: 0,
    };
  }

  const sessionBudget = Math.max(0, count);
  if (sessionBudget === 0) return emptyResult;

  if (studied.length === 0) {
    const seed = pickDiscoveryWords(unseenByHsk, new Set(), Math.min(4, sessionBudget), allowedDiscoveryHskLevels);
    if (seed.length === 0) return emptyResult;
    return {
      cards: seed,
      batches: [{ skill: 'reading', mode: 'reading', cards: seed }],
      recommendedMode: 'reading',
      skillBreakdown: { recall: 0, reading: seed.length, listening: 0 },
      newWordCount: seed.length,
    };
  }

  const dueCount = studied.filter(vocab => CORE_REVIEW_MODES.some((mode) => {
    const { skill } = CORE_MODE_META[mode];
    return isSkillDue(srsMap[vocab.id], skill, now);
  })).length;

  let plannedNewWordCount = 0;
  if (studied.length < 10) {
    plannedNewWordCount = 2;
  } else {
    const dueThreshold = Math.max(5, Math.floor(studied.length * 0.25));
    plannedNewWordCount = dueCount <= dueThreshold ? 2 : 0;
  }

  const discoveryWords = pickDiscoveryWords(unseenByHsk, new Set(), Math.min(plannedNewWordCount, sessionBudget), allowedDiscoveryHskLevels);
  const newWordCount = discoveryWords.length;
  const reviewBudget = Math.max(0, sessionBudget - newWordCount);
  const warmupTarget = newWordCount > 0 ? Math.min(5, reviewBudget) : 0;
  const reviewTargets = allocateWeightedReviewCounts(reviewBudget);
  const duePools = {};
  const warmupPools = {};

  for (const mode of CORE_REVIEW_MODES) {
    const { skill } = CORE_MODE_META[mode];
    const ranked = studied
      .map(vocab => ({
        vocab,
        isDue: isSkillDue(srsMap[vocab.id], skill, now),
        score: skillUrgency(srsMap[vocab.id], skill),
        weakSkillBonus: getWeakestSkill(vocab.id, srsMap) === skill ? 1 : 0,
      }))
      .sort((a, b) => (Number(b.isDue) - Number(a.isDue)) || (b.weakSkillBonus - a.weakSkillBonus) || (b.score - a.score));
    duePools[mode] = ranked
      .filter(({ isDue }) => isDue)
      .map(({ vocab }) => vocab);
    warmupPools[mode] = ranked.map(({ vocab }) => vocab);
  }

  const batches = [];
  const coreIds = new Set();
  const selectedPerMode = {
    activeRecall: new Set(),
    reading: new Set(),
    listening: new Set(),
  };
  const reviewCounts = { activeRecall: 0, reading: 0, listening: 0 };
  const pushBatch = (mode, cards) => {
    if (!cards.length) return;
    const { skill } = CORE_MODE_META[mode];
    batches.push({ skill, mode, cards });
    cards.forEach(card => coreIds.add(card.id));
    cards.forEach(card => selectedPerMode[mode].add(card.id));
    reviewCounts[mode] += cards.length;
  };

  if (warmupTarget > 0) {
    const warmupUsedWords = new Set();
    const warmupCardsByMode = {
      reading: [],
      listening: [],
      activeRecall: [],
    };
    let selected = 0;
    for (const mode of ['reading', 'listening', 'activeRecall']) {
      for (const vocab of duePools[mode]) {
        if (selected >= warmupTarget) break;
        if (warmupUsedWords.has(vocab.id)) continue;
        warmupCardsByMode[mode].push(vocab);
        warmupUsedWords.add(vocab.id);
        selected += 1;
      }
    }
    for (const mode of ['reading', 'listening', 'activeRecall']) {
      for (const vocab of warmupPools[mode]) {
        if (selected >= warmupTarget) break;
        if (warmupUsedWords.has(vocab.id)) continue;
        warmupCardsByMode[mode].push(vocab);
        warmupUsedWords.add(vocab.id);
        selected += 1;
      }
    }
    pushBatch('reading', warmupCardsByMode.reading);
    pushBatch('listening', warmupCardsByMode.listening);
    pushBatch('activeRecall', warmupCardsByMode.activeRecall);
  }

  if (discoveryWords.length > 0) {
    batches.push({ skill: 'reading', mode: 'reading', cards: discoveryWords });
  }

  const fillModeBatch = (mode, limit) => {
    if (limit <= 0) return [];
    const cards = [];
    for (const vocab of duePools[mode]) {
      if (cards.length >= limit) break;
      if (selectedPerMode[mode].has(vocab.id)) continue;
      cards.push(vocab);
    }
    return cards;
  };

  for (const mode of ['activeRecall', 'reading', 'listening']) {
    const target = Math.max(0, reviewTargets[mode] - reviewCounts[mode]);
    pushBatch(mode, fillModeBatch(mode, target));
  }

  let remainingReviewBudget = reviewBudget - Object.values(reviewCounts).reduce((sum, value) => sum + value, 0);
  while (remainingReviewBudget > 0) {
    let progress = false;
    for (const mode of ['activeRecall', 'reading', 'listening']) {
      if (remainingReviewBudget <= 0) break;
      const spillCards = fillModeBatch(mode, 1);
      if (spillCards.length === 0) continue;
      pushBatch(mode, spillCards);
      remainingReviewBudget -= spillCards.length;
      progress = true;
    }
    if (!progress) break;
  }

  let remainingBudget = sessionBudget - batches.reduce((sum, batch) => sum + batch.cards.length, 0);
  let bonusCount = 0;
  const maxBonusBatches = newWordCount > 0 ? 1 : 2;
  for (const { type } of rankBonusCandidates()) {
    if (bonusCount >= maxBonusBatches || remainingBudget <= 0) break;
    const rawCap = bonusCount === 0 ? BONUS_PRIMARY_CAP : BONUS_SECONDARY_CAP;
    const cap = Math.min(rawCap, remainingBudget);
    const minEligible = (batches.length === 0 && bonusCount === 0) ? 1 : Math.min(MIN_BONUS_ELIGIBLE, cap);
    const batch = buildBonusBatch(type, studied, srsMap, coreIds, now, drillData, allVocab, cap, { preferShortSentenceShadow });
    if (batch && batch.cards.length >= minEligible) {
      batch.cards.forEach(card => coreIds.add(card.id));
      batches.push(batch);
      remainingBudget -= batch.cards.length;
      bonusCount += 1;
    }
  }

  const cards = batches.flatMap(batch => batch.cards).slice(0, sessionBudget);
  const cappedBatches = [];
  let usedCount = 0;
  for (const batch of batches) {
    if (usedCount >= sessionBudget) break;
    const remaining = sessionBudget - usedCount;
    const batchCards = batch.cards.slice(0, remaining);
    if (batchCards.length === 0) continue;
    cappedBatches.push({ ...batch, cards: batchCards });
    usedCount += batchCards.length;
  }

  const skillBreakdown = { recall: 0, reading: 0, listening: 0 };
  cappedBatches.forEach(batch => { if (batch.skill in skillBreakdown) skillBreakdown[batch.skill] += batch.cards.length; });

  return {
    cards,
    batches: cappedBatches,
    recommendedMode: preferredSkill ? (drillTypeForSkill[preferredSkill] || 'activeRecall') : (newWordCount > 0 ? 'reading' : 'activeRecall'),
    skillBreakdown,
    newWordCount,
  };
};

// ============================================================
// FOCUSED SKILL SESSION — builds drills exclusively for one skill
// ============================================================
// Used by the skill-tap path on the home radar. Unlike selectStudyCardsMulti
// which generates a broad mix, this targets a single skill and fills the
// session with the most relevant drill types for that skill only.
//
// Skill → drill types:
//   recall      → activeRecall + cloze
//   reading     → reading + charMeaning, antonym, measureWord,
//                 charDisc, radicalQuiz, context (reading-adjacent)
//   listening   → listening
//   phonetics   → phonetics (tone discrimination, sound confusion, sandhi)
//   writing     → writing (stroke-order practice, complexity-sorted)
// ============================================================

export const selectFocusedSession = (skill, allVocab, srsMap, count = 45, drillData = null) => {
  const now = Date.now();
  const { studied } = _getSrsIndex(allVocab, srsMap);
  if (studied.length === 0) return { batches: [] };
  const hsk1Share = studied.length > 0
    ? studied.filter(v => (v.hsk || 0) <= 1).length / studied.length
    : 0;
  const preferShortSentenceShadow = studied.length <= 24 && hsk1Share >= 0.75;

  const urgency = (entry, s) => {
    const card = getSkillCard(entry, s);
    return (now - (card.nextReview || 0)) / 86400000
      + (1 / (card.easeFactor || 2.5))
      + Math.random() * 0.3;
  };

  const corePool = (s, mode, cap) => {
    const cards = studied
      .map(v => ({
        v,
        score: urgency(srsMap[v.id], s),
        weakBonus: getWeakestSkill(v.id, srsMap) === s ? 1 : 0,
      }))
      .sort((a, b) => (b.weakBonus - a.weakBonus) || (b.score - a.score))
      .slice(0, cap)
      .map(x => x.v)
      .sort(() => Math.random() - 0.5);
    return cards.length > 0 ? { skill: s, mode, cards } : null;
  };

  const batches = [];
  const usedIds = new Set();

  const addBonus = (type, cap, minCards = 3) => {
    const b = buildBonusBatch(type, studied, srsMap, usedIds, now, drillData, allVocab, cap, { preferShortSentenceShadow });
    if (b && b.cards.length >= minCards) {
      b.cards.forEach(c => usedIds.add(c.id));
      batches.push(b);
      return true;
    }
    return false;
  };

  switch (skill) {
    case 'recall': {
      const primary = corePool('recall', 'activeRecall', Math.floor(count * 0.7));
      if (primary) { batches.push(primary); primary.cards.forEach(v => usedIds.add(v.id)); }
      if (drillData?.exampleSentences) addBonus('cloze', Math.floor(count * 0.3));
      break;
    }
    case 'reading': {
      const primary = corePool('reading', 'reading', Math.floor(count * 0.5));
      if (primary) { batches.push(primary); primary.cards.forEach(v => usedIds.add(v.id)); }
      // Fill remaining slots with reading-adjacent drills, ordered by urgency
      const recTypes = ['classifierChunk', 'charMeaning', 'antonym', 'synonym', 'measureWord', 'charDisc', 'radicalQuiz', 'context'];
      let added = 0;
      for (const type of recTypes) {
        if (added >= 2) break;
        if (addBonus(type, Math.max(1, Math.floor(count * 0.25)), 1)) added++;
      }
      break;
    }
    case 'listening': {
      const primary = corePool('listening', 'listening', count);
      if (primary) batches.push(primary);
      break;
    }
    case 'phonetics': {
      addBonus('phonetics', count, 1);
      break;
    }
    case 'production': {
      const primaryCap = Math.max(1, Math.floor(count * 0.7));
      const secondaryCap = Math.max(1, count - primaryCap);
      addBonus('sentenceShadow', primaryCap, 1);
      if (batches.reduce((sum, b) => sum + b.cards.length, 0) < count) addBonus('production', secondaryCap, 1);
      break;
    }
    case 'writing': {
      addBonus('writing', count, 1);
      break;
    }
    default:
      break;
  }

  return { batches };
};

// ============================================================
// FREE PRACTICE SESSION — uncapped, random order, no SRS urgency
// ============================================================
// Used when user taps a skill vertex. Cards are randomly ordered
// (no urgency scoring) and the cap is high — user trains until
// they quit. Does NOT count toward daily minutes goal.
// ============================================================
export const selectFreePractice = (skill, allVocab, srsMap, count = 100) => {
  const { studied } = _getSrsIndex(allVocab, srsMap);
  if (studied.length === 0) return { batches: [] };
  const shuffled = [...studied].sort(() => Math.random() - 0.5).slice(0, count);
  const mode = skill === 'recall' ? 'activeRecall' : skill === 'listening' ? 'listening' : 'reading';
  return { batches: [{ skill, mode, cards: shuffled }] };
};

// ============================================================
// MEMORY MOMENT — "You learned X N days ago. You still know it."
// ============================================================
// Returns a special non-drill card for 1-in-20 sessions. Picks
// a genuinely mastered word that was last seen 30+ days ago.
// ============================================================
export const findMemoryMomentCard = (allVocab, srsMap) => {
  const now = Date.now();
  const OLD_ENOUGH_MS = 30 * 86400000; // 30+ days since last seen
  const candidates = allVocab.filter(v => {
    const e = srsMap[v.id];
    if (!e || e.lastSeen <= 0) return false;
    if (now - e.lastSeen < OLD_ENOUGH_MS) return false;
    const rec = e.reading;
    return rec && (rec.repetitions || 0) >= 3; // genuinely learned
  });
  if (candidates.length === 0) return null;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const daysSince = Math.floor((now - srsMap[pick.id].lastSeen) / 86400000);
  return { ...pick, _drillType: 'memoryMoment', _daysSince: daysSince };
};

// ============================================================
// VARIETY ENFORCEMENT — no same drill type more than N in a row
// ============================================================
export const enforceVariety = (cards, maxInRow = 3) => {
  if (cards.length <= maxInRow) return cards;
  const result = [...cards];
  const typeOf = c => c._drillType || 'standard';
  for (let i = maxInRow; i < result.length; i++) {
    const currentType = typeOf(result[i]);
    const prevSame = result.slice(i - maxInRow, i).every(c => typeOf(c) === currentType);
    if (prevSame) {
      for (let j = i + 1; j < result.length; j++) {
        if (typeOf(result[j]) !== currentType) {
          [result[i], result[j]] = [result[j], result[i]];
          break;
        }
      }
    }
  }
  return result;
};

// ============================================================
// CROSS-WORD RELATIONSHIP BONUS
// ============================================================
// After a correct answer, nudge related words' review schedule slightly earlier
// so related items interleave (semantic priming). Two tiers of relatedness:
//   1. Curated semantic set (antonym / synonym / family) — always nudged; this
//      set is small and hand-curated, so it carries no stampede risk.
//   2. Orthographic neighbours (shared full character, then shared radical) —
//      this is the graph that can explode, so it is strictly CAPPED and the
//      radical tier is weaker + excludes ultra-common radicals.
// A nudge only ever pulls a FUTURE review a little closer; it never makes a card
// due immediately, never touches a card that is already due, and never inflates.

// Max orthographic (char + radical) neighbours nudged per answer. The curated
// semantic set is applied separately and does NOT count against this cap.
const CROSS_WORD_NEIGHBOUR_CAP = 4;
// A radical touching more than this many HSK 1-3 chars is "ultra-common"
// (氵→22, 木→14, 亻/人→13, 口, 心 …) and is skipped: nudging its whole family
// would be a stampede, not a nudge.
const COMMON_RADICAL_CHAR_THRESHOLD = 12;
// Shared-character neighbours get the standard 10%-earlier nudge; shared-radical
// is a weaker signal, so it pulls only 5% earlier.
const CHAR_NUDGE_FACTOR = 0.9;
const RADICAL_NUDGE_FACTOR = 0.95;

// Nudge one studied word's future reviews earlier by `factor` (in place on
// `updated`). Returns true if the word was eligible (studied + multi-entry).
const nudgeRelatedWord = (updated, relId, factor, now) => {
  const rel = updated[relId];
  if (!rel || !rel.lastSeen || rel.lastSeen === 0) return false;
  if (!isMultiEntry(rel)) return false;
  const nudged = { ...rel,
    recall: { ...rel.recall }, reading: { ...rel.reading }, listening: { ...rel.listening },
    production: { ...(rel.production || newSrsCard()) },
  };
  ['recall', 'reading', 'listening', 'production'].forEach(skill => {
    if (nudged[skill].nextReview > now) {
      const remaining = nudged[skill].nextReview - now;
      nudged[skill].nextReview = now + Math.round(remaining * factor);
    }
  });
  updated[relId] = nudged;
  return true;
};

// Collect studied orthographic neighbours of `vocabId`, deterministically,
// shared-character first then shared-radical, excluding `excludeIds`, capped
// at `CROSS_WORD_NEIGHBOUR_CAP`. Returns [{ id, factor }].
const collectOrthographicNeighbours = (srsMap, vocabId, excludeIds, neighbourData) => {
  const out = [];
  if (!neighbourData) return out;
  const { vocabById, hanziToIds, wordBreakdown, getRadicalsForChar, radicalDefs } = neighbourData;
  const self = vocabById?.[vocabId];
  if (!self || !self.hanzi) return out;

  const isStudied = (id) => srsMap[id]?.lastSeen > 0;
  const taken = new Set(excludeIds);
  taken.add(vocabId);

  // The set of full characters that make up this word.
  const selfChars = Array.from(new Set(self.hanzi.split('')));

  // ── Tier 1: shared FULL character ──────────────────────────────
  // hanziToIds is keyed by whole-word hanzi, so we walk every known word key and
  // keep those that share at least one full character with the answered word
  // (single chars like 学, and compounds like 学生 / 学校 / 学习). wordBreakdown
  // is accepted for parity with the app's data bundle but the char-sharing check
  // is done directly on the hanzi keys, which is authoritative.
  void wordBreakdown;
  const charNeighbours = new Set();
  for (const [hz, ids] of Object.entries(hanziToIds || {})) {
    if (hz === self.hanzi) continue;
    const shares = hz.split('').some(c => selfChars.includes(c));
    if (!shares) continue;
    for (const id of ids) {
      if (!taken.has(id) && isStudied(id)) charNeighbours.add(id);
    }
  }
  // Deterministic order: sort ids as strings.
  const sortedChar = Array.from(charNeighbours).sort();
  for (const id of sortedChar) {
    if (out.length >= CROSS_WORD_NEIGHBOUR_CAP) return out;
    out.push({ id, factor: CHAR_NUDGE_FACTOR });
    taken.add(id);
  }

  // ── Tier 2: shared RADICAL (weaker) ────────────────────────────
  if (typeof getRadicalsForChar !== 'function' || !radicalDefs) return out;
  if (out.length >= CROSS_WORD_NEIGHBOUR_CAP) return out;

  // Radical keys of the answered word, excluding ultra-common ones.
  const selfRadicals = new Set();
  for (const ch of selfChars) {
    for (const key of getRadicalsForChar(ch)) {
      const def = radicalDefs[key];
      if (!def || !Array.isArray(def.chars)) continue;
      if (def.chars.length > COMMON_RADICAL_CHAR_THRESHOLD) continue; // skip stampede radicals
      selfRadicals.add(key);
    }
  }
  if (selfRadicals.size === 0) return out;

  // Any studied word whose characters carry one of those radicals.
  const radNeighbours = new Set();
  for (const id of Object.keys(srsMap)) {
    if (taken.has(id) || !isStudied(id)) continue;
    const v = vocabById?.[id];
    if (!v || !v.hanzi) continue;
    const hasShared = Array.from(new Set(v.hanzi.split(''))).some(c =>
      getRadicalsForChar(c).some(k => selfRadicals.has(k))
    );
    if (hasShared) radNeighbours.add(id);
  }
  const sortedRad = Array.from(radNeighbours).sort();
  for (const id of sortedRad) {
    if (out.length >= CROSS_WORD_NEIGHBOUR_CAP) return out;
    out.push({ id, factor: RADICAL_NUDGE_FACTOR });
    taken.add(id);
  }
  return out;
};

// Cross-word relationship bonus. `neighbourData` is optional; when omitted the
// function behaves exactly as before (curated semantic nudges only).
//   neighbourData: { vocabById, hanziToIds, wordBreakdown, getRadicalsForChar, radicalDefs }
export const applyCrossWordBonus = (srsMap, vocabId, quality, antonymMap, synonymMap, familyMap, neighbourData = null) => {
  if (quality < 3) return srsMap; // only on successful review

  // Tier 1 — curated semantic relatives (always nudged, not capped).
  const semanticIds = new Set();
  (antonymMap?.get(vocabId) || []).forEach(id => semanticIds.add(id));
  (synonymMap?.get(vocabId) || []).forEach(id => semanticIds.add(id));
  const families = familyMap?.get(vocabId) || [];
  families.forEach(fam => { if (fam.members) fam.members.forEach(m => { if (m !== vocabId) semanticIds.add(m); }); });
  semanticIds.delete(vocabId);

  // Tier 2 — orthographic neighbours (capped, char before radical). Excludes any
  // id already covered by the semantic tier so slots aren't wasted on duplicates.
  const orthographic = collectOrthographicNeighbours(srsMap, vocabId, semanticIds, neighbourData);

  if (semanticIds.size === 0 && orthographic.length === 0) return srsMap;

  const updated = { ...srsMap };
  const now = Date.now();
  for (const relId of semanticIds) {
    nudgeRelatedWord(updated, relId, CHAR_NUDGE_FACTOR, now);
  }
  for (const { id, factor } of orthographic) {
    nudgeRelatedWord(updated, id, factor, now);
  }
  return updated;
};
