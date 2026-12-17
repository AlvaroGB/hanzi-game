// Hook for step (2) of the speakSentence fallback chain: build a sentence that
// is mostly a number (prices, times, dates, phone numbers) out of stored
// per-digit / per-unit clips. The composer itself is a later part — this stub
// reports "not handled" so speakSentence moves on to live TTS.
//
// Contract: resolve true only if the whole sentence was played (and, with
// `wait`, finished). Resolve false to let the chain continue. Never throw.
// eslint-disable-next-line no-unused-vars
export async function composeNumberSentence(text, { rate = 1, wait = false } = {}) {
  return false;
}
