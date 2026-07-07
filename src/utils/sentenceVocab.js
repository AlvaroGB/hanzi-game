// ============================================================
// sentenceVocab.js — lazy accessor for the comprehensible-input index
// ============================================================
// Wraps src/constants/sentence-vocab.json (built by
// scripts/index-sentence-vocab.mjs, `npm run index:sentence-vocab`).
//
// The index is a compact map from a sentence key to the vocabulary
// meaning-IDs that sentence contains, plus a count of out-of-vocab
// (unknown) CJK tokens. The drill scorer intersects a sentence's IDs
// with the learner's srsMap to prefer sentences made of already-known
// words (i+1 comprehensible input) and penalizes `unknownCount`.
//
// The JSON is ~loaded on demand via dynamic import() so it code-splits
// out of the main bundle — consumers await getSentenceVocabIndex() (or
// the per-sentence helper) rather than importing the JSON eagerly.

/**
 * Deterministic key for one example sentence.
 * @param {string} headword  the example-sentences.json object key (a hanzi,
 *   or a meaning-ID for split words, e.g. "坏_broken")
 * @param {number} index     0-based position within that headword's array
 * @returns {string}
 */
export function sentenceKey(headword, index) {
  return `${headword}|${index}`;
}

let _indexPromise = null;

/**
 * Lazily loads and caches the raw index payload: { v, s }.
 * `s` maps sentenceKey → [ vocabIds: string[], unknownCount: number ].
 * @returns {Promise<{ v: number, s: Record<string, [string[], number]> }>}
 */
export function loadSentenceVocabRaw() {
  if (!_indexPromise) {
    _indexPromise = import('../constants/sentence-vocab.json').then(
      (m) => m.default ?? m,
    );
  }
  return _indexPromise;
}

/**
 * Lazily loads the index and returns just the sentence map `s`.
 * @returns {Promise<Record<string, [string[], number]>>}
 */
export async function getSentenceVocabIndex() {
  const raw = await loadSentenceVocabRaw();
  return raw.s;
}

/**
 * Look up one sentence's coverage.
 * @param {string} headword
 * @param {number} index
 * @returns {Promise<{ ids: string[], unknownCount: number } | null>}
 *   null when the sentence isn't in the index.
 */
export async function getSentenceVocab(headword, index) {
  const s = await getSentenceVocabIndex();
  const hit = s[sentenceKey(headword, index)];
  if (!hit) return null;
  return { ids: hit[0], unknownCount: hit[1] };
}

// ============================================================
// SYNC ACCESS for the (sync) drill-pool selectors in srs.js
// ============================================================
// The pool builders in srs.js run synchronously, but the index loads async.
// We resolve this the same way the app lazy-loads other assets: kick off the
// load when a study flow starts (preloadSentenceVocab), and expose a sync
// getter that returns `null` until the payload has resolved. Callers MUST treat
// `null` as "not ready → fall back to today's behavior" (never starve a drill).

let _loadedIndex = null; // the resolved `s` map, or null until ready

/**
 * Fire-and-forget: begin loading the index and cache it for sync access.
 * Idempotent — safe to call on every study-session start. Returns the same
 * promise as loadSentenceVocabRaw so callers may await it in tests.
 * @returns {Promise<Record<string, [string[], number]>>}
 */
export function preloadSentenceVocab() {
  return getSentenceVocabIndex().then((s) => {
    _loadedIndex = s;
    return s;
  });
}

/**
 * Sync accessor for one sentence's coverage. Returns `null` when the index has
 * not finished loading OR the sentence isn't indexed. Never throws.
 * @param {string} headword
 * @param {number} index
 * @returns {{ ids: string[], unknownCount: number } | null}
 */
export function getLoadedSentenceVocab(headword, index) {
  if (!_loadedIndex) return null;
  const hit = _loadedIndex[sentenceKey(headword, index)];
  if (!hit) return null;
  return { ids: hit[0], unknownCount: hit[1] };
}

/**
 * True once the index is resolved and sync lookups are live.
 * @returns {boolean}
 */
export function isSentenceVocabLoaded() {
  return _loadedIndex != null;
}

/**
 * Test-only: inject a resolved index synchronously so the sync path can be
 * exercised without awaiting a dynamic import. Pass `null` to reset.
 * @param {Record<string, [string[], number]> | null} s
 */
export function __setLoadedSentenceVocabForTest(s) {
  _loadedIndex = s;
}
