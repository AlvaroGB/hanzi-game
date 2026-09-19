// CJK chars allowed in example sentences even when they sit in no HSK 1–3 word.
// Keep this list tiny: names that use in-scope chars (小明) do not belong here.
// See docs/SENTENCE_LEVEL_FIT_TODO.md (之一/之间, modal particles).

const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/u;

export const SENTENCE_LEVEL_GLUE_CHARS = new Set([
  // Sentence-final / modal particles (parked hsk:0; not taught as vocab)
  '啊', '呀', '哇', '嘛', '啦', '哦', '嗯', '唉', '哟', '喂',
  // 之 in 之一 / 之间 — accepted exception, not a taught HSK 1–3 word
  '之',
]);

export function isCjkChar(ch) {
  return CJK_RE.test(ch);
}

/** Characters in HSK 1–3 vocabulary (any meaning). */
export function hsk13CharSet(vocab) {
  const out = new Set();
  for (const v of vocab) {
    const hsk = Number(v?.hsk);
    if (hsk < 1 || hsk > 3 || !v.hanzi) continue;
    for (const ch of v.hanzi) {
      if (CJK_RE.test(ch)) out.add(ch);
    }
  }
  return out;
}

/**
 * Extra-scope CJK chars in `zh` that are not in HSK 1–3, not in the headword,
 * and not documented glue. Empty = sentence is in-scope.
 */
export function extraScopeChars(zh, { headwordHanzi = '', hskChars, glue = SENTENCE_LEVEL_GLUE_CHARS } = {}) {
  const own = new Set([...(headwordHanzi || '')]);
  const seen = new Set();
  const extra = [];
  for (const ch of zh || '') {
    if (!CJK_RE.test(ch) || own.has(ch) || glue.has(ch) || hskChars.has(ch) || seen.has(ch)) continue;
    seen.add(ch);
    extra.push(ch);
  }
  return extra;
}
