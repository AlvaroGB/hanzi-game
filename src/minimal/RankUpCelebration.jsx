// ============================================================
// RANK-UP CELEBRATION — the payoff for climbing the daily ladder
// ------------------------------------------------------------
// Shown when the day's rank climbs at least one notch — mid-session (as soon
// as a grade crosses a threshold) or at session end if the climb was only
// noticed on exit. Hitting the goal (鳄鱼 Alligator) and the ascents above it
// are the moments that make "above and beyond" feel earned. Tap anywhere to dismiss.
//
// This is the app's marquee reward, so it's the boldest single beat —
// still calm-confident, never a confetti cannon. It composes a one-shot
// ink-splash burst in the rank's colour, the TierEmblem crest on an inked
// wash disc, and a giant faint rank-glyph watermark behind the card.
// Grandeur scales with the tier's position on the ladder: the dragon
// (apex) gets more/larger droplets, a gold cast and a second burst wave,
// so it feels visibly grander than the snake. Presentational only — WHEN
// this fires lives in MinimalApp.jsx, not here.
// ============================================================

import { GOAL_TIER, DAILY_TIERS } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';

// A short, theme-true line per rank reached.
const LINES = {
  snake:     'On the move. Keep going.',
  alligator: 'Daily goal cleared. You’re an alligator now.',
  panda:     'Beyond the goal — calm and unstoppable.',
  monk:      'Mastery through discipline. Far above today’s goal.',
  dragon:    'The dragon. A legendary day.',
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Build the ink-splash droplets for one wave. Each droplet is flung along a
// pseudo-random angle to a distance that grows with grandeur (0..1). Offsets
// are computed here (not via CSS trig) so we don't depend on cos()/sin()
// support. Every droplet ends spent (opacity 0), so nothing can get stuck.
function makeDrops(count, grandeur, { spread = 1, baseDelay = 0, dur = 720 } = {}) {
  const drops = [];
  const reach = 66 + grandeur * 58; // px from centre; apex flings farther
  for (let i = 0; i < count; i++) {
    // Even fan with a little jitter so it reads hand-flung, not mechanical.
    const jitter = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const frac = (i + 0.5) / count;
    const angle = frac * Math.PI * 2 + jitter * 0.6;
    const dist = (reach * spread) * (0.62 + Math.abs(jitter) * 0.6);
    const sz = 5 + Math.abs(jitter) * (7 + grandeur * 6);
    drops.push({
      tx: `${Math.cos(angle) * dist}px`,
      ty: `${Math.sin(angle) * dist}px`,
      sz,
      dur,
      dly: baseDelay + (jitter < 0 ? 0 : Math.abs(jitter) * 60),
    });
  }
  return drops;
}

export default function RankUpCelebration({ tier, crossedGoal, isDesktop, onClose }) {
  if (!tier) return null;
  const color = tier.color || 'var(--mn-tint)';

  // Where this rank sits on the ladder → how grand the moment feels.
  const idx = Math.max(0, DAILY_TIERS.findIndex(t => t.id === tier.id));
  const lastIdx = DAILY_TIERS.length - 1;
  const grandeur = lastIdx > 0 ? idx / lastIdx : 0; // 0 (snake) … 1 (dragon)
  const atApex = idx === lastIdx;

  const reduced = prefersReducedMotion();

  // Droplet count + waves scale with tier position. Apex adds a slower second
  // wave for a two-beat bloom; lower ranks are a single confident puff.
  const dropCount = Math.round(8 + grandeur * 6); // 8 → 14
  const drops = reduced ? [] : makeDrops(dropCount, grandeur, { dur: 700 + grandeur * 160 });
  const secondWave =
    reduced || !atApex
      ? []
      : makeDrops(dropCount - 2, grandeur, {
          spread: 1.32,
          baseDelay: 260,
          dur: 900,
        });

  // Higher ranks settle a touch longer; the apex lingers most.
  const crestSize = isDesktop ? 128 : 116;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.42)',
        backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 60, animation: 'mn-fade-up 220ms ease-out', padding: 24,
      }}
      role="dialog"
      aria-label={`New daily rank: ${tier.en}`}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          position: 'relative', overflow: 'hidden',
          background: 'var(--mn-surface)', width: '100%', maxWidth: 360,
          borderRadius: 24, padding: '34px 28px 26px', textAlign: 'center',
          boxShadow: 'var(--mn-shadow-3)',
          border: `0.5px solid color-mix(in oklab, ${color} ${36 + grandeur * 18}%, transparent)`,
          animation: 'mn-pop 360ms cubic-bezier(.2,.8,.2,1)',
        }}
      >
        {/* Backdrop rank-glyph watermark — very faint and large, behind all
            card content. */}
        <div className="mn-rank-watermark" aria-hidden="true">
          <span
            className="mn-hanzi"
            style={{
              fontSize: (tier.hanzi || '').length > 1 ? 190 : 260,
              fontWeight: 500, lineHeight: 1, whiteSpace: 'nowrap',
              color,
              opacity: atApex ? 0.14 : 0.09,
            }}
          >
            {tier.hanzi}
          </span>
        </div>

        {/* Everything readable sits above the watermark. */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="mn-eyebrow" style={{ color: 'var(--mn-text-2)' }}>
            {crossedGoal ? 'Goal cleared' : 'New rank'}
          </div>

          {/* The crest, on an inked wash disc, with the one-shot burst behind. */}
          <div
            style={{
              position: 'relative', width: crestSize, height: crestSize,
              margin: '18px auto 16px', color,
            }}
          >
            {/* Ink-splash burst — droplets + a soft shockwave ring. Skipped
                entirely under reduced motion. */}
            {!reduced && (
              <div
                aria-hidden="true"
                style={{ position: 'absolute', inset: 0, color, pointerEvents: 'none' }}
              >
                <span className="mn-burst-ring" />
                {atApex && (
                  <span
                    className="mn-burst-ring"
                    style={{ '--dly': '240ms', color: 'var(--mn-gold)' }}
                  />
                )}
                {drops.map((d, i) => (
                  <span
                    key={`d${i}`}
                    className="mn-burst-drop"
                    style={{
                      '--tx': d.tx, '--ty': d.ty,
                      '--sz': `${d.sz}px`, '--dur': `${d.dur}ms`,
                      '--dly': `${d.dly}ms`,
                    }}
                  />
                ))}
                {secondWave.map((d, i) => (
                  <span
                    key={`w${i}`}
                    className="mn-burst-drop"
                    style={{
                      '--tx': d.tx, '--ty': d.ty,
                      '--sz': `${d.sz}px`, '--dur': `${d.dur}ms`,
                      '--dly': `${d.dly}ms`,
                      color: 'var(--mn-gold)',
                    }}
                  />
                ))}
              </div>
            )}

            {/* Inked wash disc + the TierEmblem crest, dressed for the moment. */}
            <div
              className="mn-rank-disc"
              style={{ position: 'absolute', inset: 0, color }}
            >
              <div className="mn-rank-crest">
                <TierEmblem id={tier.id} size={Math.round(crestSize * 0.72)} grand active={atApex} />
              </div>
            </div>
          </div>

          <div className="mn-title-1" style={{ color, whiteSpace: 'nowrap' }}>{tier.en}</div>
          <div className="mn-caption" style={{ marginTop: 2 }}>{tier.pinyin} · {tier.hanzi}</div>

          <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 12 }}>
            {LINES[tier.id] || 'You climbed a rank today.'}
          </div>

          <button
            className="mn-cta"
            onClick={onClose}
            style={{ marginTop: 22, background: color }}
          >
            {tier.id === GOAL_TIER.id ? 'Keep climbing' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
