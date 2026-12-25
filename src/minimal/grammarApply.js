// Brief apply-it quiz after a focused grammar sitting.
// Teaching cards stay reveal+rate; these MC items check the same patterns
// in a sentence so the section ends with use, not only recognition.

import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';

export const GRAMMAR_APPLY_COUNT = 3;

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function applyTargetHanzi(word) {
  const id = String(word?._grammarSrsId || '');
  if (id.startsWith('particle_')) return id.slice('particle_'.length);
  if (id.startsWith('prep_')) return id.slice('prep_'.length);
  const raw = word?._grammarRule?.data || {};
  const blob = `${raw.title || ''} ${raw.function || ''} ${raw.pattern || ''}`;
  const hits = blob.match(/[\u3400-\u9fff]+/g) || [];
  if (!hits.length) return null;
  return hits.slice().sort((a, b) => b.length - a.length)[0];
}

function foilHanzi(target) {
  return [...Object.keys(PARTICLE_GRAMMAR), ...Object.keys(PREPOSITION_GRAMMAR)]
    .filter((h) => h && h !== target);
}

// `opts.example` pins the sentence to blank (the single-rule session walks every
// example of one rule); default is the rule's first example that holds the target.
export function buildGrammarApplyItem(word, rng = Math.random, opts = {}) {
  const target = applyTargetHanzi(word);
  if (!target) return null;
  const examples = word?._grammarRule?.data?.examples || word?.examples || [];
  const ex = opts.example || examples.find((e) => e?.zh && e.zh.includes(target)) || examples[0];
  if (!ex?.zh || !ex.zh.includes(target)) return null;
  const foils = shuffle(
    foilHanzi(target).filter((h) => h.length <= Math.max(2, target.length) + 1),
    rng,
  ).slice(0, 2);
  if (foils.length < 2) return null;
  const options = shuffle([target, ...foils], rng).map((h) => ({
    hanzi: h,
    correct: h === target,
  }));
  return {
    kind: 'blank',
    target,
    example: { zh: ex.zh, py: ex.py || '', en: ex.en || '' },
    // Repeated patterns (一边…一边…, 又…又…) blank every occurrence, else the
    // second copy leaks the answer in the stem.
    blankZh: ex.zh.split(target).join('＿＿'),
    options,
  };
}

export function buildGrammarApplyCards(taughtWords, limit = GRAMMAR_APPLY_COUNT, rng = Math.random) {
  const cards = [];
  const seen = new Set();
  for (const word of taughtWords || []) {
    if (cards.length >= limit) break;
    const item = buildGrammarApplyItem(word, rng);
    if (!item) continue;
    const key = `${item.target}:${item.blankZh}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({
      word: {
        ...word,
        id: `${word.id || word.hanzi || 'g'}_apply_${cards.length}`,
        _grammarApply: item,
      },
      mode: 'grammar-apply',
    });
  }
  return cards;
}
