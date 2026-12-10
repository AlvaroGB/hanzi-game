// ============================================================
// TYPED PINYIN — optional typed answer for "Say X in Chinese".
// ------------------------------------------------------------
// The learner may type the pinyin instead of self-grading. Accepts tone marks
// (nǐ hǎo), tone numbers (ni3hao3, ni3 hao3), `v` / `u:` for ü, any spacing
// and case; a neutral tone may be typed bare, as 5 or as 0.
//   exact syllables + tones          → good
//   right syllables, a tone differs  → hard (the card shows which)
//   anything else                    → again
// Pure: no React, no storage.
// ============================================================
import { splitPinyinSyllables, stripTones, parseTone } from './pinyinTone.js';

const MARKS = {
  a: ['a', 'ā', 'á', 'ǎ', 'à'],
  e: ['e', 'ē', 'é', 'ě', 'è'],
  i: ['i', 'ī', 'í', 'ǐ', 'ì'],
  o: ['o', 'ō', 'ó', 'ǒ', 'ò'],
  u: ['u', 'ū', 'ú', 'ǔ', 'ù'],
  ü: ['ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/** Put tone 1–4 on a toneless syllable by the standard rule (a/e first, then o in "ou", else the last vowel). Tone 0 → bare. */
export function markSyllable(base, tone) {
  const b = String(base || '');
  if (!tone || tone < 1 || tone > 4) return b;
  let pos = b.search(/[ae]/);
  if (pos < 0) pos = b.indexOf('ou');
  if (pos < 0) {
    for (let i = b.length - 1; i >= 0; i--) if (MARKS[b[i]]) { pos = i; break; }
  }
  if (pos < 0) return b;
  return b.slice(0, pos) + MARKS[b[pos]][tone] + b.slice(pos + 1);
}

// Fold an erhua tail typed as its own syllable ("dian3 r") into the previous one.
function foldErhua(list) {
  const out = [];
  for (const s of list) {
    if (s.base === 'r' && out.length) out[out.length - 1] = { ...out[out.length - 1], base: `${out[out.length - 1].base}r` };
    else out.push(s);
  }
  return out;
}

function fromMarked(syl) {
  const base = stripTones(syl).replace(/v/g, 'ü');
  return { base, tone: parseTone(syl).tone || 0 };
}

/** Syllables of the vocab's (tone-marked) pinyin, as { base, tone }. */
export function targetSyllables(pinyin) {
  return foldErhua(splitPinyinSyllables(String(pinyin || '').toLowerCase()).map(fromMarked));
}

/** Parse what the learner typed into { base, tone } syllables. */
export function parseTypedPinyin(input) {
  const s = String(input || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/u:/g, 'ü')
    .replace(/v/g, 'ü')
    .replace(/['’\-·.,;:!?。，]/g, ' ')
    .trim();
  if (!s) return [];
  const out = [];
  for (const chunk of s.split(/\s+/).filter(Boolean)) {
    if (/[0-9]/.test(chunk)) {
      // Numbered: "ni3hao3", "xie4xie", "nihao3" (the digit belongs to the last
      // syllable of the letters before it).
      const re = /([^0-9]+)([0-9]?)/g;
      let m;
      while ((m = re.exec(chunk))) {
        if (!m[1]) break;
        const parts = splitPinyinSyllables(m[1]).map(fromMarked);
        const digit = m[2] === '' ? 0 : Number(m[2]);
        if (parts.length && digit >= 1 && digit <= 4) parts[parts.length - 1].tone = digit;
        out.push(...parts);
      }
    } else {
      out.push(...splitPinyinSyllables(chunk).map(fromMarked));
    }
  }
  return foldErhua(out.filter((x) => x.base));
}

/**
 * Grade a typed answer against the word's pinyin.
 * @returns {{ grade:'good'|'hard'|'again', typed:{base,tone}[], target:{base,tone}[], toneDiff:number[] } | null}
 *   null when nothing was typed.
 */
export function gradeTypedPinyin(input, targetPinyin) {
  const typed = parseTypedPinyin(input);
  if (!typed.length) return null;
  const target = targetSyllables(targetPinyin);
  const sameSyllables = typed.length === target.length
    && typed.every((s, i) => s.base === target[i].base);
  if (!sameSyllables) return { grade: 'again', typed, target, toneDiff: [] };
  const toneDiff = [];
  target.forEach((s, i) => { if ((s.tone || 0) !== (typed[i].tone || 0)) toneDiff.push(i); });
  return { grade: toneDiff.length ? 'hard' : 'good', typed, target, toneDiff };
}
