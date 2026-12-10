// ── Shared inventory status colours (Characters map + Sounds map + Meanings) ─
// One legend, three domains, ONE ladder: Not yet → Seen → Learning → Learned
// (Sounds says "Heard" for Seen). Semantic keys are domain-neutral and the
// colours never diverge. What earns "Learned" differs by domain; the legend's
// help tip says so in one line (LEARNED_DEFINITION).
//
//   unseen   — never engaged
//   exposed  — seen / weak / needs attention (orange --mn-warn)
//   learning — actively in progress (blue --mn-tint)
//   trained  — solid (green --mn-success)
//
// Characters: unknown→unseen, parts-known hint (visual only), exposed, learning, learned→trained
// Sounds:     unheard, heard→exposed, learning, passed→trained; weak is refresh
// Meanings:   Not yet→unseen, Seen/To refresh→exposed, Learning→learning, Learned→trained
// Progress “Mastered” is study-earned (isWordMastered) — not the same as map green.

export const INVENTORY_STATUSES = ['unseen', 'exposed', 'learning', 'trained'];

// Characters' tile tints include a soft “parts known” swatch between not-yet and
// seen. It is a filter and a tint, NOT a legend step (the legend is four steps).
export const CHAR_LEGEND_STATUSES = ['unseen', 'hint', 'exposed', 'learning', 'trained'];

export const INVENTORY_ACCENT = {
  unseen: 'var(--mn-text-3)',
  // Reachable: unknown glyph, but components are already in progress — brighter
  // than pure “not known” so it reads as “you could crack this”.
  hint: 'color-mix(in oklab, var(--mn-text-2) 70%, var(--mn-tint) 30%)',
  exposed: 'var(--mn-warn)',
  learning: 'var(--mn-tint)',
  trained: 'var(--mn-success)',
};

/** Short labels for the shared colour key — the same ladder on every map. */
export const INVENTORY_LEGEND = {
  // "Parts known" is a Characters filter and a tile tint, not a ladder step.
  characters: {
    unseen: 'Not yet',
    exposed: 'Seen',
    learning: 'Learning',
    trained: 'Learned',
  },
  sounds: {
    unseen: 'Not yet',
    exposed: 'Heard',
    learning: 'Learning',
    trained: 'Learned',
  },
  // Meanings: "To refresh" (lapsed) shares Seen's orange; it is a review
  // state with its own filter, not a ladder step.
  meanings: {
    unseen: 'Not yet',
    exposed: 'Seen',
    learning: 'Learning',
    trained: 'Learned',
  },
};

/**
 * What "Learned" means on each map, in one line. Each mirrors the real rule:
 *  - meanings: knowledgeState.isMeaningLearned — reliable proof (≥2 right,
 *    ≥80% of the last few) on LEARNED_SKILL_COUNT (3) of the 4 proof skills;
 *    sticky once earned.
 *  - characters: charLedger.srsStatusForChar — only a standalone one-character
 *    word that is Learned turns a glyph green; compounds never do.
 *  - sounds: phoneticsLedger — PASS_EL (5) right in the last WINDOW_EL (6)
 *    Tone gym tries on that element; sticky once passed.
 */
export const LEARNED_DEFINITION = {
  meanings: 'Right at least twice in 3 of 4 skills (recall, reading, listening, production). Earned in Study, and it stays.',
  characters: 'Its own one-character word is Learned in Study. Knowing it inside longer words doesn’t count.',
  sounds: '5 right in your last 6 Tone gym tries on that sound. It stays.',
};

/** Map Characters domain status → inventory key. */
export function charToInventory(status) {
  if (status === 'learned') return 'trained';
  if (status === 'learning') return 'learning';
  if (status === 'exposed') return 'exposed';
  return 'unseen'; // unknown / anything else
}

/** Map Sounds / phonetics elementStatus → inventory key. */
export function soundToInventory(status) {
  if (status === 'passed') return 'trained';
  if (status === 'learning') return 'learning';
  if (status === 'heard' || status === 'weak') return 'exposed';
  return 'unseen';
}

/**
 * Map a meaning's SRS card → inventory key (same accents as Characters tiles).
 * @param {object|null|undefined} card
 * @param {{ isWordSeen: Function, isWordMastered: Function, everStudied: Function, isStudied: Function }} preds
 */
export function meaningToInventory(card, preds) {
  const {
    isWordSeen: seen,
    isWordMastered: mastered,
    everStudied: ever,
    isStudied: studied,
  } = preds;
  if (!seen(card)) return 'unseen';
  if (mastered(card)) return 'trained';
  if (ever(card) && studied(card)) return 'learning';
  // Seen (introduced / tale) OR lapsed ("To refresh") — orange like Characters "exposed".
  return 'exposed';
}

/**
 * Shared legend row for Characters / Sounds / Meanings maps: the same four
 * steps, same order, same colours on all three.
 */
export function inventoryLegendItems(domain = 'characters') {
  const labels = INVENTORY_LEGEND[domain] || INVENTORY_LEGEND.characters;
  return INVENTORY_STATUSES.map((key) => ({
    key,
    label: labels[key],
    accent: INVENTORY_ACCENT[key],
    dim: key === 'unseen',
  }));
}
