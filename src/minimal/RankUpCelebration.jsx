// ============================================================
// RANK-UP CELEBRATION — the payoff for climbing the daily ladder
// ------------------------------------------------------------
// Shown once, at the end of a study/bloom session, when the day's rank
// climbed at least one notch. Hitting the goal (鳄鱼 Alligator) and the
// ascents above it are the moments that make "above and beyond" feel
// earned. Tap anywhere to dismiss.
// ============================================================

import { GOAL_TIER } from './dailyTiers.js';

// A short, theme-true line per rank reached.
const LINES = {
  snake:     'On the move. Keep going.',
  alligator: 'Daily goal cleared. You’re an alligator now.',
  panda:     'Beyond the goal — calm and unstoppable.',
  monk:      'Mastery through discipline. Far above today’s goal.',
  dragon:    'The dragon. A legendary day.',
};

export default function RankUpCelebration({ tier, crossedGoal, isDesktop, onClose }) {
  if (!tier) return null;
  const color = tier.color || 'var(--mn-tint)';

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
          background: 'var(--mn-surface)', width: '100%', maxWidth: 360,
          borderRadius: 24, padding: '34px 28px 26px', textAlign: 'center',
          boxShadow: 'var(--mn-shadow-3)',
          border: `0.5px solid color-mix(in oklab, ${color} 36%, transparent)`,
          animation: 'mn-pop 360ms cubic-bezier(.2,.8,.2,1)',
        }}
      >
        <div className="mn-eyebrow" style={{ color: 'var(--mn-text-2)' }}>
          {crossedGoal ? 'Goal cleared' : 'New rank'}
        </div>

        {/* The rank glyph, ringed in its own color. */}
        <div style={{
          width: 108, height: 108, borderRadius: 999, margin: '16px auto 14px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `color-mix(in oklab, ${color} 14%, transparent)`,
          border: `2px solid color-mix(in oklab, ${color} 55%, transparent)`,
          color, // drives the pulsing halo (mn-glow uses currentColor)
          animation: 'mn-glow 1600ms ease-in-out infinite',
        }}>
          <span className="mn-hanzi" style={{
            fontSize: (tier.hanzi || '').length > 1 ? 40 : 52,
            fontWeight: 500, whiteSpace: 'nowrap', lineHeight: 1,
          }}>
            {tier.hanzi}
          </span>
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
  );
}
