// Single source of truth for every drill a learner can launch.
//
// Two facts the old "one drill per skill" model couldn't express, and which
// this registry exists to capture:
//   a) a skill contains MANY drills (Reading = read-in-context + opposites +
//      cloze + …), and
//   b) one drill trains MANY skills (Sentence Bloom builds Production AND
//      Reading AND Recall) — so it surfaces under each.
//
// A drill therefore carries a `skills` array (many-to-many; first entry is the
// primary skill it grades toward) rather than living under a single skill. It
// either drives the shared Study card runner (`launch:'study'` + a card `mode`)
// or a standalone surface (`launch:'bloom'`).
//
// `status:'soon'` marks drills that exist in the legacy game but haven't been
// ported to the minimal UI yet. They're listed here (and rendered, disabled) on
// purpose: the gap stays visible instead of being silently dropped, and the
// `mode` string is the name the ported Study card will register under.
//
// UNLOCK LADDER (`unlockAt`). Every skill must offer SOMETHING to practise from
// the very first session, but pouring all twenty-odd drills on a beginner is both
// overwhelming and pedagogically backwards. So each drill carries `unlockAt` —
// the number of DISTINCT STUDIED MEANINGS (words with ≥1 successful rep on any
// skill; the same figure as the "Studied" stat — see data.js `getItemsStudied`)
// at which it becomes available. Reviews do NOT raise this meter (unlike daily
// ranks, which count cards — see docs/PACING.md).
//
// Three rules shape the ladder:
//   1. BASELINE PER SKILL — every skill has at least one `unlockAt: 0` drill (its
//      most fundamental high-yield exercise), so Smart Mix always has something
//      to practise in each of the six skills from the very first session.
//      Named homework (path, Your drills, All-drills, unlock toasts) uses
//      `focusAt` when set, so a sentence drill can stay in the mix without
//      appearing as a day-0 tap target.
//   2. TRIAL-FIRST, THEN DRIP — front-load high-value modes so a Regular user
//      (~4–5 new meanings/day) sees depth in the free trial week and first paid
//      month (refund window), then specialty tools drip for stickiness. Smart Mix
//      throttles appearance (guest-star → cooldown in modeMix.js); the ladder only
//      decides *eligibility*. Last unlock stays under the ~2,503 HSK 1–3 ceiling.
//   3. HIGHEST VALUE FIRST — non-baseline drills ordered by pedagogical yield
//      (ascending unlockAt = value order).
import { numberTimeReady } from '../utils/numberDictation.js';
import { lookAlikesReady } from '../constants/confusables.js';
import { readPinnedDrillsRecord, writePinnedDrillsRecord } from '../utils/progressSideStores.js';

export const DRILLS = [
  // ——— Live: ported to the minimal Study runner ———
  { id: 'recall', label: 'Recall meaning', blurb: 'See the character — no sound until you ask — and recall the meaning',
    skills: ['recall'], launch: 'study', mode: 'recall', status: 'live', unlockAt: 0, glyph: '意' },
  // unlockAt 0 so Smart Mix can teach a word inside a sentence; focusAt hides
  // the named drill until a sentence is a fair ask. The mix still refuses a
  // line whose other tokens are unknown (see readingSample / pickZeroLevelSentence).
  { id: 'read-context', label: 'Read in context', blurb: 'Work out the word inside a sentence',
    skills: ['reading'], launch: 'study', mode: 'reading', status: 'live', unlockAt: 0, focusAt: 4, glyph: '读' },
  { id: 'listening', label: 'Word listening', blurb: 'Hear a word, then pick what it means',
    skills: ['listening'], launch: 'study', mode: 'listening', status: 'live', unlockAt: 0, glyph: '听' },
  { id: 'tone-match', label: 'Tone match', blurb: 'Hear it, pick the right tones',
    skills: ['phonetics'], launch: 'study', mode: 'phonetics', status: 'live', unlockAt: 0, glyph: '声' },
  { id: 'writing', label: 'Stroke order', blurb: 'Trace the character stroke by stroke',
    skills: ['writing'], launch: 'study', mode: 'writing', status: 'live', unlockAt: 0, focusAt: 5, glyph: '写' },
  { id: 'say-it', label: 'Say it out loud', blurb: 'See the English, say the Chinese',
    skills: ['production'], launch: 'study', mode: 'production', status: 'live', unlockAt: 0, focusAt: 4, glyph: '说' },
  // Flagship standalone. unlockAt 0 keeps production's mix baseline; focusAt
  // waits until the learner has a small word bank to grow from.
  { id: 'sentence-bloom', label: 'Sentence Bloom', blurb: 'Grow one word into a full sentence',
    skills: ['production', 'reading', 'recall'], launch: 'bloom', mode: null, status: 'live', unlockAt: 0, focusAt: 10, glyph: '长' },
  // Standalone ear-training — unanchored from vocabulary (pure tones + minimal
  // pairs), so it's available from the very first day. Launches its own flow.
  { id: 'tone-gym', label: 'Tone gym', blurb: 'Train your ear: tones and tricky sound pairs',
    skills: ['phonetics'], launch: 'tones', mode: null, status: 'live', unlockAt: 0, glyph: '耳' },
  // Standalone Characters practice — timed hand-writing of known glyphs.
  // Launched from Characters (and the All-drills picker); not Smart Mix.
  { id: 'notebook-copy', label: 'Handwriting', blurb: 'Use pen and paper: copy Learning characters before they fade',
    skills: ['writing', 'reading'], launch: 'notebook', mode: null, status: 'live', unlockAt: 10, glyph: '本' },

  // ——— Non-baseline drills (the unlock ladder) ———
  // Listed in unlock order (= value order). HAND-TUNED for trial-first marketing
  // (docs/PACING.md). Do NOT run `scripts/compute-drill-ladder.mjs --write` — it
  // still encodes an obsolete quadratic. Keep unlockAt strictly increasing and
  // under the HSK 1–3 corpus ceiling; update drills.test.js when re-ranking.
  //
  // W0 Spark (trial week @ ~5 meanings/day) → W1 Toolkit (first month) → W2 craft/mastery.
  // L1 → Chinese lane (native meaning → produce Chinese) — front-loaded so
  // recognition isn't the only early habit. Recall word is the first unlock.
  { id: 'recall-produce', label: 'Recall word', blurb: 'See the meaning, recall the Chinese word',
    skills: ['recall'], launch: 'study', mode: 'recall-produce', status: 'live', unlockAt: 8, glyph: '唤' },
  { id: 'char-discover', label: 'Next characters', blurb: 'Meet new high-frequency characters, one by one',
    skills: ['writing', 'recall'], launch: 'study', mode: 'char-discover', status: 'live', unlockAt: 12, glyph: '新' },
  { id: 'char-meaning', label: 'Character meaning', blurb: 'Recall the meaning of a single character',
    skills: ['recall', 'writing'], launch: 'study', mode: 'char-meaning', status: 'live', unlockAt: 25, glyph: '字' },
  // Phonetics' second drill (Tone match is the baseline): the word in hanzi, one
  // tone to choose per character. Slots here because it's what turns "I can read
  // it" into "I can say it right", and by ~30 meanings the learner has heard the
  // tones many times over and Tone Gym has drilled the contours in isolation —
  // so recalling a known word's tones is a fair ask, not a cold guess.
  { id: 'tone-marks', label: 'Tone marks', blurb: 'Give each character in the word its tone',
    skills: ['phonetics'], launch: 'study', mode: 'tone-marks', status: 'live', unlockAt: 30, glyph: '调' },
  { id: 'pick-character', label: 'Pick the character', blurb: 'Choose the right hanzi for a meaning',
    skills: ['writing', 'recall'], launch: 'study', mode: 'char-pick', status: 'live', unlockAt: 35, glyph: '选' },
  { id: 'listen-sentence', label: 'Sentence listening', blurb: 'Hear a full sentence, then check you understood',
    skills: ['listening'], launch: 'study', mode: 'listen-sentence', status: 'live', unlockAt: 18, glyph: '句' },
  { id: 'opposites', label: 'Opposites', blurb: 'Pick the word that means the reverse',
    skills: ['reading'], launch: 'study', mode: 'antonym', status: 'live', unlockAt: 55, glyph: '反' },
  // Beyond unlockAt, number-time needs studied digit words (`requiresReady`).
  { id: 'number-time', label: 'Numbers & time', blurb: 'Hear a number, time, date, price, year, age or temperature — type it in',
    skills: ['listening'], launch: 'study', mode: 'number-time', status: 'live', unlockAt: 70, glyph: '数',
    requiresReady: numberTimeReady, readyHint: 'Study the number words (一, 二, 三…) first — this drill builds on them.' },
  { id: 'listen-choice', label: 'Which word', blurb: 'Hear it, pick the word you heard from sound-alikes',
    skills: ['listening'], launch: 'study', mode: 'listen-choice', status: 'live', unlockAt: 90, glyph: '聆' },
  { id: 'dictation', label: 'Dictation', blurb: 'Hear it, then spell the word from tiles',
    skills: ['listening', 'writing'], launch: 'study', mode: 'dictation', status: 'live', unlockAt: 110, glyph: '默' },
  // English meaning → assemble the Chinese word from character tiles (no pinyin cue).
  { id: 'assemble-word', label: 'Assemble word', blurb: 'Build the Chinese word from its meaning',
    skills: ['production', 'writing', 'recall'], launch: 'study', mode: 'assemble-word', status: 'live', unlockAt: 120, glyph: '组' },
  { id: 'sentence-builder', label: 'Sentence builder', blurb: 'Arrange the words into a correct sentence',
    skills: ['reading'], launch: 'study', mode: 'sentence-builder', status: 'live', unlockAt: 130, glyph: '排' },
  { id: 'cloze', label: 'Cloze', blurb: 'Fill the blank in a sentence',
    skills: ['reading'], launch: 'study', mode: 'cloze', status: 'live', unlockAt: 160, glyph: '填' },
  // Particles/preps show up early in HSK 1; surface GrammarCard once sentence drills exist.
  { id: 'grammar', label: 'Grammar points', blurb: 'Drill particles and sentence patterns',
    skills: ['reading', 'production'], launch: 'study', mode: 'grammar', status: 'live', unlockAt: 180, glyph: '语' },
  { id: 'grammar-apply', label: 'Apply it', blurb: 'Use the pattern in a real sentence',
    skills: ['reading'], launch: 'study', mode: 'grammar-apply', status: 'live', unlockAt: 190, glyph: '用' },
  { id: 'speed-reading', label: 'Speed reading', blurb: 'Read the sentence aloud before time runs out',
    skills: ['reading', 'phonetics'], launch: 'study', mode: 'speed-reading', status: 'live', unlockAt: 200, glyph: '速' },
  { id: 'measure-word', label: 'Measure words', blurb: 'Recall the classifier a noun takes',
    skills: ['recall'], launch: 'study', mode: 'measure-word', status: 'live', unlockAt: 220, glyph: '量' },
  { id: 'synonym', label: 'Synonyms', blurb: 'Match a word to its near-twin',
    skills: ['reading'], launch: 'study', mode: 'synonym', status: 'live', unlockAt: 280, glyph: '近' },
  { id: 'sentence-shadow', label: 'Sentence shadow', blurb: 'Hear a sentence, repeat it aloud, rate yourself',
    skills: ['production'], launch: 'study', mode: 'sentence-shadow', status: 'live', unlockAt: 350, glyph: '影' },
  { id: 'in-context', label: 'In context', blurb: 'Choose the meaning a sentence calls for',
    skills: ['reading'], launch: 'study', mode: 'context', status: 'live', unlockAt: 450, glyph: '境' },
  { id: 'collocation', label: 'Collocations', blurb: 'Choose the word that fits the phrase',
    skills: ['production', 'reading'], launch: 'study', mode: 'collocation', status: 'live', unlockAt: 550, glyph: '配' },
  // Beyond unlockAt, needs at least one studied single-char with a curated look-alike.
  { id: 'look-alikes', label: 'Look-alikes', blurb: 'Tell confusable characters apart',
    skills: ['reading', 'writing'], launch: 'study', mode: 'char-disc', status: 'live', unlockAt: 650, glyph: '辨',
    requiresReady: lookAlikesReady, readyHint: 'Study single-character words that have look-alikes first' },
  { id: 'lookalike-match', label: 'Match twins', blurb: 'Give each look-alike character its pinyin or meaning',
    skills: ['reading', 'writing'], launch: 'study', mode: 'lookalike-match', status: 'live', unlockAt: 720, glyph: '贴',
    requiresReady: lookAlikesReady, readyHint: 'Study single-character words that have look-alikes first' },
  { id: 'register', label: 'Register', blurb: 'Pick the word that fits the situation',
    skills: ['production', 'reading'], launch: 'study', mode: 'register', status: 'live', unlockAt: 800, glyph: '礼' },
  { id: 'word-family', label: 'Word families', blurb: 'Spot the members that belong together',
    skills: ['reading', 'recall'], launch: 'study', mode: 'word-family', status: 'live', unlockAt: 950, glyph: '族' },
  // Hidden exercises: the Parts layer on character cards stays. These drills
  // are never offered (path, mix, pickers). Existing review metadata is left
  // in learner storage and is simply never scheduled.
  { id: 'radical-recall', label: 'Radical recall', blurb: 'Name characters that share a radical',
    skills: ['writing', 'recall'], launch: 'study', mode: 'radical-quiz', status: 'hidden', unlockAt: 1100, glyph: '部' },
  { id: 'spot-radical', label: 'Spot the radical', blurb: 'Find the radical inside a character',
    skills: ['writing'], launch: 'study', mode: 'radical-spot', status: 'hidden', unlockAt: 1400, glyph: '找' },
  // Concept drill. focusAt 0 so it can be opened immediately. unlockAt stays
  // near the ceiling so Smart Mix does not start serving it on day one.
  { id: 'next-word', label: 'Next word', blurb: 'Pick the only word that can come next',
    skills: ['reading'], launch: 'study', mode: 'word-chain', status: 'live', unlockAt: 1548, focusAt: 0, glyph: '续' },
  { id: 'build-word', label: 'Build the word', blurb: 'Assemble a word from its components',
    skills: ['writing'], launch: 'study', mode: 'component-build', status: 'live', unlockAt: 1550, glyph: '搭' },
];

// Highest unlockAt (build-word). Under the ~2,503 HSK 1–3 studyable ceiling.
export const LAST_UNLOCK = 1550;

// Items studied at which a drill unlocks (0 for a baseline drill).
export function drillUnlockAt(drill) {
  return drill.unlockAt || 0;
}

// When the learner may open this drill on purpose (path, Your drills, All-drills,
// unlock toast). Defaults to unlockAt. Smart Mix still uses unlockAt so a
// baseline mode can appear inside a new-word stream before it is homework.
export function drillFocusAt(drill) {
  if (!drill) return 0;
  if (Number.isFinite(drill.focusAt)) return drill.focusAt;
  return drillUnlockAt(drill);
}

// A drill's availability given the learner's cumulative items studied
// (`itemsStudied`, a number — see data.js `getItemsStudied`):
//   'soon'     — not yet ported to the minimal UI (can't be launched at all)
//   'locked'   — ported, but not enough studied yet to earn it
//   'unlocked' — ready to launch
// Called with no count, only the `unlockAt: 0` baselines read as unlocked — the
// safe default for any caller that hasn't computed progress yet.
export function drillState(drill, itemsStudied = 0) {
  if (!drill) return 'soon';
  if (drill.status !== 'live') return 'soon';
  return (itemsStudied || 0) >= drillUnlockAt(drill) ? 'unlocked' : 'locked';
}

export function isDrillUnlocked(drill, itemsStudied = 0) {
  return drillState(drill, itemsStudied) === 'unlocked';
}

export function drillFocusState(drill, itemsStudied = 0) {
  if (!drill) return 'soon';
  if (drill.status !== 'live') return 'soon';
  return (itemsStudied || 0) >= drillFocusAt(drill) ? 'unlocked' : 'locked';
}

export function isDrillFocusUnlocked(drill, itemsStudied = 0) {
  return drillFocusState(drill, itemsStudied) === 'unlocked';
}

// Data-readiness gate, layered ON TOP of the items-studied count.
// Explicit `requiresReady` predicates (e.g. number-time digits) live on the
// drill entry. Full "would this focused session be empty?" checks live in
// drillContentReady.js (`isDrillContentReady`) — the picker must use that so
// no study drill launches into an empty pool.
export function drillReady(drill, studiedSet) {
  if (!drill.requiresReady) return true;
  return !!studiedSet && drill.requiresReady(studiedSet);
}

// Count-only picker state. Prefer drillContentReady.drillPickerState when an
// srsMap is available — that also locks drills with no renderable content.
export function drillPickerState(drill, itemsStudied = 0, studiedSet = null) {
  const state = drillFocusState(drill, itemsStudied);
  if (state === 'unlocked' && !drillReady(drill, studiedSet)) return 'locked';
  return state;
}

export function getDrill(id) {
  return DRILLS.find(d => d.id === id) || null;
}

// The colour a drill leads with — its PRIMARY skill (skills[0]), as the CSS token
// the All-drills picker paints it with (`var(--mn-skill-<key>)`). One source of
// truth so a drill-unlock notification's icon matches its colour in the picker.
export function drillSkillColor(drill) {
  const key = drill?.skills?.[0];
  return key ? `var(--mn-skill-${key})` : 'var(--mn-skill-reading)';
}

// The drill that registers a given Study card mode — lets a running session map
// the card it's showing back to the catalogue entry (e.g. to flag it "New").
export function getDrillByMode(mode) {
  return DRILLS.find(d => d.launch === 'study' && d.mode === mode) || null;
}

// Every live drill the learner has earned at a given items-studied count, in
// unlock order — powers the unlock-notification feed and "what did I just get?".
export function unlockedLiveDrills(itemsStudied = 0) {
  return DRILLS
    .filter(d => d.status === 'live' && isDrillFocusUnlocked(d, itemsStudied))
    .sort((a, b) => drillFocusAt(a) - drillFocusAt(b) || a.unlockAt - b.unlockAt);
}

// Seeded 0..1 RNG (mulberry32) so Home can feature a stable daily trio.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick up to `count` unlocked, data-ready drills of different primary skills
 * (skills[0]). Used on Today for a small featured set instead of "All drills".
 * `seed` makes the shuffle deterministic (e.g. YYYYMMDD); omit for pure random.
 * `excludeIds` drops drills already on screen (e.g. Tone Gym as the hero).
 */
export function pickFeaturedDrills(itemsStudied = 0, studiedSet = null, {
  count = 3,
  excludeIds = [],
  seed = null,
  // Optional: (drill) => boolean — when set, also requires content readiness
  // (see drillContentReady.isDrillContentReady). Home passes this so featured
  // tiles never deep-link into an empty focused session.
  isContentReady = null,
} = {}) {
  const exclude = new Set(excludeIds || []);
  const pool = DRILLS.filter(d =>
    d.status === 'live'
    && d.id !== 'grammar'
    && d.id !== 'grammar-apply'
    && d.id !== 'next-word'
    && isDrillFocusUnlocked(d, itemsStudied)
    && drillReady(d, studiedSet)
    && (!isContentReady || isContentReady(d))
    && !exclude.has(d.id)
  );
  if (pool.length === 0 || count <= 0) return [];

  const rng = mulberry32(seed == null ? (Date.now() >>> 0) : (seed >>> 0));
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const picked = [];
  const usedSkills = new Set();
  // Prefer distinct primary skills so the trio feels like three different types.
  for (const d of shuffled) {
    if (picked.length >= count) break;
    const sk = d.skills?.[0];
    if (sk && usedSkills.has(sk)) continue;
    if (sk) usedSkills.add(sk);
    picked.push(d);
  }
  // Fill if fewer unique skills than requested (very early unlock ladder).
  if (picked.length < count) {
    for (const d of shuffled) {
      if (picked.length >= count) break;
      if (picked.some(p => p.id === d.id)) continue;
      picked.push(d);
    }
  }
  return picked;
}

// The next still-locked LIVE drill the learner is working toward, or null once
// every live drill is unlocked. Lets the UI show "next unlock at N".
export function nextLockedDrill(itemsStudied = 0) {
  return DRILLS
    .filter(d => d.status === 'live' && !isDrillFocusUnlocked(d, itemsStudied))
    .sort((a, b) => drillFocusAt(a) - drillFocusAt(b) || a.unlockAt - b.unlockAt)[0] || null;
}

// Today's "Your drills" shelf: desktop 6×3 (18) under hero+path; phone still
// trims visually to 3-wide. Samples the live catalogue — unlocked and locked
// mixed, shuffled — so the wall shows the menu, not only what you can play.
export const HOME_DRILL_CAPACITY = 18;
/** One desktop row. Pins occupy this many leading slots; the rest still rotates. */
export const HOME_DRILL_ROW = 6;
// Pins ride the account save (progressSideStores `pinnedDrills`, scoped per
// account, last-writer-wins across devices). Storage format lives there.

/** Live catalogue ids, pin order, at most one row. Unknown ids are dropped. */
export function normalizePinnedDrillIds(ids) {
  const out = [];
  const seen = new Set();
  for (const id of ids || []) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    const drill = getDrill(id);
    if (!drill || drill.status !== 'live' || drill.id === 'grammar-apply') continue;
    seen.add(id);
    out.push(id);
    if (out.length >= HOME_DRILL_ROW) break;
  }
  return out;
}

export function readPinnedDrillIds() {
  try {
    return normalizePinnedDrillIds(readPinnedDrillsRecord()?.ids || []);
  } catch {
    return [];
  }
}

// Debounced cloud push (same pattern as charLedger/meaningOverrides): saveGame
// re-collects sideProgress, so the fresh pins ride the normal save path with
// all its clobber/shrink guards. Rapid toggles collapse into one write.
let _pinsCloudSyncTimer = null;
function schedulePinnedDrillsCloudSync() {
  if (typeof window === 'undefined') return;
  if (_pinsCloudSyncTimer) clearTimeout(_pinsCloudSyncTimer);
  _pinsCloudSyncTimer = setTimeout(() => {
    _pinsCloudSyncTimer = null;
    import('../utils/saveLoad.js').then(({ saveGame, readLocalSaveData }) => {
      try {
        const existing = readLocalSaveData() || {};
        saveGame(existing.srsMap || {}, undefined, undefined);
      } catch { /* ignore */ }
    }).catch(() => {});
  }, 800);
}

/** Pin adds at the end of the row. A seventh pin drops the oldest. */
export function togglePinnedDrill(id) {
  const cur = readPinnedDrillIds();
  const next = cur.includes(id)
    ? cur.filter((x) => x !== id)
    : [...cur, id].slice(-HOME_DRILL_ROW);
  try { writePinnedDrillsRecord(next); } catch { /* private mode */ }
  schedulePinnedDrillsCloudSync();
  return next;
}
const HOME_SHELF_SEED_KEY = 'hanzi_home_drill_shelf_seed';

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function getHomeDrillShelfSeed() {
  try {
    const n = Number(sessionStorage.getItem(HOME_SHELF_SEED_KEY));
    if (Number.isFinite(n) && n !== 0) return n >>> 0;
    const fresh = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1;
    sessionStorage.setItem(HOME_SHELF_SEED_KEY, String(fresh));
    return fresh;
  } catch {
    return (Date.now() >>> 0) || 1;
  }
}

export function bumpHomeDrillShelfSeed() {
  try {
    const next = (getHomeDrillShelfSeed() + 0x9e3779b9) >>> 0 || 1;
    sessionStorage.setItem(HOME_SHELF_SEED_KEY, String(next));
    return next;
  } catch {
    return (Date.now() >>> 0) || 1;
  }
}

/**
 * @returns {{ drill: object, locked: boolean }[]}
 */
export function pickHomeDrillShelf(itemsStudied = 0, { capacity = HOME_DRILL_CAPACITY, seed = 0, pinnedIds = [] } = {}) {
  const pins = normalizePinnedDrillIds(pinnedIds);
  const pinSet = new Set(pins);
  const rng = mulberry32((seed ?? 0) >>> 0);
  const live = DRILLS.filter((d) => d.status === 'live' && d.id !== 'grammar-apply' && !pinSet.has(d.id));
  const pinned = pins.map((id) => {
    const drill = getDrill(id);
    return { drill, locked: !isDrillFocusUnlocked(drill, itemsStudied), pinned: true };
  });
  const restCap = Math.max(0, capacity - pinned.length);
  const unlocked = shuffleInPlace(
    live.filter((d) => isDrillFocusUnlocked(d, itemsStudied)),
    rng,
  );
  const locked = shuffleInPlace(
    live.filter((d) => !isDrillFocusUnlocked(d, itemsStudied)),
    rng,
  );

  if (locked.length === 0) {
    return [
      ...pinned,
      ...unlocked.slice(0, restCap).map((drill) => ({ drill, locked: false })),
    ];
  }
  if (unlocked.length === 0) {
    return [
      ...pinned,
      ...locked.slice(0, restCap).map((drill) => ({ drill, locked: true })),
    ];
  }

  // Roughly half-and-half when both sides are plentiful, so the wall reads as
  // the catalogue (playable + coming) rather than "your four, then a tease row".
  let unlockedSlots = Math.min(unlocked.length, Math.max(4, Math.round(restCap / 2)));
  let lockedSlots = Math.min(locked.length, restCap - unlockedSlots);
  if (unlockedSlots + lockedSlots < restCap) {
    unlockedSlots = Math.min(unlocked.length, restCap - lockedSlots);
  }

  const picked = [
    ...unlocked.slice(0, unlockedSlots).map((drill) => ({ drill, locked: false })),
    ...locked.slice(0, lockedSlots).map((drill) => ({ drill, locked: true })),
  ];
  return [...pinned, ...shuffleInPlace(picked, rng)];
}

// Drills tagged to a skill, live ones first (baseline → later unlocks), then
// soon. Powers a skill's expanded drill list in the picker.
export function drillsForSkill(skillKey) {
  const tagged = DRILLS.filter(d => d.skills.includes(skillKey) && d.status !== 'hidden');
  const live = tagged.filter(d => d.status === 'live').sort((a, b) => a.unlockAt - b.unlockAt);
  const soon = tagged.filter(d => d.status !== 'live').sort((a, b) => a.unlockAt - b.unlockAt);
  return [...live, ...soon];
}

// Distinct Study card modes a skill-focused ("Mixed") session may draw from —
// the UNLOCKED, study-runner drills tagged to that skill. A mixed Reading
// session blends 'reading' and, once earned, 'antonym'/'synonym'. Pass
// `itemsStudied` so a learner isn't blended into a drill they haven't unlocked.
export function liveModesForSkill(skillKey, itemsStudied = 0) {
  const out = [];
  for (const d of DRILLS) {
    if (d.launch === 'study' && d.mode && d.skills.includes(skillKey) && isDrillUnlocked(d, itemsStudied)) {
      if (!out.includes(d.mode)) out.push(d.mode);
    }
  }
  return out;
}

// Count of UNLOCKED, launchable drills tagged to a skill — for the collapsed
// skill-row summary ("3 drills").
export function unlockedDrillCountForSkill(skillKey, itemsStudied = 0) {
  return DRILLS.filter(d => d.skills.includes(skillKey) && isDrillFocusUnlocked(d, itemsStudied)).length;
}

// Count of live (ported) drills tagged to a skill, locked or not — the ceiling
// the learner is working toward.
export function liveDrillCountForSkill(skillKey) {
  return DRILLS.filter(d => d.status === 'live' && d.skills.includes(skillKey)).length;
}
