// ============================================================
// TODAY'S-RANK MEDALLION — the flag under the ascent
// ------------------------------------------------------------
// Fills the daily-rank ring. This is now a thin wrapper: TierEmblem
// already draws the flag disc AND the tier silhouette as one circular
// mark, so a rank day and an empty day differ only by whether that
// mark carries an animal.
//
// It used to compose them itself — a full-colour flag disc, dimmed to
// 32% once ranked, with a rounded-rect crest plaque floated on top.
// That stacking is what made the medallion read as a button inside a
// button; the emblem is a single flat disc now.
// ============================================================

import TierEmblem from './TierEmblem.jsx';

/**
 * <RankMedallion disc={110} tierId="snake" active={false} />
 *  - disc:   diameter of the emblem (sized to fit inside the ring)
 *  - tierId: the achieved tier's id, or null for an empty (not-started) day
 *  - active: passthrough to TierEmblem (apex shimmer at 龙 dragon)
 *
 * `emblemSize` is still accepted so existing call sites keep working, but it no
 * longer sizes a separate inner crest — there isn't one. The emblem always fills
 * the disc.
 */
export default function RankMedallion({ disc, tierId, active = false }) {
  return (
    <TierEmblem
      id={tierId || null}
      size={disc}
      active={active}
      style={{ display: 'block' }}
    />
  );
}
