/** Keyboard and swipe step for the character detail sheet. */

export function isTypingTarget(el) {
  const tag = ((el && el.tagName) || '').toUpperCase();
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || !!(el && el.isContentEditable);
}

/**
 * Horizontal swipe only. Returns 1 (next), -1 (previous), or 0.
 * A gesture counts when horizontal travel is over 50px and more than
 * 1.5× the vertical travel, so scrolling the sheet is left alone.
 */
export function charNavDirection(dx, dy) {
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (adx > 50 && adx > 1.5 * ady) return dx < 0 ? 1 : -1;
  return 0;
}
