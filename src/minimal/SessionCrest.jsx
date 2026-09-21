// Shared session toolbar — Study, Tone Gym, Bloom, Notebook, Mock Exam.
// Close · segmented ink ticks (or a capsule when the sitting is long / endless)
// · quiet "3 of 12". One primitive so every drill surface matches.

import { useMemo } from 'react';
import { useUiLanguage } from './useUiLanguage.js';

/** Ticks stay legible on a 390px phone up to this many cards. */
export const SESSION_TICK_MAX = 16;

/**
 * A clean-answer run is worth a line only at a few beats. 1 and 2 are noise;
 * 3, 5 and 8 are the moments a sitting starts to feel like a run; after that,
 * every fourth keeps an endless session from going quiet again.
 */
export function runMilestone(n) {
  const v = Number(n) || 0;
  if (v === 3 || v === 5 || v === 8) return true;
  return v > 8 && v % 4 === 0;
}

export function sessionUsesTicks(total, endless) {
  const n = Number(total) || 0;
  return !endless && n >= 2 && n <= SESSION_TICK_MAX;
}

function CloseGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M2.2 2.2l9.6 9.6M11.8 2.2L2.2 11.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * @param {object} props
 * @param {() => void} props.onExit
 * @param {string} [props.exitLabel]
 * @param {number} [props.current] 1-based index of the live card
 * @param {number} [props.total]
 * @param {boolean} [props.endless]
 * @param {boolean} [props.pulse] micro-feedback when the index advances
 * @param {number|null} [props.progress] 0–1 override (endless / custom fill)
 * @param {import('react').ReactNode} [props.startExtra] sits after close (titles)
 * @param {import('react').ReactNode} [props.end] right-side actions
 * @param {boolean} [props.isDesktop]
 * @param {import('react').ReactNode} [props.children] e.g. unlock banner
 * @param {string} [props.runNote] brief "3 in a row" — replaces the count, not the bar
 */
export default function SessionCrest({
  onExit,
  exitLabel,
  current = 0,
  total = 0,
  endless = false,
  pulse = false,
  progress = null,
  runNote = '',
  startExtra = null,
  end = null,
  isDesktop = false,
  children = null,
}) {
  const { t } = useUiLanguage();
  const safeTotal = Math.max(0, Number(total) || 0);
  const safeCurrent = Math.max(0, Number(current) || 0);
  const showTrack = endless || safeTotal >= 1;
  const useTicks = sessionUsesTicks(safeTotal, endless);

  const fillPct = useMemo(() => {
    if (progress != null && Number.isFinite(progress)) {
      return Math.max(0, Math.min(1, progress)) * 100;
    }
    if (!safeTotal) return 0;
    return (Math.min(safeCurrent, safeTotal) / safeTotal) * 100;
  }, [progress, safeCurrent, safeTotal]);

  const countLabel = endless
    ? `${Math.max(1, safeCurrent)} · ∞`
    : safeTotal
      ? t('{n} of {total}', { n: Math.min(Math.max(1, safeCurrent), safeTotal), total: safeTotal })
      : '';

  const ticks = useMemo(() => {
    if (!useTicks) return null;
    const now = Math.min(Math.max(1, safeCurrent), safeTotal) - 1;
    const nodes = [];
    for (let i = 0; i < safeTotal; i += 1) {
      const done = i <= now;
      const isNow = i === now;
      nodes.push(
        <span
          key={i}
          className={`mn-session-crest-tick${done ? ' is-done' : ''}${isNow ? ' is-now' : ''}${pulse && isNow ? ' is-pulse' : ''}`}
        />,
      );
    }
    return nodes;
  }, [useTicks, safeTotal, safeCurrent, pulse]);

  return (
    <div
      className="mn-session-crest"
      style={isDesktop ? { zIndex: 2 } : undefined}
    >
      <div className="mn-session-crest-row">
        <div className="mn-session-crest-slot is-start">
          <button
            type="button"
            onClick={onExit}
            aria-label={exitLabel || t('Exit session')}
            className="mn-session-back"
          >
            <CloseGlyph />
          </button>
          {startExtra}
        </div>
        <div className="mn-session-crest-slot is-end">
          {end}
        </div>
      </div>

      {showTrack && (
        <div className="mn-session-crest-track">
          {useTicks ? (
            <div
              className="mn-session-crest-ticks"
              style={{
                '--mn-tick-n': String(safeTotal),
                gridTemplateColumns: `repeat(${safeTotal}, minmax(0, 1fr))`,
              }}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={safeTotal}
              aria-valuenow={Math.min(Math.max(1, safeCurrent), safeTotal)}
              aria-label={countLabel}
            >
              {ticks}
            </div>
          ) : (
            <div
              className={`mn-session-crest-ink${pulse ? ' is-pulse' : ''}`}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(fillPct)}
              aria-label={countLabel || t('Session progress')}
            >
              <div
                className="mn-session-crest-ink-fill mn-ink-fill"
                style={{ width: `${fillPct}%` }}
              />
            </div>
          )}
          {countLabel ? (
            <span
              className={`mn-session-crest-count${pulse ? ' is-tick' : ''}${runNote ? ' is-run' : ''}`}
              aria-hidden={runNote ? undefined : true}
              aria-live={runNote ? 'polite' : undefined}
            >
              {runNote || countLabel}
            </span>
          ) : null}
        </div>
      )}
      {children}
    </div>
  );
}
