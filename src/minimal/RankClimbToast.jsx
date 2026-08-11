// ============================================================
// RANK CLIMB TOAST — quiet mid-session rank-up notice
// ------------------------------------------------------------
// Shown when the day's rank climbs *during* a drill. Deliberately not a focus
// trap: sits off to the side, never steals input, auto-dismisses. The full
// RankUpCelebration overlay is reserved for session end (if still needed).
// ============================================================

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import TierEmblem from './TierEmblem.jsx';

export default function RankClimbToast({
  tier,
  crossedGoal = false,
  onDismiss,
  duration = 3200,
  isDesktop = false,
}) {
  useEffect(() => {
    if (!tier) return undefined;
    const t = setTimeout(() => onDismiss?.(), duration);
    return () => clearTimeout(t);
  }, [tier, duration, onDismiss]);

  if (!tier) return null;

  const line = crossedGoal
    ? `Goal · ${tier.hanzi} ${tier.en}`
    : `Rank · ${tier.hanzi} ${tier.en}`;

  const node = (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        top: isDesktop
          ? 'max(20px, env(safe-area-inset-top, 0px))'
          : 'max(16px, env(safe-area-inset-top, 0px))',
        right: isDesktop
          ? 'max(20px, env(safe-area-inset-right, 0px))'
          : 'max(12px, env(safe-area-inset-right, 0px))',
        zIndex: 95,
        pointerEvents: 'none',
        maxWidth: 'min(280px, calc(100vw - 24px))',
      }}
    >
      <div
        role="status"
        onClick={() => onDismiss?.()}
        style={{
          pointerEvents: 'auto',
          cursor: 'default',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'var(--mn-surface)',
          color: 'var(--mn-text)',
          border: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)',
          boxShadow: 'var(--mn-shadow-3)',
          borderRadius: 14,
          padding: '10px 14px 10px 10px',
          animation: 'mn-toast-in 320ms cubic-bezier(.2,.7,.2,1) both',
        }}
      >
        <TierEmblem id={tier.id} size={36} active={tier.id === 'dragon'} />
        <div style={{ minWidth: 0 }}>
          <div style={{
            fontSize: 14,
            fontWeight: 700,
            letterSpacing: '-0.01em',
            lineHeight: 1.25,
            color: tier.color || 'var(--mn-text)',
          }}>
            {line}
          </div>
          <div className="mn-caption" style={{ marginTop: 2, lineHeight: 1.3 }}>
            {crossedGoal ? 'Daily goal cleared' : 'Keep going'}
          </div>
        </div>
      </div>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
