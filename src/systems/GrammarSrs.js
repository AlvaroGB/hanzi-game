// ============================================================
// GRAMMAR SRS — Per-Grammar-Rule SM-2 Scheduling
// ============================================================
// Each grammar rule (topic, particle, preposition) gets its own
// independent spaced repetition track, stored separately from
// vocabulary SRS in localStorage.
// SM-2 uses the same algorithm as vocabulary SRS.

import { sm2Update, newSrsCard } from '../utils/srs.js';

const GRAMMAR_SRS_KEY = 'hanzi_samurai_grammar_srs';

// ── Load / save ────────────────────────────────────────────────

export const loadGrammarSrs = () => {
  try {
    const raw = localStorage.getItem(GRAMMAR_SRS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
};

const saveGrammarSrs = (map) => {
  try {
    localStorage.setItem(GRAMMAR_SRS_KEY, JSON.stringify(map));
  } catch {}
};

// ── Get a grammar card (returns fresh card if never seen) ──────

export const getGrammarCard = (grammarId) => {
  const map = loadGrammarSrs();
  return map[grammarId] || newSrsCard();
};

// ── Update grammar card after a rating ────────────────────────

export const updateGrammarCard = (grammarId, quality) => {
  const map = loadGrammarSrs();
  const current = map[grammarId] || newSrsCard();
  map[grammarId] = sm2Update(current, quality);
  saveGrammarSrs(map);
  return map[grammarId];
};

// ── Is a grammar rule due for review? ─────────────────────────

export const isGrammarDue = (grammarId) => {
  const card = getGrammarCard(grammarId);
  if (!card.lastSeen) return true; // never seen = due
  return card.nextReview <= Date.now();
};

// ── Build grammar index (flatten all grammar sources) ──────────
// Returns [{id, title, hsk, wordsRequired, examples, grammarType, raw},...]

export const buildGrammarIndex = (particleGrammar, hskGrammar, prepositionGrammar) => {
  const all = [];

  // Particle grammar — keyed by particle hanzi
  for (const [hanzi, rule] of Object.entries(particleGrammar || {})) {
    if (rule.ruleId) continue;
    all.push({
      id: `particle_${hanzi}`,
      title: rule.function || hanzi,
      hsk: rule.hsk || 1,
      wordsRequired: (rule.hsk || 1) * 50, // approximate unlock gating
      examples: rule.examples || [],
      grammarType: 'particle',
      group: rule.group || 'particles',
      raw: rule,
    });
  }

  // HSK topic grammar — array of rules with wordsRequired
  for (const rule of hskGrammar || []) {
    all.push({
      id: `hsk_${rule.id}`,
      title: rule.title || rule.id,
      hsk: rule.hsk || 1,
      wordsRequired: rule.wordsRequired || 0,
      examples: rule.examples || [],
      grammarType: 'hsk',
      // Pedagogical subgroup (Sentence core, Questions…) — see grammarGroups.js
      group: rule.group || null,
      raw: rule,
    });
  }

  // Preposition grammar — keyed by preposition hanzi
  for (const [hanzi, rule] of Object.entries(prepositionGrammar || {})) {
    if (rule.ruleId) continue;
    all.push({
      id: `prep_${hanzi}`,
      title: rule.function || hanzi,
      hsk: rule.hsk || 2,
      wordsRequired: (rule.hsk || 2) * 50,
      examples: rule.examples || [],
      grammarType: 'preposition',
      group: rule.group || 'prepositions',
      raw: rule,
    });
  }

  return all;
};

// ── Pick ONE grammar card due for review ────────────────────────
// studiedWordCount: gates rules by wordsRequired
// Returns null if nothing is due.

export const pickGrammarCard = (grammarIndex, studiedWordCount) => {
  const eligible = grammarIndex.filter(g => (g.wordsRequired || 0) <= studiedWordCount);
  const due = eligible.filter(g => isGrammarDue(g.id));
  if (due.length === 0) return null;
  // Most overdue first
  return due.sort((a, b) => {
    const aCard = getGrammarCard(a.id);
    const bCard = getGrammarCard(b.id);
    return (aCard.nextReview || 0) - (bCard.nextReview || 0);
  })[0];
};

// ── Mark grammar as shown (no rating, just "seen") ─────────────

export const markGrammarShown = (grammarId) => {
  const map = loadGrammarSrs();
  if (!map[grammarId]) {
    map[grammarId] = { ...newSrsCard(), lastSeen: Date.now(), nextReview: Date.now() + 60000 };
    saveGrammarSrs(map);
  }
};

// ── Make a study-card-shaped object from a grammar rule ─────────

export const makeGrammarStudyCard = (grammarRule) => {
  // Wrap raw rule under .data so the card rendering path (gData = rule?.data || {})
  // can access hsk, function, title, pattern, tip, examples the same way it does
  // for HSK-topic grammar cards. Also add kind for the particle/preposition label.
  return {
    id: `grammar_${grammarRule.id}`,
    _grammarSynthetic: true,
    _grammarSrsId: grammarRule.id,
    _drillType: 'grammar',
    _grammarType: grammarRule.grammarType,
    _grammarRule: {
      id: grammarRule.id,
      kind: grammarRule.grammarType, // 'particle' | 'hsk' | 'preposition'
      data: grammarRule.raw,         // { hsk, function, pattern, tip, examples, ... }
    },
    hanzi: grammarRule.examples[0]?.zh || '',
    pinyin: grammarRule.examples[0]?.py || '',
    english: grammarRule.title,
    examples: grammarRule.examples || [],
    grammarTip: grammarRule.raw?.tip || grammarRule.raw?.pattern || '',
    grammarPattern: grammarRule.raw?.pattern || '',
  };
};
