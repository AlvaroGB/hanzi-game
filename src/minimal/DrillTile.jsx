// ============================================================
// DRILL TILE — one skill-tinted drill in a grid
// ------------------------------------------------------------
// Shared by Today's "Your drills" grid and the All-drills picker so the two
// can't drift apart: the catalogue should look like the thing it's a catalogue
// OF. An open tile shows its level (1–99). A locked tile keeps the drill glyph
// (so you can see what's coming) and an unlock track instead of a level.
// ============================================================

import { levelFor } from './belts.js';
import { prefetchDrillScreens } from './drillScreens.js';
import { useUiLanguage } from './useUiLanguage.js';

/**
 * <DrillTile drill={d} color="…" wins={12} onClick={fn} />
 *
 *  - `locked`     — render the muted, non-interactive state
 *  - `lockHint`   — full sentence for the tooltip / screen reader
 *  - `highlight`  — ring it (opened from a "new drill" notification)
 *  - `isNew`      — freshly unlocked, not yet practised
 *  - `wins`       — correct answers on this drill; mapped to a level of 1–99
 *  - `pinned` / `onTogglePin` — Favourites. With a pointer that hovers, the pin
 *    button only appears on hover / keyboard focus and takes the level chip's
 *    place (a transparent twin of the tile lays it out exactly where the chip
 *    is, so nothing shifts). Pinned tiles carry a small pin on the glyph.
 *    Touch keeps the pin button visible at the tile's edge.
 */
function PinMark({ filled, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21.5s-7-6.2-7-11.2a7 7 0 0 1 14 0c0 5-7 11.2-7 11.2z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="10.2"
        r="2.3"
        fill={filled ? 'var(--mn-surface)' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

export default function DrillTile({
  drill, color, wins = 0, locked = false,
  lockHint = null, highlight = false, isNew = false, onClick,
  pinned = false, onTogglePin = null,
}) {
  const { t } = useUiLanguage();
  const rank = levelFor(wins);
  const label = t(drill.label);
  const title = locked
    ? `${label} — ${lockHint || t('Locked')}`
    : rank.next
      ? t('{drill} · Level {level} · {wins} correct · {n} to level {next}', {
        drill: label, level: rank.level, wins: rank.wins, n: rank.toNext, next: rank.next,
      })
      : t('{drill} · Level {level} · {wins} correct', {
        drill: label, level: rank.level, wins: rank.wins,
      });
  const showNew = isNew && !locked;
  // What "LV" is, for the chip's own tooltip and for screen readers.
  const lvHelp = t('LV is this drill’s level, 1 to 99. It goes up as you answer this drill correctly.');
  const rankClass = [
    'mn-drill-level',
    rank.level <= 1 ? 'is-start' : '',
    !rank.next ? 'is-max' : '',
  ].filter(Boolean).join(' ');

  const tile = (
    <button
      type="button"
      className={[
        'mn-drill-tile',
        locked ? 'is-locked' : 'mn-pressable',
        highlight ? 'is-highlight' : '',
        pinned ? 'is-pinned' : '',
      ].filter(Boolean).join(' ')}
      style={{ '--mn-tile': color }}
      onPointerDown={locked ? undefined : () => { prefetchDrillScreens(); }}
      onClick={locked ? undefined : onClick}
      disabled={locked}
      aria-disabled={locked || undefined}
      title={locked ? title : `${title}\n${lvHelp}`}
    >
      <span className="mn-hanzi mn-drill-tile-glyph">
        {drill.glyph || '练'}
        {pinned && onTogglePin && (
          <span className="mn-drill-tile-pin-badge" aria-hidden="true">
            <PinMark filled size={9} />
          </span>
        )}
        {locked && (
          <span className="mn-drill-tile-lock-badge" aria-hidden="true">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </span>
        )}
      </span>
      <span className="mn-drill-tile-label">{label}</span>

      {/* A freshly unlocked drill is level 1 anyway, so "New" takes the level
          chip's slot instead of floating over the pin button. */}
      {locked ? null : showNew ? (
        <span className="mn-drill-level mn-drill-tile-new" aria-hidden="true">{t('New')}</span>
      ) : (
        <span className={rankClass} aria-hidden="true" title={lvHelp}>
          <span className="mn-drill-level-k">{t('Lv')}</span>
          <span className="mn-drill-level-num">{rank.level}</span>
        </span>
      )}

      <span className="mn-sr-only">
        {showNew ? `${t('New')} · ${title}` : title}
        {!locked && `. ${lvHelp}`}
      </span>
    </button>
  );

  if (!onTogglePin) return tile;
  const pinLabel = pinned
    ? t('Unpin {drill}', { drill: label })
    : t('Pin {drill}', { drill: label });
  // The pin can't live inside the tile (no button in a button), so a twin of
  // the tile is stacked on top in the same grid cell: same layout rules, same
  // padding, glyph and label invisible. Its pin therefore sits exactly where
  // the level chip sits. The twin ignores the pointer; only the pin takes it.
  return (
    <div className={`mn-drill-tile-slot${pinned ? ' is-pinned' : ''}`} style={{ '--mn-tile': color }}>
      {tile}
      <div className="mn-drill-tile-ghost">
        <span className="mn-hanzi mn-drill-tile-glyph" aria-hidden="true">{drill.glyph || '练'}</span>
        <span className="mn-drill-tile-label" aria-hidden="true">{label}</span>
        <button
          type="button"
          className={`mn-drill-pin${pinned ? ' is-on' : ''}`}
          aria-pressed={pinned}
          aria-label={pinLabel}
          title={pinLabel}
          onClick={() => onTogglePin(drill.id)}
        >
          <PinMark filled={pinned} size={14} />
        </button>
      </div>
    </div>
  );
}
