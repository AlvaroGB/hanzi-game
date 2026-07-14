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
// the number of DISTINCT STUDIED WORDS (words with ≥1 successful rep on any skill;
// the same figure as the "Studied" stat — see data.js `getItemsStudied`) at which
// it becomes available.
//
// Three rules shape the ladder:
//   1. BASELINE PER SKILL — every skill has at least one `unlockAt: 0` drill (its
//      most fundamental high-yield exercise), so there is always something to do
//      in each of the six skills from the very first session.
//   2. DELAYED, SPACED-OUT CADENCE — the early game must NOT feel like a firehose
//      of brand-new drills ("new drill, new drill, new drill"); the current drills
//      + Smart Mix already give rich variety. So unlocks are spread thin: the first
//      non-baseline drill lands at 50 studied words (not 5), and the gap between
//      consecutive unlocks WIDENS through the early/mid ladder — roughly a 10×
//      stretch of the old quadratic curve. The one twist: because the studyable
//      HSK 1–3 corpus is finite (~2,503 distinct meaning-items — 551+846+1,106),
//      a literal 10× would push the advanced tail past that ceiling and strand
//      drills as permanently-unreachable dead content (a guardrail violation). So
//      the sparse tail TAPERS (gaps ease back from ~200 down to ~60) so the final
//      drill lands comfortably under the corpus ceiling. Net effect: still steep-
//      early-then-flat, just an order of magnitude more patient, and every drill
//      stays reachable.
//   3. HIGHEST VALUE FIRST — the non-baseline drills are ordered by pedagogical
//      yield (most foundational/broadly-useful earliest), so the earliest, most
//      frequent rewards are also the most worth having. `unlockAt` already covers
//      the 'soon' drills, so each slots straight into the ladder when ported — and
//      a long-time learner past its milestone unlocks (and is notified) on ship.
import { numberTimeReady } from '../utils/numberDictation.js';

export const DRILLS = [
  // ——— Live: ported to the minimal Study runner ———
  { id: 'recall', label: 'Recall meaning', blurb: 'See the character, recall what it means',
    skills: ['recall'], launch: 'study', mode: 'recall', status: 'live', unlockAt: 0, glyph: '意' },
  { id: 'read-context', label: 'Read in context', blurb: 'Work out the word inside a sentence',
    skills: ['reading'], launch: 'study', mode: 'reading', status: 'live', unlockAt: 0, glyph: '读' },
  { id: 'opposites', label: 'Opposites', blurb: 'Pick the word that means the reverse',
    skills: ['reading'], launch: 'study', mode: 'antonym', status: 'live', unlockAt: 250, glyph: '反' },
  { id: 'synonym', label: 'Synonyms', blurb: 'Match a word to its near-twin',
    skills: ['reading'], launch: 'study', mode: 'synonym', status: 'live', unlockAt: 1050, glyph: '近' },
  { id: 'listening', label: 'Listen & understand', blurb: 'Hear it, choose the meaning',
    skills: ['listening'], launch: 'study', mode: 'listening', status: 'live', unlockAt: 0, glyph: '听' },
  { id: 'tone-match', label: 'Tone match', blurb: 'Hear it, pick the right tones',
    skills: ['phonetics'], launch: 'study', mode: 'phonetics', status: 'live', unlockAt: 0, glyph: '声' },
  { id: 'writing', label: 'Stroke order', blurb: 'Trace the character stroke by stroke',
    skills: ['writing'], launch: 'study', mode: 'writing', status: 'live', unlockAt: 0, glyph: '写' },
  { id: 'say-it', label: 'Say it aloud', blurb: 'Speak the word from its meaning',
    skills: ['production'], launch: 'study', mode: 'production', status: 'live', unlockAt: 0, glyph: '说' },
  // A flagship standalone surface launched from Home + the command palette, not a
  // within-skill variant — kept unlockAt 0 so it's never hidden behind a milestone.
  { id: 'sentence-bloom', label: 'Sentence Bloom', blurb: 'Grow one word into a full sentence',
    skills: ['production', 'reading', 'recall'], launch: 'bloom', mode: null, status: 'live', unlockAt: 0, glyph: '长' },
  // Standalone ear-training — unanchored from vocabulary (pure tones + minimal
  // pairs), so it's available from the very first day. Launches its own flow.
  { id: 'tone-gym', label: 'Tone Gym', blurb: 'Train your ear: tones and tricky sound pairs',
    skills: ['phonetics'], launch: 'tones', mode: null, status: 'live', unlockAt: 0, glyph: '耳' },

  // ——— Non-baseline drills (the unlock ladder) ———
  // Listed in unlock order (= value order); most are ported from the legacy game,
  // a few are new to the minimal UI.
  //
  // ⚠ HAND-TUNED LADDER — do NOT run `scripts/compute-drill-ladder.mjs --write`.
  // These milestones are a deliberate ~10×-delayed, tail-TAPERED curve (see rule 2
  // above): the early cadence is stretched to stop the "new drill every session"
  // firehose, and the advanced tail is eased back so the last drill stays under the
  // ~2,503-item HSK 1–3 corpus ceiling (reachability guardrail). The compute script
  // still produces the OLD pure-quadratic curve pinned to LAST_UNLOCK=500, so
  // running it with --write would silently revert this whole ladder and re-strand
  // nothing — but also undo the delay. To re-rank, edit values here by hand, keep
  // them strictly increasing and all < the corpus ceiling, then update
  // drills.test.js. See .claude/skills/drill-unlock-ladder.
  // ('status:soon' marks any drill not yet ported — still listed, rendered disabled.)
  { id: 'recall-produce', label: 'Recall word', blurb: 'See the meaning, recall the Chinese word',
    skills: ['recall'], launch: 'study', mode: 'recall-produce', status: 'live', unlockAt: 50, glyph: '唤' },
  { id: 'char-meaning', label: 'Character meaning', blurb: 'Recall the meaning of a single character',
    skills: ['recall', 'writing'], launch: 'study', mode: 'char-meaning', status: 'live', unlockAt: 100, glyph: '字' },
  { id: 'listen-sentence', label: 'Sentence listening', blurb: 'Hear a full sentence, then check you understood',
    skills: ['listening'], launch: 'study', mode: 'listen-sentence', status: 'live', unlockAt: 150, glyph: '句' },
  // Beyond crossing its unlockAt count, this drill needs the learner to have
  // actually STUDIED the number words it dictates — otherwise generation has no
  // digits to speak. `requiresReady` (a studied-word-Set predicate) + `readyHint`
  // let the picker/notifications treat it as still-locked until the data exists.
  { id: 'number-time', label: 'Numbers & time', blurb: 'Hear a number, time, date, price, year, age or temperature — type it in',
    skills: ['listening'], launch: 'study', mode: 'number-time', status: 'live', unlockAt: 200, glyph: '数',
    requiresReady: numberTimeReady, readyHint: 'Learn your number words first' },
  { id: 'listen-choice', label: 'Which word', blurb: 'Hear it, pick the word you heard from sound-alikes',
    skills: ['listening'], launch: 'study', mode: 'listen-choice', status: 'live', unlockAt: 350, glyph: '聆' },
  { id: 'dictation', label: 'Dictation', blurb: 'Hear it, then spell the word from tiles',
    skills: ['listening', 'writing'], launch: 'study', mode: 'dictation', status: 'live', unlockAt: 500, glyph: '默' },
  { id: 'sentence-builder', label: 'Sentence builder', blurb: 'Arrange the words into a correct sentence',
    skills: ['reading'], launch: 'study', mode: 'sentence-builder', status: 'live', unlockAt: 650, glyph: '排' },
  { id: 'cloze', label: 'Cloze', blurb: 'Fill the blank in a sentence',
    skills: ['reading'], launch: 'study', mode: 'cloze', status: 'live', unlockAt: 850, glyph: '填' },
  { id: 'measure-word', label: 'Measure words', blurb: 'Recall the classifier a noun takes',
    skills: ['recall'], launch: 'study', mode: 'measure-word', status: 'live', unlockAt: 1250, glyph: '量' },
  { id: 'sentence-shadow', label: 'Sentence shadow', blurb: 'Hear a sentence, repeat it aloud, rate yourself',
    skills: ['production'], launch: 'study', mode: 'sentence-shadow', status: 'live', unlockAt: 1400, glyph: '影' },
  { id: 'in-context', label: 'In context', blurb: 'Choose the meaning a sentence calls for',
    skills: ['reading'], launch: 'study', mode: 'context', status: 'live', unlockAt: 1550, glyph: '境' },
  { id: 'collocation', label: 'Collocations', blurb: 'Choose the word that fits the phrase',
    skills: ['production', 'reading'], launch: 'study', mode: 'collocation', status: 'live', unlockAt: 1700, glyph: '配' },
  { id: 'register', label: 'Register', blurb: 'Pick the word that fits the situation',
    skills: ['production', 'reading'], launch: 'study', mode: 'register', status: 'live', unlockAt: 1850, glyph: '礼' },
  { id: 'word-family', label: 'Word families', blurb: 'Spot the members that belong together',
    skills: ['reading', 'recall'], launch: 'study', mode: 'word-family', status: 'live', unlockAt: 1980, glyph: '族' },
  { id: 'radical-recall', label: 'Radical recall', blurb: 'Name characters that share a radical',
    skills: ['writing', 'recall'], launch: 'study', mode: 'radical-quiz', status: 'live', unlockAt: 2080, glyph: '部' },
  { id: 'look-alikes', label: 'Look-alikes', blurb: 'Tell confusable characters apart',
    skills: ['reading', 'writing'], launch: 'study', mode: 'char-disc', status: 'live', unlockAt: 2180, glyph: '辨' },
  { id: 'pick-character', label: 'Pick the character', blurb: 'Choose the right hanzi for a meaning',
    skills: ['writing', 'recall'], launch: 'study', mode: 'char-pick', status: 'live', unlockAt: 2260, glyph: '选' },
  { id: 'spot-radical', label: 'Spot the radical', blurb: 'Find the radical inside a character',
    skills: ['writing'], launch: 'study', mode: 'radical-spot', status: 'live', unlockAt: 2320, glyph: '找' },
  { id: 'build-word', label: 'Build the word', blurb: 'Assemble a word from its components',
    skills: ['writing'], launch: 'study', mode: 'component-build', status: 'live', unlockAt: 2380, glyph: '搭' },
  { id: 'grammar', label: 'Grammar points', blurb: 'Drill particles and sentence patterns',
    skills: ['reading', 'production'], launch: 'study', mode: 'grammar', status: 'live', unlockAt: 2440, glyph: '语' },
];

// The items-studied count at which the very last drill unlocks — the far end of
// the unlock journey. Kept in sync with the highest `unlockAt` above (grammar).
// Sits under the ~2,503-item HSK 1–3 studyable ceiling so every drill is reachable.
// (Note: scripts/compute-drill-ladder.mjs still carries its own LAST_UNLOCK=500 for
// the old quadratic curve — see the hand-tuned-ladder warning above; don't run it.)
export const LAST_UNLOCK = 2440;

// Items studied at which a drill unlocks (0 for a baseline drill).
export function drillUnlockAt(drill) {
  return drill.unlockAt || 0;
}

// A drill's availability given the learner's cumulative items studied
// (`itemsStudied`, a number — see data.js `getItemsStudied`):
//   'soon'     — not yet ported to the minimal UI (can't be launched at all)
//   'locked'   — ported, but not enough studied yet to earn it
//   'unlocked' — ready to launch
// Called with no count, only the `unlockAt: 0` baselines read as unlocked — the
// safe default for any caller that hasn't computed progress yet.
export function drillState(drill, itemsStudied = 0) {
  if (drill.status !== 'live') return 'soon';
  return (itemsStudied || 0) >= drillUnlockAt(drill) ? 'unlocked' : 'locked';
}

export function isDrillUnlocked(drill, itemsStudied = 0) {
  return drillState(drill, itemsStudied) === 'unlocked';
}

// Data-readiness gate, layered ON TOP of the items-studied count. Most drills
// have none (always ready once unlocked). A drill with a `requiresReady`
// predicate — e.g. Numbers & time, which can't dictate a number the learner
// hasn't studied the digits for — is only ready when that predicate passes for
// the learner's studied-word Set (`buildStudiedIdSet`). `readyHint` on the entry
// is the picker's "why it's still locked" caption. One source of truth: both the
// picker and the unlock-notification scan consult this.
export function drillReady(drill, studiedSet) {
  if (!drill.requiresReady) return true;
  return !!studiedSet && drill.requiresReady(studiedSet);
}

// Picker-facing availability: like drillState, but a count-unlocked drill whose
// data isn't ready yet (see drillReady) reads as 'locked' rather than launchable,
// so the picker never shows it as tappable/"New" before its prereqs are studied.
export function drillPickerState(drill, itemsStudied = 0, studiedSet = null) {
  const state = drillState(drill, itemsStudied);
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
    .filter(d => d.status === 'live' && isDrillUnlocked(d, itemsStudied))
    .sort((a, b) => a.unlockAt - b.unlockAt);
}

// The next still-locked LIVE drill the learner is working toward, or null once
// every live drill is unlocked. Lets the UI show "next unlock at N".
export function nextLockedDrill(itemsStudied = 0) {
  return DRILLS
    .filter(d => d.status === 'live' && !isDrillUnlocked(d, itemsStudied))
    .sort((a, b) => a.unlockAt - b.unlockAt)[0] || null;
}

// Drills tagged to a skill, live ones first (baseline → later unlocks), then
// soon. Powers a skill's expanded drill list in the picker.
export function drillsForSkill(skillKey) {
  const tagged = DRILLS.filter(d => d.skills.includes(skillKey));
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
  return DRILLS.filter(d => d.skills.includes(skillKey) && isDrillUnlocked(d, itemsStudied)).length;
}

// Count of live (ported) drills tagged to a skill, locked or not — the ceiling
// the learner is working toward.
export function liveDrillCountForSkill(skillKey) {
  return DRILLS.filter(d => d.status === 'live' && d.skills.includes(skillKey)).length;
}
