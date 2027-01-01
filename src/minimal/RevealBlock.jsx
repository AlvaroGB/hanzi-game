import { useLayoutEffect, useRef, useState } from 'react';
import { CARD_REVEAL_EXPAND_MS } from './cardTiming.js';

/** True when the OS asks for reduced motion — snap instead of animate. */
function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

/**
 * Front→back expand: measured height so the paper grows as a continuum.
 * Prefer `show={revealed}` (always in tree) over `{revealed && <RevealBlock>}`
 * so open/close can animate. Mount-only (default show) still expands from 0.
 */
export default function RevealBlock({ children, style, className = '', show = true, flat = false }) {
  const innerRef = useRef(null);
  const [height, setHeight] = useState(0);
  const [open, setOpen] = useState(false);
  // Stay mounted through the close animation so height can ease to 0.
  const [mounted, setMounted] = useState(() => !!show);
  const closeTimerRef = useRef(null);
  // Once open has painted, ResizeObserver may adjust for font/async reflow.
  const openedRef = useRef(false);

  useLayoutEffect(() => {
    if (show) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setMounted(true);
    }
  }, [show]);

  useLayoutEffect(() => {
    if (!mounted) return undefined;
    const el = innerRef.current;
    if (!el) return undefined;

    if (!show) {
      openedRef.current = false;
      setOpen(false);
      setHeight(0);
      if (prefersReducedMotion()) {
        setMounted(false);
        return undefined;
      }
      closeTimerRef.current = setTimeout(() => {
        setMounted(false);
        closeTimerRef.current = null;
      }, CARD_REVEAL_EXPAND_MS);
      return () => {
        if (closeTimerRef.current) {
          clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
      };
    }

    if (prefersReducedMotion()) {
      openedRef.current = true;
      setHeight(el.scrollHeight);
      setOpen(true);
      return undefined;
    }

    // Paint closed first, then expand — double rAF so the browser commits height:0.
    openedRef.current = false;
    setOpen(false);
    setHeight(0);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      const target = el.scrollHeight;
      void el.getBoundingClientRect();
      raf2 = requestAnimationFrame(() => {
        openedRef.current = true;
        setHeight(target);
        setOpen(true);
      });
    });

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const node = innerRef.current;
          if (!node || !openedRef.current) return;
          setHeight(node.scrollHeight);
        })
      : null;
    if (ro) ro.observe(el);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      ro?.disconnect();
    };
  }, [mounted, show]);

  // `flat`: the pinned phone dock must never animate or re-measure (a height that
  // regrows from 0 made Continue bounce). Show/hide instantly, no shell.
  if (flat) return show ? <div className={className || undefined} style={style}>{children}</div> : null;
  if (!mounted) return null;

  return (
    <div
      className={`mn-reveal-shell${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
      style={{ height, ...style }}
    >
      <div ref={innerRef} className="mn-reveal-shell-inner">
        <div className={open ? 'mn-slip-down' : undefined}>
          {children}
        </div>
      </div>
    </div>
  );
}
