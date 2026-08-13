// ============================================================
// DRILL TILE — one colour-keyed drill in a grid
// ------------------------------------------------------------
// Shared by Today's "Your drills" grid and the All-drills picker so the two
// can't drift apart: the catalogue should look like the thing it's a catalogue
// OF. Locked tiles keep the drill glyph (so you can see what's coming) and add
// a lock badge plus an unlock progress bar.
// ============================================================

import { beltFor } from './belts.js';
import { useUiLanguage } from './useUiLanguage.js';

/**
 * <DrillTile drill={d} color="…" wins={12} onClick={fn} />
 *
 *  - `locked`     — render the muted, non-interactive state
 *  - `lockLabel`  — short progress marker for a locked tile ("12/200"); omitted
 *                   when the block is a data prerequisite rather than a count
 *  - `lockProgress` — 0–1 fill for the unlock bar (count-gated locks)
 *  - `lockHint`   — full sentence for the tooltip / screen reader
 *  - `highlight`  — ring it (opened from a "new drill" notification)
 *  - `isNew`      — freshly unlocked, not yet practised
 */
export default function DrillTile({
  drill, color, wins = 0, locked = false, lockLabel = null, lockProgress = null,
  lockHint = null, highlight = false, isNew = false, onClick,
}) {
  const { t } = useUiLanguage();
  const { belt, next, progress, toNext } = beltFor(wins);
  const label = t(drill.label);
  const title = locked
    ? `${label} — ${lockHint || t('Locked')}`
    : next
      ? t('{drill} · {belt} belt · {wins} correct · {n} to {next}', {
        drill: label, belt: t(belt.label), wins, n: toNext, next: t(next.label),
      })
      : t('{drill} · {belt} belt · {wins} correct', {
        drill: label, belt: t(belt.label), wins,
      });

  return (
    <button
      type="button"
      className={[
        'mn-drill-tile',
        locked ? 'is-locked' : 'mn-pressable',
        highlight ? 'is-highlight' : '',
      ].filter(Boolean).join(' ')}
      style={{ '--mn-tile': color, '--mn-belt': belt.color }}
      onClick={locked ? undefined : onClick}
      disabled={locked}
      aria-disabled={locked || undefined}
      title={title}
    >
      <span className="mn-hanzi mn-drill-tile-glyph">
        {drill.glyph || '练'}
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

      {locked ? (
        lockProgress != null ? (
          <span className="mn-drill-unlock" aria-hidden="true">
            <span className="mn-drill-unlock-track">
              <span
                className="mn-drill-unlock-fill"
                style={{ width: `${Math.round(Math.max(0, Math.min(1, lockProgress)) * 100)}%` }}
              />
            </span>
            {lockLabel ? (
              <span className="mn-mono mn-drill-tile-lock">{lockLabel}</span>
            ) : null}
          </span>
        ) : null
      ) : (wins > 0 ? (
        <span className="mn-drill-belt" data-belt={belt.id} aria-hidden="true">
          <span className="mn-drill-belt-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
        </span>
      ) : null)}

      {isNew && !locked && <span className="mn-drill-tile-new">New</span>}
      <span className="mn-sr-only">{title}</span>
    </button>
  );
}
