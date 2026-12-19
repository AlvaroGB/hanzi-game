// Single source for the grammar-rule example + daily-saying lines that are
// baked as stored Grok clips (scripts/generate-grammar-saying-audio.mjs).
// Lines that also live in example-sentences.json belong to the sentence bake
// (part f) and are excluded here via `exclude`.
import HSK_GRAMMAR from './hskGrammar.js';
import { LEARNING_SAYINGS } from './learningSayings.js';

export function grammarSayingTexts(exclude = new Set()) {
  const out = [];
  const seen = new Set();
  const add = (zh) => {
    if (!zh || seen.has(zh) || exclude.has(zh)) return;
    seen.add(zh);
    out.push(zh);
  };
  for (const rule of HSK_GRAMMAR) for (const ex of rule.examples || []) add(ex.zh);
  for (const s of LEARNING_SAYINGS) add(s.zh);
  return out;
}
