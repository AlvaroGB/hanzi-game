// ── Tone notation: contour arrows paired with pinyin tone marks ─────────────
// The Sound map and Tone gym draw tones as contour arrows (→ ↗ ↺ ↘ ·), while
// pinyin everywhere else uses ā á ǎ à. Showing the matching mark next to each
// arrow ties the two together, so a learner who knows "ǎ" can read "↺".
import { TONE_ARROW, CONTOUR } from '../constants/toneDrills.js';

/** The tone mark on a plain "a" (neutral stays unmarked). */
export const TONE_VOWEL = { 0: 'a', 1: 'ā', 2: 'á', 3: 'ǎ', 4: 'à' };

/** Ordinal names, matching how teachers say them. */
export const TONE_ORDINAL = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 0: 'neutral' };

/** "ā →" — mark first (what pinyin shows), then the contour arrow. */
export function toneMarkArrow(tone) {
  return `${TONE_VOWEL[tone] ?? tone} ${TONE_ARROW[tone] ?? ''}`.trim();
}

/** "1st · high" ("neutral" for tone 0). */
export function toneName(tone) {
  if (Number(tone) === 0) return 'neutral';
  return `${TONE_ORDINAL[tone] ?? tone} · ${CONTOUR[tone] ?? ''}`.trim();
}

/** Tone marks for a pair pattern: '4-2' → 'à á'. With `spoken`, 3-3 → 'á ǎ'. */
export function pairMarks(pattern, { spoken = false } = {}) {
  const parts = String(pattern).split('-').map(Number);
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return '';
  if (spoken && parts[0] === 3 && parts[1] === 3) return `${TONE_VOWEL[2]} ${TONE_VOWEL[3]}`;
  return parts.map((t) => TONE_VOWEL[t] ?? t).join(' ');
}

/** The key line under the Sound map: one entry per tone, in tone order. */
export const TONE_KEY = [1, 2, 3, 4, 0].map((tone) => ({
  tone,
  mark: toneMarkArrow(tone),
  name: toneName(tone),
}));
