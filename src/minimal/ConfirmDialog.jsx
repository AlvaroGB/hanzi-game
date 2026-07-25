// ============================================================
// CONFIRM DIALOG — a small, focused "are you sure?" modal
// ------------------------------------------------------------
// Centered modal on the same scrim + card + mn-pop vocabulary as the rank-up
// celebration. Two tones: 'neutral' (a plain confirm) and 'danger' (a red,
// destructive action). Escape cancels, the cancel button takes focus on open
// (so a stray Enter never fires a destructive confirm), and it portals to
// .mn-root so it escapes any transformed/overflow-clipped ancestor and always
// sits above whatever opened it (e.g. the Settings sheet).
// ============================================================

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function ConfirmDialog({
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'neutral',
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);
  const danger = tone === 'danger';

  useEffect(() => {
    // Focus the safe (cancel) action so keyboard/Enter never lands on a
    // destructive confirm by accident.
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel?.();
      }
    };
    // Capture phase so we intercept Escape before other global handlers.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel]);

  const node = (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.42)',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 80, animation: 'mn-scrim-in 200ms ease-out both', padding: 24,
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          background: 'var(--mn-surface)', width: '100%', maxWidth: 360,
          borderRadius: 22, padding: '26px 24px 22px', textAlign: 'center',
          boxShadow: 'var(--mn-shadow-3)',
          animation: 'mn-pop 320ms cubic-bezier(.2,.8,.2,1)',
        }}
      >
        {danger && (
          <div
            aria-hidden="true"
            style={{
              width: 46, height: 46, borderRadius: '50%', margin: '0 auto 14px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'color-mix(in oklab, var(--mn-danger) 14%, transparent)',
              color: 'var(--mn-danger)',
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 9v4M12 17h.01" />
              <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
            </svg>
          </div>
        )}

        <div className="mn-title-1" style={{ fontSize: 21 }}>{title}</div>
        {body && (
          <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 10, lineHeight: 1.5 }}>
            {body}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 22 }}>
          <button
            className="mn-cta"
            onClick={onConfirm}
            style={danger ? { background: 'var(--mn-danger)' } : undefined}
          >
            {confirmLabel}
          </button>
          <button
            ref={cancelRef}
            onClick={onCancel}
            className="mn-callout mn-pressable"
            style={{ color: 'var(--mn-text-2)', alignSelf: 'center', padding: '8px 16px', background: 'transparent', borderRadius: 12 }}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
