// ── Sentence Bloom — saved expansions store ──────────────────────────────────
// The blooms a learner grows are worth keeping: the richer ones are personalised
// sentences they can come back to and re-practice aloud. We persist them per seed
// word so the Library can surface "sentences you've grown" inside each word.
//
// Shape in localStorage (key `hanzi_blooms`):
//   { [seedId]: Bloom[] }   // most-recent first
//   Bloom = { ts:number, steps: Step[] }
//   Step  = { hanzi, pinyin, english, added, newWords }
//
// A "session" of growing one sentence is identified by its first step's hanzi —
// while a session is open the drill saves repeatedly as it grows, and we keep a
// single entry updated to its deepest reach rather than piling up partials.

const BLOOMS_KEY = 'hanzi_blooms';

// Don't bother saving a bloom that never grew past its seed sentence — a lone
// starter line carries no earned value.
const MIN_SAVABLE_STEPS = 2;
// Cap per word so the store can't grow unbounded; oldest sessions drop off.
const MAX_PER_WORD = 8;

export function loadBlooms() {
  try {
    const raw = localStorage.getItem(BLOOMS_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

function persist(store) {
  try { localStorage.setItem(BLOOMS_KEY, JSON.stringify(store)); } catch { /* quota — non-fatal */ }
}

// Pure merge — unit-testable without localStorage. Returns a NEW store object.
// Rules:
//  • ignore sessions shorter than MIN_SAVABLE_STEPS
//  • a session is keyed by steps[0].hanzi; if one with that opener already exists
//    for this seed, replace it ONLY when the incoming one is at least as deep
//    (so a fresh shallow re-attempt never clobbers a richer saved bloom)
//  • otherwise prepend as a new entry; trim to MAX_PER_WORD
export function addBloom(store, seedId, steps, now) {
  if (!seedId || !Array.isArray(steps) || steps.length < MIN_SAVABLE_STEPS) return store;
  const opener = steps[0]?.hanzi;
  const next = { ...(store || {}) };
  const list = Array.isArray(next[seedId]) ? next[seedId].slice() : [];
  const entry = { ts: now, steps };

  const sameIdx = list.findIndex(b => b.steps?.[0]?.hanzi === opener);
  if (sameIdx >= 0) {
    if ((list[sameIdx].steps?.length || 0) > steps.length) return store; // keep the deeper one
    list.splice(sameIdx, 1); // drop the older, shallower version of this session
  }
  list.unshift(entry);
  next[seedId] = list.slice(0, MAX_PER_WORD);
  return next;
}

// Persisting wrapper used by the drill.
export function saveBloom(seedId, steps, now = Date.now()) {
  const updated = addBloom(loadBlooms(), seedId, steps, now);
  persist(updated);
  return updated;
}

export function bloomsForWord(seedId) {
  const list = loadBlooms()[seedId];
  return Array.isArray(list) ? list : [];
}

export function deleteBloom(seedId, ts) {
  const store = loadBlooms();
  const list = store[seedId];
  if (!Array.isArray(list)) return store;
  const kept = list.filter(b => b.ts !== ts);
  if (kept.length) store[seedId] = kept; else delete store[seedId];
  persist(store);
  return store;
}

// Split a sentence around its newly-grown span so the UI can emphasise only the
// growth. lastIndexOf handles the common "appended to the end" case cleanly.
// Shared by the live drill and the Library replay. Pure.
export function splitAdded(hanzi, added) {
  if (!hanzi) return { before: '', mid: '', after: '' };
  if (!added || added === hanzi || !hanzi.includes(added)) {
    return { before: '', mid: hanzi, after: '' };
  }
  const idx = hanzi.lastIndexOf(added);
  return { before: hanzi.slice(0, idx), mid: added, after: hanzi.slice(idx + added.length) };
}
