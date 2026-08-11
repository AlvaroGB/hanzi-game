// ============================================================
// RANK MEDALLION — thin wrapper around TierEmblem (combined flag+icon)
// ------------------------------------------------------------
// Kept for any call sites that still want the classic stacked mark.
// Today hero uses TierEmblem variants directly: flag (language) left,
// icon (white rank) right.
// ============================================================

import TierEmblem from './TierEmblem.jsx';

/**
 * <RankMedallion disc={110} tierId="snake" active={false} />
 *  - disc:   diameter of the emblem
 *  - tierId: the achieved tier's id, or null for bare flag
 *  - active: passthrough to TierEmblem (apex shimmer at 龙 dragon)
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
