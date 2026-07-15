// Client for the "why am I wrong?" micro-coach (B1). On a missed multiple-choice
// card, this fetches ONE targeted coaching line for the confused pair, CACHE
// FIRST so repeat misses (across the whole userbase) are free:
//
//   1. Guest gate — no signed-in user → never fire (matches Sentence Bloom /
//      Tea House: AI features are for signed-in learners; guests get nothing).
//   2. Read the shared, world-readable Firestore cache coaching/{key} directly
//      (a cheap read, no LLM, no serverless call). Hit → return the line.
//   3. Miss → POST /api/coach. The server re-checks the cache with the Admin SDK
//      (dedupes concurrent cold misses), generates once on DeepSeek, and
//      write-throughs the result. It also enforces the Pro/entitlement gate, so
//      a free learner's cold miss just 402s → we resolve null (show nothing).
//
// NEVER throws and NEVER blocks the drill: every failure path resolves to null,
// and the card shows the line only if/when it arrives (no spinner, no error).
import { doc, getDoc } from 'firebase/firestore';
import { db, auth, authHeaders, isFirebaseEnabled } from '../firebase';
import { coachCacheKey } from './coachCacheKey.js';

// Per-session memo so re-mounting the same card (or re-encountering the same
// confusion) never refetches: resolved lines and in-flight promises by key.
const _resolved = new Map(); // key -> string | null
const _inflight = new Map(); // key -> Promise<string|null>

function trimWord(w) {
  if (!w || !w.id || !w.hanzi) return null;
  return {
    id: w.id,
    hanzi: w.hanzi,
    pinyin: w.pinyin || '',
    english: w.english || '',
  };
}

// Resolve a coaching line for a confusion, or null. Args:
//   target, wrong — { id, hanzi, pinyin, english } (wrong = what they picked)
//   mode          — the drill mode ('char-disc' | 'char-pick' | 'antonym' | …)
//   reason, tip   — optional prompt context (bank reason tag / curated pair tip)
export async function fetchCoachLine({ target, wrong, mode, reason, tip }) {
  // Guest gate: no signed-in user → no coaching (and no wasted call).
  if (!auth?.currentUser) return null;

  const t = trimWord(target);
  const w = trimWord(wrong);
  if (!t || !w) return null;

  const key = coachCacheKey({ targetId: t.id, mode, wrongId: w.id });
  if (_resolved.has(key)) return _resolved.get(key);
  if (_inflight.has(key)) return _inflight.get(key);

  const run = (async () => {
    // 1. World-readable shared cache — a cheap read, no LLM.
    if (isFirebaseEnabled && db) {
      try {
        const snap = await getDoc(doc(db, 'coaching', key));
        if (snap.exists()) {
          const line = snap.data()?.line || null;
          if (line) return line;
        }
      } catch {
        // Cache read blocked/offline → fall through to the endpoint.
      }
    }

    // 2. Cold miss → ask the server (which caches the result for everyone next).
    try {
      const resp = await fetch('/api/coach', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ target: t, wrong: w, mode, reason, tip }),
      });
      if (!resp.ok) return null; // 401/402 (not Pro) / 429 / 5xx → silent no-op
      const data = await resp.json().catch(() => null);
      return data?.line || null;
    } catch {
      return null; // network error / API unreachable → drill flow untouched
    }
  })();

  _inflight.set(key, run);
  const line = await run;
  _inflight.delete(key);
  _resolved.set(key, line); // memo hits AND misses so we never refetch a dud
  return line;
}
