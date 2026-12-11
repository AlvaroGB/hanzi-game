// The one-sentence gist a grammar card leads with: the rule's curated
// `summary` (hskGrammar.js) when present, else the first sentence of its tip
// (or its function line), trimmed to ~110 characters on a word boundary.
export function grammarSummary(g, { max = 110 } = {}) {
  if (!g) return '';
  const curated = String(g.summary || '').trim();
  if (curated) return curated;
  const text = String(g.tip || g.function || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const m = text.match(/^.+?[.!?。！？](?=\s|$)/);
  const first = (m ? m[0] : text).trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:—-]+$/, '')}…`;
}

