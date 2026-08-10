// ── Shared inventory status colours (Characters map + Sounds map + Meanings) ─
// One legend, three domains. Semantic keys are domain-neutral; UI labels differ
// slightly (glyphs: "Learned" / ear: "Trained" / meanings: "Learned") but
// colours never diverge.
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

// Characters-only legend order includes a soft “parts known” swatch between
// not-known and exposed — tint-kissed so it reads brighter than pure grey.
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

/** Short labels for the shared colour key. */
export const INVENTORY_LEGEND = {
  characters: {
    unseen: 'Not known',
    hint: 'Parts known',
    exposed: 'Exposed',
    learning: 'Learning',
    trained: 'Learned',
  },
  sounds: {
    unseen: 'Unheard',
    exposed: 'Heard / refresh',
    learning: 'Learning',
    trained: 'Learned',
  },
  // Meanings shelf — same four colours as Characters/Sounds. "Seen" and
  // "To refresh" share orange (met / needs attention); chips still name them.
  // Green = Learned (domain sense), parallel to Characters — not Progress Mastered.
  meanings: {
    unseen: 'Not yet',
    exposed: 'Seen / refresh',
    learning: 'Learning',
    trained: 'Learned',
  },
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
 * Shared legend row for Characters / Sounds / Meanings maps.
 * Characters includes the visual-only “parts known” swatch; others stay at four.
 */
export function inventoryLegendItems(domain = 'characters') {
  const labels = INVENTORY_LEGEND[domain] || INVENTORY_LEGEND.characters;
  const keys = domain === 'characters' ? CHAR_LEGEND_STATUSES : INVENTORY_STATUSES;
  return keys.map((key) => ({
    key,
    label: labels[key],
    accent: INVENTORY_ACCENT[key],
    // Only pure “not known” is fully dim; “parts known” uses the lighter grey accent.
    dim: key === 'unseen',
  }));
}
