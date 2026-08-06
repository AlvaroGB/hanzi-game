// ── Tea House — learner knowledge-state extractor ────────────────────────────
// Builds the `vocabContext` payload the conversational LLM (Yun) uses to keep
// speech comprehensible while pushing the learner's edges. This is the bridge
// between the SRS (what the learner knows, per skill dimension) and the prompt.
//
// The six skill dimensions live independently on each srsMap entry:
//   recall · reading · listening · production · phonetics · writing
// Knowing a word for *recognition* is not the same as being able to *produce*
// it in speech — so the model is told both, and calibrates challenge per word:
//   • speak listening-strong words freely / faster
//   • elicit production-ready words (ask questions that require saying them)
//   • reinforce weak words by weaving them into its own speech
//   • never assume production for words known only by recognition
//
// Pure data in, pure data out — unit-testable without React.

import { VOCAB_BY_ID } from '../constants/vocabData.js';

const SPEAK_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

const card = (entry, skill) => (entry && typeof entry[skill] === 'object' ? entry[skill] : null);
const studied = (entry) => !!entry && entry.lastSeen > 0;

const DAY_MS = 86400000;
// Start-of-today in the caller's local time. Words touched at/after this instant
// are "studied today" — the freshest possible retrieval targets. Kept as a helper
// so tests can reason about the boundary without re-deriving it.
const startOfToday = (nowMs = Date.now()) => {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
// Total successful reps across every skill track — a cheap proxy for maturity.
// A word freshly introduced today has very few reps; one merely reviewed today
// (learned long ago) has many. Used only to *order* today's words, not gate them.
const totalReps = (entry) =>
  SPEAK_SKILLS.reduce((n, sk) => n + (card(entry, sk)?.repetitions || 0), 0);

// Maturity per skill card, mirroring the design doc's thresholds.
const isMature = (c) => !!c && c.lastSeen > 0 && (c.interval ?? 0) >= 7;
const isWeak = (c) => !!c && c.lastSeen > 0 && ((c.easeFactor ?? 2.5) < 2.0 || (c.interval ?? 0) < 3);

// A word is "production-ready" when the learner recognises it AND has produced
// it before — safe for Yun to elicit rather than just expose.
const isProductionReady = (entry) => isMature(card(entry, 'recall')) && (card(entry, 'production')?.lastSeen ?? 0) > 0;

/**
 * Build the LLM vocabulary/knowledge context from an srsMap.
 * @param {object} srsMap        the learner's SRS state (multi-skill entries)
 * @param {object} [opts]
 * @param {string[]} [opts.studentFacts]  durable facts about the learner
 * @param {object} [opts.yunPersona]      attitude / interests / mood / day crumb
 * @param {number} [opts.maxKnown=240]    cap on knownWords list (token budget)
 * @param {number} [opts.now]             override for "now" (ms) — tests only; defaults to Date.now()
 * @returns {object} vocabContext consumed by /api/chat.js
 */
export function buildVocabContext(srsMap, opts = {}) {
  const { studentFacts = [], maxKnown = 240, yunPersona } = opts;
  const entries = [];
  for (const id in srsMap) {
    const entry = srsMap[id];
    const vocab = VOCAB_BY_ID[id];
    if (!vocab || !studied(entry)) continue;
    entries.push({ id, entry, vocab });
  }

  // Recency order (most recently seen first)
  entries.sort((a, b) => (b.entry.lastSeen || 0) - (a.entry.lastSeen || 0));

  const studiedCount = entries.length;
  // Infer working HSK level: the highest level the learner has a real footing in
  // (≥15 studied words), falling back to the max level touched.
  const byLevel = { 1: 0, 2: 0, 3: 0 };
  for (const e of entries) if (byLevel[e.vocab.hsk] != null) byLevel[e.vocab.hsk]++;
  let hskLevel = 1;
  for (const lvl of [1, 2, 3]) if (byLevel[lvl] >= 15) hskLevel = lvl;
  if (hskLevel === 1 && byLevel[3] > 0) hskLevel = byLevel[2] > 0 ? 2 : 3;

  // Known words — cap for token budget, preferring lower-HSK (more central) words
  // so the model's comprehensible-input floor stays solid.
  const knownSorted = [...entries].sort((a, b) => a.vocab.hsk - b.vocab.hsk);
  const knownWords = knownSorted.slice(0, maxKnown).map(e => e.vocab.hanzi);

  // Weak words: struggling in any speaking-relevant skill. Reinforcement targets.
  const weakWords = entries
    .filter(e => SPEAK_SKILLS.some(sk => isWeak(card(e.entry, sk))))
    .slice(0, 40)
    .map(e => e.vocab.hanzi);

  const recentWords = entries.slice(0, 20).map(e => e.vocab.hanzi);

  // Today's words — the strongest "the app knows my journey" signal. Words the
  // learner studied in THIS calendar day (or, if they haven't studied yet today,
  // nothing — the section is simply omitted downstream). Freshly-introduced words
  // rank ahead of ones merely reviewed today (lower total reps ≈ newer), so Yun /
  // Bloom preferentially spiral back the vocabulary that's most in need of a first
  // retrieval. Capped for a tight token budget.
  const dayStart = startOfToday(opts.now);
  const todaysWords = entries
    .filter(e => (e.entry.lastSeen || 0) >= dayStart)
    .sort((a, b) => {
      const ra = totalReps(a.entry), rb = totalReps(b.entry);
      if (ra !== rb) return ra - rb;                         // newest (fewest reps) first
      return (b.entry.lastSeen || 0) - (a.entry.lastSeen || 0); // then most recent
    })
    .slice(0, 10)
    .map(e => e.vocab.hanzi);

  // Per-dimension mature counts — lets the model see *how* the learner knows words.
  const knownBySkill = {};
  for (const sk of SPEAK_SKILLS) knownBySkill[sk] = entries.reduce((n, e) => n + (isMature(card(e.entry, sk)) ? 1 : 0), 0);

  // Words safe to actively elicit in speech (production-ready).
  const productionReady = entries.filter(e => isProductionReady(e.entry)).slice(0, 40).map(e => e.vocab.hanzi);

  // Words the learner recognises but can't yet produce — prime targets for
  // gentle production challenge (Yun asks a question that invites saying them).
  const recognizeNotProduce = entries
    .filter(e => isMature(card(e.entry, 'recall')) && !isProductionReady(e.entry))
    .slice(0, 30)
    .map(e => e.vocab.hanzi);

  // Listening strength governs how fast/complex Yun can speak.
  const listeningMature = knownBySkill.listening;
  const listeningLabel = listeningMature > studiedCount * 0.5 ? 'strong'
    : listeningMature > studiedCount * 0.2 ? 'developing' : 'fragile';

  return {
    hskLevel,
    studiedCount,
    knownWords,
    weakWords,
    recentWords,
    todaysWords,
    knownBySkill,
    productionReady,
    recognizeNotProduce,
    listeningLabel,
    studentFacts,
    ...(yunPersona ? { yunPersona } : {}),
  };
}

// Small helper for the post-session SRS update: which known words did the learner
// actually produce in this conversation? (hanzi appearing in their messages).
export function detectProducedWords(userText, srsMap) {
  const produced = new Set();
  for (const id in srsMap) {
    const v = VOCAB_BY_ID[id];
    if (v && userText.includes(v.hanzi)) produced.add(id);
  }
  return [...produced];
}
