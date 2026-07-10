// ============================================================
// SHORTCUTS OVERLAY — the `?` keyboard-shortcuts cheat sheet
// ------------------------------------------------------------
// Opened by `?` (see useGlobalKeys), closed by Esc / `?` / the close button or a
// backdrop click. Renders entirely FROM the shared SHORTCUTS registry, grouped
// by context, so it can never fall out of sync with the keys that actually fire.
// Portals to .mn-root (design tokens cascade; escapes transformed ancestors) and
// sits above every other surface. Desktop-only — mounted by MinimalApp only when
// isDesktop, matching the rest of the keyboard layer.
//
// a11y: on open it captures focus (close button) and restores it on close, and
// traps Tab within the panel — the ConfirmDialog Esc-capture pattern, extended
// with a small focus trap.
// ============================================================

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SHORTCUTS, SHORTCUT_GROUPS } from './keyboard/shortcuts.js';
import Kbd from './keyboard/Kbd.jsx';

// One "keys — label" line. `keys` is rendered as a run of <Kbd> chips.
function ShortcutRow({ keys, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '7px 4px' }}>
      <div style={{ flex: 1, minWidth: 0, fontSize: 14, color: 'var(--mn-text)' }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0, whiteSpace: 'nowrap' }}>
        {keys.map((k, i) => <Kbd key={i}>{k}</Kbd>)}
      </div>
    </div>
  );
}

// A compact "[key] label" pair for the drill audio row, where several fit on one
// line behind the speaker icon.
function KeyLabel({ keys, label }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: 13, color: 'var(--mn-text-2)', whiteSpace: 'nowrap' }}>
      {keys.map((k, i) => <Kbd key={i}>{k}</Kbd>)}{label}
    </span>
  );
}

// Speaker glyph in the CTA blue (--mn-tint, the 'Continue' button fill), marking
// the row of playback keys.
function SpeakerIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="var(--mn-tint)" />
      <path d="M16.5 8.5a4.5 4.5 0 0 1 0 7" fill="none" stroke="var(--mn-tint)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

// The drill group renders as two rows rather than one line per shortcut: the
// audio keys (row: 'audio') sit together on top behind the speaker icon, and
// Space / rate / exit fall to a second row below.
function DrillGroup({ rows }) {
  const audio = rows.filter(r => r.row === 'audio');
  const rest = rows.filter(r => r.row !== 'audio');
  return (
    <>
      {audio.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', padding: '8px 4px' }}>
          <SpeakerIcon />
          {audio.map(s => <KeyLabel key={s.id} keys={s.keys} label={s.label} />)}
        </div>
      )}
      {rest.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px 16px', flexWrap: 'wrap', padding: '8px 4px' }}>
          {rest.map(s => <KeyLabel key={s.id} keys={s.keys} label={s.label} />)}
        </div>
      )}
    </>
  );
}

export default function ShortcutsOverlay({ open, onClose, tabs = [] }) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const restoreRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    // Remember what was focused so we can restore it on close.
    restoreRef.current = typeof document !== 'undefined' ? document.activeElement : null;
    // Focus the close button so keyboard users land inside the dialog.
    const raf = requestAnimationFrame(() => closeRef.current?.focus());

    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
        return;
      }
      // Focus trap: keep Tab cycling within the panel.
      if (e.key === 'Tab') {
        const focusables = panelRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    // Capture phase so we own Esc before other global handlers see it.
    window.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey, true);
      // Restore focus to wherever it was before the overlay opened.
      const el = restoreRef.current;
      if (el && typeof el.focus === 'function') el.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  // Enrich the dynamic 'tabs' row with the live tab→number mapping, so the
  // overlay always shows the real sections in their real order.
  const tabItems = tabs.map((t, i) => ({ n: String(i + 1), label: t.label }));

  const node = (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      style={{
        position: 'fixed', inset: 0, zIndex: 120,
        background: 'rgba(0,0,0,0.44)',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: 'min(12vh, 96px) 16px 16px',
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      <div
        ref={panelRef}
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          width: '100%', maxWidth: 560,
          background: 'var(--mn-surface)',
          borderRadius: 16,
          boxShadow: 'var(--mn-shadow-3)',
          overflow: 'hidden',
          maxHeight: '78vh', display: 'flex', flexDirection: 'column',
          animation: 'mn-pop 320ms cubic-bezier(.2,.8,.2,1)',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
          padding: '16px 20px', borderBottom: '0.5px solid var(--mn-divider)',
        }}>
          <div>
            <div className="mn-title-3" style={{ fontWeight: 600 }}>Keyboard shortcuts</div>
            <div className="mn-caption" style={{ marginTop: 2 }}>Move faster without the mouse</div>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            className="mn-pill mn-pressable"
            aria-label="Close shortcuts"
            style={{ flexShrink: 0, fontFamily: 'var(--mn-font-mono)', fontSize: 12 }}
          >esc</button>
        </div>

        {/* Groups */}
        <div style={{ overflowY: 'auto', padding: '6px 16px 14px' }}>
          {SHORTCUT_GROUPS.map(group => {
            const rows = SHORTCUTS.filter(s => s.context === group.context);
            if (!rows.length) return null;
            return (
              <div key={group.context} style={{ paddingTop: 10 }}>
                <div className="mn-section-head" style={{ padding: '6px 4px 2px' }}>{group.title}</div>
                <div>
                  {group.context === 'drill' ? (
                    <DrillGroup rows={rows} />
                  ) : rows.map(s => (
                    s.dynamic === 'tabs' && tabItems.length ? (
                      <div key={s.id}>
                        <ShortcutRow keys={s.keys} label={s.label} />
                        {/* The concrete live mapping, indented under the generic row */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', padding: '0 4px 6px' }}>
                          {tabItems.map(t => (
                            <span key={t.n} style={{ display: 'inline-flex', alignItems: 'center', fontSize: 13, color: 'var(--mn-text-2)' }}>
                              <Kbd>{t.n}</Kbd>{t.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <ShortcutRow key={s.id} keys={s.keys} label={s.label} />
                    )
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
