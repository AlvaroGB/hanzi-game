// Smooth scroll a node into the vertical center of its nearest scroller.
// Tales (and other .mn-scroll pages) do not use window scroll.

export function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

export function nearestScrollParent(el) {
  let node = el?.parentElement;
  while (node && node !== document.body) {
    const style = typeof window !== 'undefined' ? window.getComputedStyle(node) : null;
    const oy = style?.overflowY || '';
    if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && node.scrollHeight > node.clientHeight + 2) {
      return node;
    }
    node = node.parentElement;
  }
  return document.scrollingElement || document.documentElement;
}

export function scrollTopToCenter({ elTop, elHeight, viewTop, viewHeight, currentScroll }) {
  const elCenter = elTop + elHeight / 2;
  const viewCenter = viewTop + viewHeight / 2;
  return currentScroll + (elCenter - viewCenter);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

/**
 * Ease the scroller so `el` sits in the middle. ~0.6s cubic, cancelled if a
 * newer call starts (Play-all advancing lines).
 */
export function smoothScrollToCenter(el, { duration = 640 } = {}) {
  if (!el) return () => {};
  const scroller = nearestScrollParent(el);
  if (!scroller) return () => {};

  if (prefersReducedMotion() || duration <= 0) {
    el.scrollIntoView({ block: 'center', behavior: 'auto' });
    return () => {};
  }

  const scrollerIsWindow = scroller === document.scrollingElement
    || scroller === document.documentElement
    || scroller === document.body;
  const view = scrollerIsWindow
    ? { top: 0, height: window.innerHeight }
    : scroller.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  const start = scrollerIsWindow ? (window.scrollY || scroller.scrollTop) : scroller.scrollTop;
  const raw = scrollTopToCenter({
    elTop: box.top,
    elHeight: box.height,
    viewTop: view.top,
    viewHeight: view.height,
    currentScroll: start,
  });
  const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  const target = Math.max(0, Math.min(max, raw));
  if (Math.abs(target - start) < 6) return () => {};

  let raf = 0;
  let cancelled = false;
  const t0 = performance.now();
  const tick = (now) => {
    if (cancelled) return;
    const p = Math.min(1, (now - t0) / duration);
    const y = start + (target - start) * easeInOutCubic(p);
    if (scrollerIsWindow) scroller.scrollTop = y;
    else scroller.scrollTop = y;
    if (p < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    if (raf) cancelAnimationFrame(raf);
  };
}
