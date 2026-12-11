// Single-rule grammar session ("Practise this pattern" in Knowledge → Grammar).
//
// One rule, every angle it has: its bounded rule question (a normal `grammar`
// card, graded into GrammarSrs exactly like the general grammar drill), then an
// Apply-it blank for each of its examples. A rule with too little material
// (< GRAMMAR_RULE_MIN_CARDS) borrows the question card of 1–2 closely related,
// unlocked rules (same group, else same HSK level), interleaved — never more.
//
// Locked rules: the Knowledge detail hides "Practise this pattern" for a locked
// rule and shows its lock reason instead, so this builder does not re-check the
// lock for the target rule (the entry point already did). Fillers DO respect
// the unlock gate — a short session must not leak rules the learner hasn't met.

import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { buildGrammarIndex, makeGrammarStudyCard, getGrammarCard, isGrammarDue } from '../systems/GrammarSrs.js';
import { isGrammarRuleUnlocked } from './grammarTruth.js';
import { applyTargetHanzi, buildGrammarApplyItem } from './grammarApply.js';

export const GRAMMAR_RULE_SESSION_MAX = 8;
export const GRAMMAR_RULE_MIN_CARDS = 4;
const MAX_FILLERS = 2;

/** GrammarSrs index entry for a Knowledge rule id ('ye_also') or a full id ('hsk_ye_also'). */
export function findGrammarIndexEntry(ruleId) {
  if (!ruleId) return null;
  const index = buildGrammarIndex(PARTICLE_GRAMMAR, HSK_GRAMMAR, PREPOSITION_GRAMMAR);
  const id = String(ruleId);
  return index.find((g) => g.id === id) || index.find((g) => g.id === `hsk_${id}`) || null;
}

/** "也 — Me too" from "Me too (也)"; falls back to the plain title. */
export function grammarRuleSessionLabel(ruleId) {
  const g = findGrammarIndexEntry(ruleId);
  if (!g) return null;
  const title = String(g.raw?.title || g.title || '').trim();
  const m = title.match(/^(.*?)\s*[（(]([^)）]*[㐀-鿿][^)）]*)[)）]\s*$/);
  if (m && m[1]) return `${m[2].trim()} — ${m[1].trim()}`;
  if (g.grammarType !== 'hsk' && g.raw?.hanzi) return `${g.raw.hanzi} — ${title}`;
  return title || null;
}

function applyCardsForRule(teachWord, rng) {
  const target = applyTargetHanzi(teachWord);
  if (!target) return [];
  const data = teachWord?._grammarRule?.data || {};
  const sources = [...(data.examples || teachWord.examples || [])];
  if (data.drillPrompt?.example?.zh) sources.push(data.drillPrompt.example);
  const out = [];
  const seen = new Set();
  for (const ex of sources) {
    if (!ex?.zh || !ex.zh.includes(target) || seen.has(ex.zh)) continue;
    seen.add(ex.zh);
    const item = buildGrammarApplyItem(teachWord, rng, { example: ex });
    if (!item) continue;
    out.push({
      word: { ...teachWord, id: `${teachWord.id}_apply_${out.length}`, _grammarApply: item },
      mode: 'grammar-apply',
    });
  }
  return out;
}

function relatedFillers(g, studiedWordCount, allowedHsk, rng) {
  const index = buildGrammarIndex(PARTICLE_GRAMMAR, HSK_GRAMMAR, PREPOSITION_GRAMMAR);
  const group = g.raw?.group || null;
  const hsk = Number(g.hsk || g.raw?.hsk || 1);
  const unlocked = (o) => (o.grammarType === 'hsk'
    ? isGrammarRuleUnlocked(o.raw, studiedWordCount, allowedHsk)
    : (o.wordsRequired || 0) <= studiedWordCount);
  const score = (o) => {
    if (group && o.raw?.group === group) return 0;
    if (Number(o.hsk || o.raw?.hsk || 1) === hsk && o.grammarType === g.grammarType) return 1;
    return null;
  };
  return index
    .filter((o) => o.id !== g.id)
    .map((o) => ({ o, s: score(o) }))
    .filter(({ o, s }) => s != null && unlocked(o))
    .map(({ o, s }) => {
      const card = getGrammarCard(o.id);
      const due = !card?.lastSeen || isGrammarDue(o.id);
      return { o, s, due, jitter: rng() };
    })
    .sort((a, b) => (a.s - b.s) || (Number(b.due) - Number(a.due)) || (a.jitter - b.jitter))
    .map(({ o }) => ({ word: makeGrammarStudyCard(o), mode: 'grammar' }));
}

/**
 * Cards for a one-rule sitting: [{ word, mode: 'grammar' | 'grammar-apply' }].
 * Every card carries the rule's `_grammarSrsId` except the (rare) fillers.
 */
export function buildGrammarRuleSession(ruleId, {
  studiedWordCount = 0,
  allowedHsk = null,
  rng = Math.random,
  max = GRAMMAR_RULE_SESSION_MAX,
} = {}) {
  const g = findGrammarIndexEntry(ruleId);
  if (!g) return [];
  const teach = makeGrammarStudyCard(g);
  const own = [{ word: teach, mode: 'grammar' }, ...applyCardsForRule(teach, rng)].slice(0, max);
  if (own.length >= GRAMMAR_RULE_MIN_CARDS) return own;
  const need = Math.min(MAX_FILLERS, GRAMMAR_RULE_MIN_CARDS - own.length);
  const fillers = relatedFillers(g, studiedWordCount, allowedHsk, rng).slice(0, need);
  // Interleave: rule question first, then alternate own Apply-it cards and fillers.
  const out = [own[0]];
  const rest = own.slice(1);
  while (rest.length || fillers.length) {
    if (fillers.length) out.push(fillers.shift());
    if (rest.length) out.push(rest.shift());
  }
  return out.slice(0, max);
}
