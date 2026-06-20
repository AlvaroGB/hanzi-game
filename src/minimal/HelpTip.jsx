import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// HelpTip — a small circled "?" that reveals a short, educational explanation.
//
// Why it exists: the minimal UI is dense with terms that carry the app's
// teaching method (the six skills, spaced repetition, the rank ladder, Smart
// Mix, Sentence Bloom…). A learner shouldn't have to guess what they buy them.
// Each tip is one or two plain sentences that say what a thing is AND why it
// helps them learn faster — the value, made explicit.
//
// Interaction: opens on hover (desktop) and on tap (touch), closes on leave,
// outside-tap, scroll, or Escape. The popover is rendered through a portal to
// document.body and fixed-positioned from the icon's bounding box, so it is
// never clipped by an `overflow:hidden` ancestor (e.g. the iOS-style grouped
// lists) AND its `position:fixed` stays anchored to the viewport — rendering it
// inline would let any transformed/filtered ancestor (the screen-transition
// animations) become its containing block, pushing the tip off to the side.
// Fully keyboard reachable + screen-reader labelled.

const POPOVER_W = 248;

export default function HelpTip({ title, children, label = 'More info', size = 15, color }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const closeTimer = useRef(null);
  const tipId = useId();

  const place = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const margin = 12;
    const W = Math.min(POPOVER_W, window.innerWidth - margin * 2);
    let left = r.left + r.width / 2 - W / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - W - margin));
    // Flip above the icon when it sits low in the viewport (keeps the tip on screen).
    const flip = window.innerHeight - r.bottom < 170;
    setCoords({
      left,
      width: W,
      top: flip ? r.top - 8 : r.bottom + 8,
      flip,
      arrowLeft: Math.max(12, Math.min(W - 12, r.left + r.width / 2 - left)),
    });
  }, []);

  const show = useCallback(() => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    place();
    setOpen(true);
  }, [place]);

  const hide = useCallback(() => setOpen(false), []);
  const hideSoon = useCallback(() => {
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => setOpen(false);
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e) => {
      if (!btnRef.current?.contains(e.target) && !popRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  return (
    <span
      style={{ display: 'inline-flex', verticalAlign: 'middle', lineHeight: 0 }}
      onMouseEnter={show}
      onMouseLeave={hideSoon}
    >
      <button
        ref={btnRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(e) => { e.stopPropagation(); open ? hide() : show(); }}
        onFocus={show}
        onBlur={hideSoon}
        className="mn-helptip-btn"
        style={{
          width: size + 3, height: size + 3, borderRadius: 999,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          color: open ? 'var(--mn-tint)' : (color || 'var(--mn-text-3)'),
          flexShrink: 0, padding: 0,
          transition: 'color 120ms ease',
        }}
      >
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M6.3 6.1c0-1 .8-1.7 1.8-1.7s1.7.7 1.7 1.6c0 .8-.5 1.2-1.1 1.6-.5.3-.7.6-.7 1.1v.2"
            stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" fill="none"
          />
          <circle cx="8" cy="11.4" r="0.85" fill="currentColor" />
        </svg>
      </button>

      {open && coords && createPortal(
        <div
          ref={popRef}
          id={tipId}
          role="tooltip"
          onMouseEnter={show}
          onMouseLeave={hideSoon}
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            width: coords.width,
            transform: coords.flip ? 'translateY(-100%)' : 'none',
            zIndex: 60,
            background: 'var(--mn-surface)',
            color: 'var(--mn-text-2)',
            border: '0.5px solid var(--mn-divider)',
            borderRadius: 12,
            boxShadow: 'var(--mn-shadow-3)',
            padding: '11px 13px',
            textAlign: 'left',
            // Reset type styles that would otherwise cascade in from contexts
            // like .mn-eyebrow (uppercase) or .mn-caption (small/spaced).
            font: '400 12.5px/1.45 var(--mn-font-ui)',
            letterSpacing: '-0.005em',
            textTransform: 'none',
            fontStyle: 'normal',
            animation: 'mn-fade-up 160ms cubic-bezier(.2,.7,.2,1) both',
          }}
        >
          {title && (
            <div style={{
              fontSize: 12.5, fontWeight: 600, color: 'var(--mn-text)', marginBottom: 3,
              fontFamily: 'var(--mn-font-ui)',
            }}>{title}</div>
          )}
          <div style={{ fontSize: 12.5, lineHeight: 1.45, fontWeight: 400 }}>{children}</div>
          {/* Arrow */}
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: coords.arrowLeft - 5,
              [coords.flip ? 'bottom' : 'top']: -5,
              width: 10, height: 10,
              background: 'var(--mn-surface)',
              borderLeft: '0.5px solid var(--mn-divider)',
              borderTop: '0.5px solid var(--mn-divider)',
              transform: coords.flip ? 'rotate(225deg)' : 'rotate(45deg)',
            }}
          />
        </div>,
        // Portal into the .mn-root container — NOT document.body. The design
        // tokens (--mn-surface, --mn-text-*, --mn-shadow-*) are scoped to
        // .mn-root, so escaping to body strips the tooltip's background and
        // makes underlying text bleed through. .mn-root has no transform, so
        // position:fixed stays viewport-anchored either way.
        btnRef.current?.closest('.mn-root') || document.body
      )}
    </span>
  );
}
