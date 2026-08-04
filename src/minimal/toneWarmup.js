// Session handoff after a Tone Gym warm-up round.
// Until the ear is fully mastered, Today still recommends Tone Gym first —
// but after the learner finishes one round this session, we hand the primary
// CTA to Smart Mix so they can learn words and feel progress (not get stuck
// looping Tone Gym forever).

const KEY = 'hanzi_tone_warmup_done_session';

export function markToneWarmupDone() {
  try { sessionStorage.setItem(KEY, '1'); } catch { /* private mode */ }
}

export function isToneWarmupDone() {
  try { return sessionStorage.getItem(KEY) === '1'; }
  catch { return false; }
}

/** Test helper */
export function clearToneWarmupDone() {
  try { sessionStorage.removeItem(KEY); } catch { /* */ }
}
