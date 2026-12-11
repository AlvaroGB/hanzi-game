// Resolve particle / preposition headwords → learner-facing grammar copy.
// Prefer HSK Grammar rules (teaching-style tips in hskGrammar.js). Local
// particle/prep banks only gate eligibility + supply ruleId / rare fallbacks.

import HSK_GRAMMAR from './hskGrammar.js';
import PARTICLE_GRAMMAR from './particleGrammar.js';
import PREPOSITION_GRAMMAR from './prepositionGrammar.js';
import { getUiLanguage, localizeGrammarRule } from '../utils/grammarLocale.js';
import { HANZI_TO_IDS, VOCAB_BY_ID } from './vocabData.js';

const HSK_BY_ID = Object.fromEntries(
  (HSK_GRAMMAR || []).map((r) => [r.id, r]),
);

function clipPromptExample(rule, hanzi = '') {
  const ex = (rule?.examples || []).find((e) => e && e.zh);
  if (!ex) return null;
  let zh = String(ex.zh).replace(/[。！？…]+$/g, '').trim();
  if (hanzi && zh.includes(hanzi)) {
    const end = zh.indexOf(hanzi) + hanzi.length;
    const head = zh.slice(0, end);
    if (head.length >= 2 && head.length <= 14) zh = head;
  }
  if (zh.length > 16) zh = zh.slice(0, 14);
  return { zh, py: String(ex.py || '').replace(/[。]+$/g, '').trim(), en: String(ex.en || '').replace(/[。]+$/g, '').trim() };
}

function fallbackDrillPrompt(rule, { hanzi = '', kind = 'hsk' } = {}) {
  const pattern = String(rule?.pattern || '').trim();
  const patternDisplay = pattern.replace(/\s+/g, ' ').replace(/\s*·\s*/g, ' · ').trim();
  const name = hanzi || String(rule?.title || rule?.function || '').match(/[（(]([^）)]+)[）)]/)?.[1] || '';
  const label = kind === 'particle' ? 'particle' : kind === 'preposition' ? 'grammar word' : 'pattern';
  const role = String(rule?.function || rule?.title || '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const example = clipPromptExample(rule, hanzi);
  const schematic = /time\s*\/\s*event|event\s*\/\s*time/i.test(patternDisplay);
  const question = name
    ? `What job does ${name} do here?`
    : `What job does this ${label} do here?`;
  let resolvedAnswer;
  if (schematic) {
    resolvedAnswer = role
      ? `${role}: it follows the time or event.`
      : 'It follows the time or event.';
  } else if (patternDisplay) {
    resolvedAnswer = role ? `${role}: use ${patternDisplay}.` : `Use ${patternDisplay}.`;
  } else if (hanzi) {
    resolvedAnswer = `Use ${hanzi}.`;
  } else {
    resolvedAnswer = String(rule?.title || 'Use this pattern.').trim();
  }
  return { question, answer: resolvedAnswer, example };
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
    // One-sentence gist (hskGrammar.js `summary`); drill cards lead with it.
    summary: loc.summary || rule.summary || '',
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
      example: prompt.example || clipPromptExample(loc, hanzi) || clipPromptExample(rule, hanzi),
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

const CJK_RUN = /[\u3400-\u9fff]+/g;
const SKIP_GLOSS = new Set('的了吗呢吧啊吗得地着过和与或'.split(''));

function vocabEntry(hanzi) {
  const ids = HANZI_TO_IDS[hanzi];
  if (!ids || !ids.length) return null;
  return VOCAB_BY_ID[ids[0]] || null;
}

function glossFromVocab(hanzi) {
  const parts = [];
  let i = 0;
  while (i < hanzi.length) {
    let hit = null;
    for (let n = Math.min(4, hanzi.length - i); n >= 1; n -= 1) {
      const slice = hanzi.slice(i, i + n);
      const w = vocabEntry(slice);
      if (w) { hit = w; break; }
    }
    if (hit) {
      parts.push(hit);
      i += hit.hanzi.length;
    } else {
      i += 1;
    }
  }
  if (!parts.length) return null;
  const py = parts.map((w) => w.pinyin).filter(Boolean).join(' ');
  const en = parts.map((w) => {
    const raw = w.english || w.meanings?.[0]?.en || '';
    return String(raw).split(/[,;]/)[0].trim();
  }).filter(Boolean).join('; ');
  if (!py && !en) return null;
  return en ? `${py} · ${en}` : py;
}

function glossFromExamples(run, examples) {
  for (const ex of examples || []) {
    const zh = String(ex.zh || '').replace(/[。！？…]+$/g, '');
    if (!zh) continue;
    if (zh === run || zh.startsWith(run) || run.startsWith(zh)) {
      const py = String(ex.py || '').replace(/[。]+$/g, '').trim();
      let en = String(ex.en || '').replace(/[。]+$/g, '').trim();
      if (zh !== run && en && zh.startsWith(run)) {
        // Fragment of a longer example — prefer vocab gloss over the full sentence.
        const fromVocab = glossFromVocab(run);
        if (fromVocab) return fromVocab;
      }
      if (py && en) return `${py} · ${en}`;
      if (py) return py;
    }
  }
  return null;
}

/**
 * Append pinyin + English after bare Chinese runs in a grammar tip.
 * Skips tiny particles and runs already followed by a parenthesis.
 */
export function annotateGrammarTip(tip, examples = []) {
  const text = String(tip || '');
  if (!text) return '';
  return text.replace(CJK_RUN, (run, offset) => {
    if (SKIP_GLOSS.has(run)) return run;
    const after = text.slice(offset + run.length, offset + run.length + 2);
    if (after.startsWith('(') || after.startsWith('（')) return run;
    const gloss = glossFromExamples(run, examples) || glossFromVocab(run);
    return gloss ? `${run} (${gloss})` : run;
  });
}
