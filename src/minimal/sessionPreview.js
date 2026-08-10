// ============================================================
// SMART MIX — "Next up" session preview (read-only, deterministic)
// ============================================================
// A cheap, pure peek at the words the next default Smart Mix session will lead
// with, so the Home hero's "Continue studying" CTA can show a few upcoming hanzi
// as quiet chips instead of being a black box. DISPLAY ONLY — this never mutates
// SRS state, never marks anything seen, and touches no storage.
//
// ── How it mirrors the real session ─────────────────────────────────────────
// The CTA opens pickPool() (Study.jsx), whose stated priority is "overdue cards,
// then any due, then fresh-but-studied, then new". The dominant head of that
// session is `studiedWithDue`: every studied word carrying review debt, ranked
// most-overdue-first by `dueScore` — the soonest `nextReview` across the word's
// started skill tracks. This module reproduces `dueScore` byte-for-byte and
// returns that most-due head, filtered to the learner's allowed HSK levels
// (pickPool's `all` pool) exactly like the real selector.
//
// ── Documented divergences from pickPool (intentional) ──────────────────────
//   1. No stochastic sampling. pickPool widens the due candidates to a window
//      and weight-shuffles a sample from it (so consecutive sessions rotate),
//      then applies a final light shuffle to the served order. The preview shows
//      the DETERMINISTIC most-due head instead — a stable SET, not the exact
//      served order. This is what makes the chips stable across re-renders within
//      a visit; they only change when the snapshot's srsMap changes (a study
//      session reschedules the reviewed words, so a fresh visit shows fresh
//      chips — "stable within a visit, fresh per session" falls out for free,
//      no RNG seed needed).
//   2. No brand-new discovery words. pickPool blends in ~30% never-seen words
//      (and, for a newcomer, curated starters). Those have no schedule and rotate
//      randomly, so they can't be previewed stably or meaningfully as "upcoming
//      reviews"; the preview is strictly the scheduled review head.
//   3. No renderability / focus / weak / refresh filtering — this previews only
//      the default Smart Mix path the hero CTA actually launches.
// The returned SET faithfully answers "which of my words are most due to come
// back", which is the concrete thing the CTA is about to serve.

import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { allowedHskLevels } from './plan.js';

// The six skill tracks whose schedules define a word's review debt (mirrors
// data.js SKILLS / srs.js ALL_SKILLS). Kept as a plain local constant so this
// stays a small, dependency-light module that concurrent srs.js / data.js edits
// can't perturb.
const PREVIEW_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

// The soonest scheduled review across a word's started tracks — pickPool's
// `dueScore` (Study.jsx), byte-for-byte: the lowest `nextReview` among skill
// tracks with repetitions > 0. A word with no started track (never graded —
// fresh, or only tale-seen) returns null and is excluded, exactly as it is from
// pickPool's `studiedWithDue` bucket. Pure; safe on null/garbage cards.
//
// This is deliberately NOT srs.js's `isSkillCardDue`, and should not be
// "unified" with it. That predicate answers a boolean ("does this track owe a
// review?") and counts a studied track with nextReview === 0 as due now; this
// one produces an ORDERING key, and a track with no date has nothing to sort
// by. Such words are not dropped from the session — pickPool rescues them via
// its `introducedUngraded` bucket (see dueServable.test.js, which pins that).
// Keeping the two in step with pickPool is what matters here, not with dueCount.
function dueScore(card) {
  if (!card || typeof card !== 'object') return null;
  let minNext = Infinity;
  for (const key of PREVIEW_SKILLS) {
    const sk = card[key];
    if (sk && sk.repetitions > 0 && sk.nextReview && sk.nextReview < minNext) {
      minNext = sk.nextReview;
    }
  }
  return Number.isFinite(minNext) ? minNext : null;
}

// Preview the words the next default Smart Mix session will lead with.
//   srsMap    — the session snapshot's SRS map (read only, never mutated).
//   hskLevels — the learner's HSK selection (snapshot.hsk); the preview is
//               filtered to the paywall-aware allowed levels, like pickPool.
//   limit     — max chips to return (default 5).
// Returns an array of { id, hanzi, pinyin, due } ordered most-overdue / soonest
// first, or [] when there's nothing scheduled (a fresh account) so the caller
// can hide the row entirely. Fully deterministic: the id tiebreak makes the
// order independent of object key-iteration order and engine sort stability, so
// the same snapshot always yields the same chips.
export function previewSessionWords(srsMap, hskLevels, limit = 5) {
  if (!srsMap || typeof srsMap !== 'object' || limit <= 0) return [];
  const levels = new Set(allowedHskLevels(hskLevels));
  const scored = [];
  for (const id in srsMap) {
    const w = VOCAB_BY_ID[id];
    if (!w || !levels.has(w.hsk)) continue; // in-scope + allowed levels only (pickPool's `all`)
    const due = dueScore(srsMap[id]);
    if (due === null) continue;
    scored.push({ id, hanzi: w.hanzi, pinyin: w.pinyin, due });
  }
  scored.sort((a, b) => (a.due - b.due) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return scored.slice(0, limit);
}
