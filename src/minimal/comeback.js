// ============================================================
// "COMES BACK IN N DAYS" — read-only preview of the SRS schedule.
// ------------------------------------------------------------
// Shown at the rating step so a grade has a visible consequence:
//  - reveal-then-rate cards: each rating button carries its own next interval
//    ("Got it · 3 days"). The tap advances at once, so there is no "after
//    rating" moment to show it in — the hint has to come before the choice.
//  - self-graded MC cards: once the pick is graded, one line by Continue says
//    when the word returns ("Comes back in 3 days").
// The numbers come from the same sm2UpdateTuned + SKILL_SRS_PARAMS + quality map
// rateWord uses; nothing here writes or changes scheduling (srs.js owns that).
// ============================================================
import { createContext } from 'react';
import { SKILL_SRS_PARAMS, sm2UpdateTuned, newSrsCard, isMultiEntry } from '../utils/srs.js';
import { RATING_QUALITY } from './data.js';

/**
 * Days until this (word entry, skill) track is due again if graded `ratingKey`.
 * 0 = due again right away (a miss). Mirrors updateSrsSkill's track lookup.
 */
export function previewComebackDays(entry, skill, ratingKey) {
  const quality = RATING_QUALITY[ratingKey];
  if (!Number.isFinite(quality)) return null;
  const s = skill === 'recognition' ? 'reading' : skill;
  let card;
  if (!entry) card = newSrsCard(s);
  else if (isMultiEntry(entry)) card = entry[s] || newSrsCard(s);
  else card = entry; // legacy flat card
  const next = sm2UpdateTuned(card, quality, SKILL_SRS_PARAMS[s] || {});
  return next.interval || 0;
}

/** Short caption for a rating button: today / tomorrow / 3 days / 2 months. */
export function comebackCaption(days) {
  if (days == null) return null;
  if (days <= 0) return { key: 'today', vars: {} };
  if (days === 1) return { key: 'tomorrow', vars: {} };
  if (days < 60) return { key: '{n} days', vars: { n: days } };
  return { key: '{n} months', vars: { n: Math.round(days / 30) } };
}

/**
 * Caption for one rating button. Easy often schedules the same interval as
 * Got it; a repeated caption reads like a bug, so Easy returns null whenever
 * its caption would read the same as Got it's. Compares the rendered caption
 * (key + n), not object identity — two fresh objects are never ===, which is
 * how "8 days / 8 days" shipped.
 */
export function ratingCaption(entry, skill, ratingKey) {
  const cap = comebackCaption(previewComebackDays(entry, skill, ratingKey));
  if (!cap || ratingKey !== 'easy') return cap;
  const good = comebackCaption(previewComebackDays(entry, skill, 'good'));
  if (good && good.key === cap.key && good.vars.n === cap.vars.n) return null;
  return cap;
}

/** The one line beside Continue on a graded MC card. `gentle` = no SRS write. */
export function comebackLine(days, { gentle = false } = {}) {
  if (gentle) return { key: 'Comes back next session', vars: {} };
  if (days == null) return null;
  if (days <= 0) return { key: 'Comes back later today', vars: {} };
  if (days === 1) return { key: 'Comes back tomorrow', vars: {} };
  if (days < 60) return { key: 'Comes back in {n} days', vars: { n: days } };
  return { key: 'Comes back in {n} months', vars: { n: Math.round(days / 30) } };
}

/**
 * Runner → card plumbing for the MC line. Value (or null outside a graded card):
 *   { entry, skill, mode, report(correct), result() }
 * useGradedAdvance reports the pick; ContinueButton reads it.
 */
export const ComebackContext = createContext(null);
