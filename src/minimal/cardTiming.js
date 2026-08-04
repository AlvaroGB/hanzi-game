// Drill card advance + autoplay timing.
// CSS durations in tokens.css (`.mn-card-leave` / `.mn-card-swap`) MUST match
// CARD_LEAVE_MS / CARD_ENTER_MS so JS never cuts an animation mid-flight.

/** Outgoing card fade-out. */
export const CARD_LEAVE_MS = 360;

/** Empty beat between cards (breathe). */
export const CARD_HOLD_MS = 140;

/** Incoming card fade-in. */
export const CARD_ENTER_MS = 420;

/**
 * Auto-play delay once a card is on screen.
 * CardSwap commits the new card when the enter phase starts, so waiting
 * CARD_ENTER_MS covers the fade; the extra settle gives a short breath before
 * the recording speaks (avoids “animation ends and audio is already playing”).
 */
export const CARD_AUTOPLAY_MS = CARD_ENTER_MS + 140;

/** Front→back reveal within the same card — no full enter, just a short settle. */
export const CARD_REVEAL_AUTOPLAY_MS = 180;

/**
 * Height expand when a flashcard opens front → back (RevealBlock).
 * CSS `.mn-reveal-shell` transition MUST match so JS unmount waits for the close.
 */
export const CARD_REVEAL_EXPAND_MS = 380;
