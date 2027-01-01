// ============================================================
// TOAST — a single transient bottom line
// ------------------------------------------------------------
// One low-key message that fades in near the bottom of the screen and dismisses
// itself after a few seconds. aria-live="polite" so screen readers announce it
// without stealing focus. Portals to .mn-root so it floats above every screen
// and overlay, and respects the mobile safe area. Only one is ever shown at a
// time (MinimalApp keeps a single message in state).
// ============================================================

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function Toast({ message, onDismiss, duration = 3500, bottom = 24 }) {
  useEffect(() => {
    if (!message) return undefined;
    const t = setTimeout(() => onDismiss?.(), duration);
    return () => clearTimeout(t);
    // Re-arm the timer whenever the message identity changes.
  }, [message, duration, onDismiss]);

  // Phones: never cover the pinned action dock (rating bar / Continue). Sit just
  // above it, like NoAudioBanner. The toast is an overlay (fixed), so it never
  // moves the dock. Guard: e2e/dock-transition.spec.js.
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!message) return undefined;
    const measure = () => {
      const foot = document.querySelector('.mn-app:not(.is-desktop) .mn-stage-foot');
      const r = foot ? foot.getBoundingClientRect() : null;
      const next = r && r.height > 0 && r.top < window.innerHeight ? Math.ceil(window.innerHeight - r.top) : 0;
      setLift((prev) => (prev === next ? prev : next));
    };
    measure();
    const id = window.setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(id); window.removeEventListener('resize', measure); };
  }, [message]);

  if (!message) return null;

  const node = (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        left: 0, right: 0,
        bottom: lift > 0 ? `${lift + 8}px` : `calc(env(safe-area-inset-bottom, 0px) + ${bottom}px)`,
        display: 'flex', justifyContent: 'center',
        padding: '0 20px', zIndex: 100, pointerEvents: 'none',
      }}
    >
      <div
        role="status"
        onClick={() => onDismiss?.()}
        style={{
          pointerEvents: 'auto', cursor: 'default',
          maxWidth: 420, width: 'fit-content',
          background: 'var(--mn-surface)',
          color: 'var(--mn-text)',
          border: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)',
          boxShadow: 'var(--mn-shadow-3)',
          borderRadius: 14, padding: '12px 18px',
          fontSize: 14, fontWeight: 500, lineHeight: 1.4, textAlign: 'center',
          animation: 'mn-toast-in 320ms cubic-bezier(.2,.7,.2,1) both',
        }}
      >
        {message}
      </div>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
