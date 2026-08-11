// Resolve particle / preposition headwords → learner-facing grammar copy.
// Prefer HSK Grammar rules (teaching-style tips in hskGrammar.js). Local
// particle/prep banks only gate eligibility + supply ruleId / rare fallbacks.

import HSK_GRAMMAR from './hskGrammar.js';
import PARTICLE_GRAMMAR from './particleGrammar.js';
import PREPOSITION_GRAMMAR from './prepositionGrammar.js';
import { getUiLanguage, localizeGrammarRule } from '../utils/grammarLocale.js';

const HSK_BY_ID = Object.fromEntries(
  (HSK_GRAMMAR || []).map((r) => [r.id, r]),
);

function fallbackDrillPrompt(rule, { hanzi = '', kind = 'hsk' } = {}) {
  const pattern = String(rule?.pattern || '').trim();
  const patternDisplay = pattern.replace(/\s+/g, ' ').replace(/\s*·\s*/g, ' · ').trim();
  const name = hanzi || String(rule?.title || rule?.function || '').match(/[（(]([^）)]+)[）)]/)?.[1] || '';
  const label = kind === 'particle' ? 'particle' : kind === 'preposition' ? 'grammar word' : 'pattern';
  const role = String(rule?.function || rule?.title || '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const question = name
    ? patternDisplay
      ? `What job does ${name} do in ${patternDisplay}?`
      : `What job does ${name} do as a ${label}?`
    : patternDisplay
      ? `What job does this ${label} do in ${patternDisplay}?`
      : `What job does this ${label} do?`;
  const resolvedAnswer = patternDisplay
    ? role
      ? `${role}: use ${patternDisplay}.`
      : `Use ${patternDisplay}.`
    : hanzi
      ? `Use ${hanzi}.`
      : String(rule?.title || 'Use this pattern.').trim();
  return { question, answer: resolvedAnswer };
}

export function normalizeGrammarRule(rule, { kind = 'hsk', ruleId = null, hanzi = '', lang } = {}) {
  if (!rule) return null;
  // Overlay Castilian Spanish (or keep English) so map + study drill stay aligned.
  const loc = localizeGrammarRule(rule, lang ?? getUiLanguage()) || rule;
  const prompt = loc.drillPrompt || rule.drillPrompt || fallbackDrillPrompt(loc, { hanzi, kind });
  return {
    hsk: rule.hsk,
    function: loc.function || loc.title || rule.function || rule.title,
    pattern: loc.pattern || rule.pattern || '',
    tip: loc.tip || rule.tip || '',
    examples: (loc.examples || rule.examples || []).map((ex) => ({
      zh: ex.zh,
      py: ex.py,
      en: ex.en || ex.gloss || '',
    })),
    ruleId: rule.id || ruleId || null,
    title: loc.title || rule.title,
    kind,
    drillPrompt: {
      question: String(prompt.question || '').trim(),
      answer: String(prompt.answer || '').trim(),
    },
  };
}

/**
 * @returns {'particle'|'preposition'|null}
 */
export function wordGrammarKind(hanzi) {
  if (!hanzi) return null;
  if (PARTICLE_GRAMMAR[hanzi]) return 'particle';
  if (PREPOSITION_GRAMMAR[hanzi]) return 'preposition';
  return null;
}

export function hasWordGrammar(hanzi) {
  return wordGrammarKind(hanzi) != null;
}

/**
 * Display payload for Grammar drill + Meanings Grammar pocket.
 * Shape: { hsk, function, pattern, tip, examples, ruleId?, kind, title? }
 */
export function resolveWordGrammar(hanzi) {
  if (!hanzi) return null;
  const kind = wordGrammarKind(hanzi);
  if (!kind) return null;
  const entry = kind === 'particle' ? PARTICLE_GRAMMAR[hanzi] : PREPOSITION_GRAMMAR[hanzi];
  if (!entry) return null;

  const rule = entry.ruleId ? HSK_BY_ID[entry.ruleId] : null;
  if (rule) {
    return normalizeGrammarRule(
      { ...rule, hsk: rule.hsk ?? entry.hsk, pattern: rule.pattern || entry.pattern || '', examples: rule.examples || entry.examples || [] },
      { kind, ruleId: rule.id, hanzi },
    );
  }

  // No linked HSK rule — use the local teaching-style entry as written.
  return normalizeGrammarRule(entry, { kind, ruleId: entry.ruleId || null, hanzi });
}

export { HSK_BY_ID };

/**
 * Split a teaching tip into short paragraphs for the Grammar drill card.
 * Breaks on sentence ends, then packs ~2 sentences / ~160 chars per chunk so
 * a 500-char tip reads as 3–4 airy blocks instead of one wall of text.
 */
export function splitTeachingTip(tip, { targetLen = 160 } = {}) {
  const text = String(tip || '').replace(/\s+/g, ' ').trim();
  if (!text) return [];
  // Keep the terminator with each sentence, but do not split inside quoted
  // fragments like “where?”, which are clauses, not paragraph breaks.
  const sentences = [];
  let start = 0;
  const closers = new Set(['"', "'", '”', '’']);
  for (let i = 0; i < text.length; i += 1) {
    if (!'.!?…。！？'.includes(text[i])) continue;
    let end = i + 1;
    while (end < text.length && closers.has(text[end])) end += 1;
    if (end < text.length && !/\s/.test(text[end])) continue;
    sentences.push(text.slice(start, end).trim());
    while (end < text.length && /\s/.test(text[end])) end += 1;
    start = end;
    i = end - 1;
  }
  if (start < text.length) sentences.push(text.slice(start).trim());
  if (!sentences || sentences.length <= 1) return [text];

  const chunks = [];
  let buf = '';
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    const next = buf ? `${buf} ${s}` : s;
    if (buf && next.length > targetLen) {
      chunks.push(buf);
      buf = s;
    } else {
      buf = next;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}
