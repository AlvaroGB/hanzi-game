import { useEffect, useState } from 'react';

// Minimal viewport hook — observes window.matchMedia so we don't
// re-render on every resize, only at the breakpoint crossing.
const DESKTOP_QUERY = '(min-width: 900px)';
const LANDSCAPE_QUERY = '(orientation: landscape)';
// Mouse / trackpad / hardware-keyboard devices (iPad + Magic Keyboard, small
// laptop windows). Phones with only touch never match.
const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

function mqMatches(query) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(query).matches;
}

function subscribeMq(query, onChange) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(query);
  const handler = (e) => onChange(e.matches);
  if (mq.addEventListener) mq.addEventListener('change', handler);
  else mq.addListener(handler);
  return () => {
    if (mq.removeEventListener) mq.removeEventListener('change', handler);
    else mq.removeListener(handler);
  };
}

export function useViewport() {
  // Defensive: SSR / jsdom lack matchMedia — default to phone portrait.
  const [isDesktop, setIsDesktop] = useState(() => mqMatches(DESKTOP_QUERY));
  const [isLandscape, setIsLandscape] = useState(() => mqMatches(LANDSCAPE_QUERY));

  useEffect(() => subscribeMq(DESKTOP_QUERY, setIsDesktop), []);
  useEffect(() => subscribeMq(LANDSCAPE_QUERY, setIsLandscape), []);

  return { isDesktop, isLandscape };
}

/**
 * True when keyboard shortcuts should be live: the desktop layout, OR a
 * fine-pointer device at any width (tablet portrait, narrowed browser window).
 * Layout-only decisions (hints, sizes) should keep using `isDesktop`.
 */
export function useKeyboardShortcuts(isDesktop = false) {
  const [fine, setFine] = useState(() => mqMatches(FINE_POINTER_QUERY));
  useEffect(() => subscribeMq(FINE_POINTER_QUERY, setFine), []);
  return !!isDesktop || fine;
}
