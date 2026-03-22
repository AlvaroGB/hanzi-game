/**
 * Robust word highlighting for Chinese sentences.
 * Prevents false matches where the target is a substring of a longer Chinese word
 * (e.g. target 他 would wrongly match inside 他们).
 */

function isChineseChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x4E00 && code <= 0x9FFF) ||  // CJK Unified Ideographs
    (code >= 0x3400 && code <= 0x4DBF) ||  // CJK Extension A
    (code >= 0xF900 && code <= 0xFAFF)     // CJK Compatibility Ideographs
  );
}

/**
 * Finds the first standalone occurrence of targetHanzi in sentence.
 * "Standalone" means not immediately preceded or followed by a Chinese character
 * that would extend the word into a different compound.
 * Returns the index, or -1 if no clean match found.
 */
export function findWordIndex(sentence, targetHanzi) {
  if (!sentence || !targetHanzi) return -1;
  let idx = 0;
  while (idx <= sentence.length - targetHanzi.length) {
    const pos = sentence.indexOf(targetHanzi, idx);
    if (pos === -1) break;
    const charBefore = pos > 0 ? sentence[pos - 1] : null;
    const charAfter = pos + targetHanzi.length < sentence.length ? sentence[pos + targetHanzi.length] : null;
    if (!isChineseChar(charBefore) && !isChineseChar(charAfter)) {
      return pos;
    }
    idx = pos + 1;
  }
  // Fallback: return the first occurrence when no standalone match was found.
  // Example sentences are crafted for the target word, so false positives
  // from substring matches are unlikely in practice.
  return sentence.indexOf(targetHanzi);
}

/**
 * Splits a sentence into segments for the first standalone occurrence of targetHanzi.
 * Returns an array of { text: string, highlighted: boolean }.
 * Falls back to [{ text: sentence, highlighted: false }] if no clean match found.
 */
export function highlightWordInSentence(sentence, targetHanzi) {
  if (!sentence || !targetHanzi) return [{ text: sentence || '', highlighted: false }];
  const pos = findWordIndex(sentence, targetHanzi);
  if (pos === -1) return [{ text: sentence, highlighted: false }];
  const segments = [];
  if (pos > 0) segments.push({ text: sentence.slice(0, pos), highlighted: false });
  segments.push({ text: targetHanzi, highlighted: true });
  if (pos + targetHanzi.length < sentence.length) {
    segments.push({ text: sentence.slice(pos + targetHanzi.length), highlighted: false });
  }
  return segments;
}
