// PARKED — Final trial / Sentence Discovery is not wired into the live app.
// Do not mount this from Study or the catalogue until it is redesigned as a
// level-relative hard mix of several drills, not a dump of long HSK-1 lines.
// Picks a few “almost ready” example sentences from words just practiced,
// preferring slightly denser / longer lines than the session’s easy reads.

import sentences from '../example-sentences.json';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { isWordOnlyExample } from './redundantExample.js';
import { pickComprehensibleSentence, orderComprehensibleSentences, buildStudiedIdSet } from '../utils/srs.js';

export const DISCOVERY_COUNT = 3;

/** Distinct studied meanings before Final trial is a fair ask. */
export const DISCOVERY_MIN_STUDIED = 20;

/** Parked: never attach a finale until Final trial is redesigned. */
export function sessionWantsDiscovery() {
  return false;
}

function uniqueSessionWords(pool) {
  const seen = new Set();
  const words = [];
  for (const card of pool || []) {
    const w = card?.word;
    if (!w?.id || seen.has(w.id)) continue;
    seen.add(w.id);
    words.push(w);
  }
  return words;
}

/**
 * Prefer sentences that are a notch denser than the shortest examples —
 * still comprehensible, but feel like “new Chinese” after the mix.
 */
function pickDiscoverySample(word, studiedIds, usedZh) {
  const byId = sentences[word.id];
  const entries = byId || sentences[word.hanzi] || [];
  if (!entries.length) return null;
  const ordered = orderComprehensibleSentences(entries, {
    headword: byId ? word.id : word.hanzi,
    targetHanzi: word.hanzi,
    studiedIds: studiedIds || undefined,
    variety: 'discovery',
    preferContains: true,
  });
  // Prefer mid-length (stretch) over the shortest; skip already-picked zh.
  const ranked = [...ordered].sort((a, b) => {
    const la = (a.zh || '').length;
    const lb = (b.zh || '').length;
    const score = (len) => {
      if (len >= 6 && len <= 14) return 0;
      if (len >= 4 && len <= 18) return 1;
      return 2;
    };
    return score(la) - score(lb) || lb - la;
  });
  for (const sample of ranked) {
    if (!sample?.zh || usedZh.has(sample.zh)) continue;
    if (isWordOnlyExample(sample.zh, word.hanzi)) continue;
    return sample;
  }
  // Fallback: any unused comprehensible pick.
  const fallback = pickComprehensibleSentence(entries, {
    headword: byId ? word.id : word.hanzi,
    targetHanzi: word.hanzi,
    studiedIds: studiedIds || undefined,
    variety: 'discovery-fallback',
  });
  if (fallback?.zh && !usedZh.has(fallback.zh) && !isWordOnlyExample(fallback.zh, word.hanzi)) return fallback;
  return null;
}

/**
 * Build up to `count` discovery items from a Study card pool.
 *
 * `excludeZh` is the set of literal sentence strings the session already put on
 * screen (see Study.jsx's sessionShownSentenceZh). It seeds the same used-set
 * the picks dedupe against, so the finale never replays a line the learner read
 * two minutes ago on a cloze / reading / in-context card — the whole point of
 * the Final trial is that it feels like new Chinese.
 *
 * @param {Iterable<string>|Set<string>|null} [opts.excludeZh]
 * @returns {Array<{ zh: string, py: string, en: string, wordId: string, wordHanzi: string }>}
 */
export function buildSentenceDiscovery(
  pool,
  studiedIds,
  { count = DISCOVERY_COUNT, excludeZh = null } = {},
) {
  const words = uniqueSessionWords(pool);
  if (!words.length) return [];

  // Multi-char first (richer sentences), then anything with examples.
  const ranked = [...words].sort((a, b) => {
    const ae = !!(sentences[a.id] || sentences[a.hanzi]);
    const be = !!(sentences[b.id] || sentences[b.hanzi]);
    if (ae !== be) return be ? 1 : -1;
    return (b.hanzi?.length || 0) - (a.hanzi?.length || 0);
  });

  // Seeded with the session's already-shown lines: `usedZh` is only ever read
  // via .has() and added to, so pre-loading it is exactly "don't pick these".
  const usedZh = new Set(excludeZh || []);
  const out = [];
  for (const w of ranked) {
    if (out.length >= count) break;
    const sample = pickDiscoverySample(w, studiedIds, usedZh);
    if (!sample?.zh) continue;
    usedZh.add(sample.zh);
    out.push({
      zh: sample.zh,
      py: sample.py || '',
      en: sample.en || '',
      wordId: w.id,
      wordHanzi: w.hanzi,
    });
  }

  // If we still need slots, try other studied words that share session chars.
  if (out.length < count && studiedIds) {
    const sessionChars = new Set();
    for (const w of words) {
      for (const c of [...(w.hanzi || '')]) {
        if (/[\u4e00-\u9fff]/.test(c)) sessionChars.add(c);
      }
    }
    const hasStudied = (id) => (
      studiedIds instanceof Set ? studiedIds.has(id) : !!studiedIds?.[id]
    );
    const extras = Object.keys(VOCAB_BY_ID)
      .filter((id) => hasStudied(id))
      .map((id) => VOCAB_BY_ID[id])
      .filter((w) => {
        if (!w?.hanzi || words.some((x) => x.id === w.id)) return false;
        return [...w.hanzi].some((c) => sessionChars.has(c));
      })
      .slice(0, 40);

    for (const w of extras) {
      if (out.length >= count) break;
      const sample = pickDiscoverySample(w, studiedIds, usedZh);
      if (!sample?.zh) continue;
      usedZh.add(sample.zh);
      out.push({
        zh: sample.zh,
        py: sample.py || '',
        en: sample.en || '',
        wordId: w.id,
        wordHanzi: w.hanzi,
      });
    }
  }

  return out;
}

/** Standalone Final trial: sentences from the learner's studied bank, not a mix. */
export function buildStandaloneDiscovery(srsMap, { count = DISCOVERY_COUNT } = {}) {
  const studiedIds = buildStudiedIdSet(srsMap || {});
  const pool = [];
  const seen = new Set();
  for (const id of studiedIds) {
    const w = VOCAB_BY_ID[id];
    if (!w?.id || seen.has(w.id)) continue;
    seen.add(w.id);
    pool.push({ word: w, mode: 'recall' });
  }
  return buildSentenceDiscovery(pool, studiedIds, { count });
}
