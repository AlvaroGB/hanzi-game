// Shared cache-key builder for the "why am I wrong?" micro-coach (B1).
//
// A confusion is keyed by the tuple (targetId, drill-mode, wrongId): the same
// wrong-answer explanation is identical for every learner, so the key space is
// finite and a global Firestore cache (coaching/{key}) converges to ~free.
// Included from BOTH the client (src/utils/microCoach.js, which reads the cache)
// and the server (api/_ai/coach.js, which generates + write-through-writes it),
// so the two sides MUST agree byte-for-byte on the key — hence this one pure,
// dependency-free module. Never parsed back: only structural equality matters.
//
// `v1` prefix lets us invalidate the whole cache by bumping it if the prompt or
// output shape ever changes (a stale line under an old prompt shouldn't leak).
const VERSION = 'v1';

// Firestore document ids may not contain '/', may not be '.' or '..', and are
// capped at 1500 bytes. Vocab ids can carry Chinese characters and single
// underscores (e.g. 休息_rest_v), all of which are legal in a doc id; we only
// need to neutralise '/' and clamp length. The mode is a short ASCII slug.
function safe(part) {
  return String(part == null ? '' : part).replace(/\//g, '_').trim();
}

export function coachCacheKey({ targetId, mode, wrongId }) {
  const key = [VERSION, safe(targetId), safe(mode) || 'x', safe(wrongId)].join('__');
  // Well under the 1500-byte doc-id ceiling for any real vocab tuple; clamp
  // defensively so a pathological input can never produce an illegal id.
  return key.slice(0, 480);
}
