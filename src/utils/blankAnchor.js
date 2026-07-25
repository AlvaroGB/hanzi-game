// Segmentation-aware blanking for cloze prompts.
// Replaces EVERY standalone occurrence of the anchor word — a segmentation token
// whose text equals `hanzi` — with the ＿＿ gap. Two guarantees raw
// `zh.replace(hanzi, …)` / first-`indexOf` can't make:
//   • a repeated answer (拍了拍 → both 拍, 想一想 → both 想) is fully blanked, so the
//     answer never stays visible elsewhere in the prompt; and
//   • the anchor is never blanked as a substring inside a larger compound
//     (中 must not blank inside 中国) — only whole word tokens match.
// Returns null when the anchor isn't a standalone token in this sentence (so it
// only appears inside a compound), or when blanking would leave nothing but the
// gap(s) and punctuation (an all-blank / trivially unreadable prompt). Such a
// sentence isn't a usable cloze host — the caller tries the next candidate.
import { segmentSentence } from './segmentSentence.js';

export function blankAnchorTokens(zh, hanzi) {
  if (!zh || !hanzi) return null;
  const tokens = segmentSentence(zh);
  let blanks = 0;
  let otherWords = 0;
  const parts = [];
  for (const t of tokens) {
    if (t.type === 'word' && t.text === hanzi) { parts.push('＿＿'); blanks++; }
    else { parts.push(t.text); if (t.type === 'word') otherWords++; }
  }
  if (blanks === 0) return null;     // anchor only appears inside a compound → don't mis-blank
  if (otherWords === 0) return null; // nothing but the blank(s) left → no sentence to read
  return parts.join('');
}
