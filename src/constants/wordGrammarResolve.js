// Resolve particle / preposition headwords → learner-facing grammar copy.
// Prefer HSK Grammar rules (teaching-style tips in hskGrammar.js). Local
// particle/prep banks only gate eligibility + supply ruleId / rare fallbacks.

import HSK_GRAMMAR from './hskGrammar.js';
import PARTICLE_GRAMMAR from './particleGrammar.js';
import PREPOSITION_GRAMMAR from './prepositionGrammar.js';

const HSK_BY_ID = Object.fromEntries(
  (HSK_GRAMMAR || []).map((r) => [r.id, r]),
);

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
    return {
      hsk: rule.hsk ?? entry.hsk,
      function: rule.function || rule.title,
      pattern: rule.pattern || entry.pattern || '',
      tip: rule.tip,
      examples: rule.examples || entry.examples || [],
      ruleId: rule.id,
      title: rule.title,
      kind,
    };
  }

  // No linked HSK rule — use the local teaching-style entry as written.
  return {
    hsk: entry.hsk,
    function: entry.function,
    pattern: entry.pattern || '',
    tip: entry.tip || '',
    examples: entry.examples || [],
    ruleId: entry.ruleId || null,
    kind,
  };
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
  // Keep the terminator with each sentence (handles . ! ? … and Chinese 。！？).
  const sentences = text.match(/[^.!?…。！？]+[.!?…。！？]+(?:["”']\s*|\s+)|[^.!?…。！？]+$/g);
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
