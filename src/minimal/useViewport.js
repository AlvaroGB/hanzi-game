import { useEffect, useState } from 'react';

// Minimal viewport hook — observes window.matchMedia so we don't
// re-render on every resize, only at the breakpoint crossing.
const DESKTOP_QUERY = '(min-width: 900px)';

export function useViewport() {
  // Defensive: SSR has no window, and jsdom (unit tests) has no matchMedia. In
  // either case default to mobile (false) rather than throw.
  const get = () =>
    typeof window === 'undefined' || typeof window.matchMedia !== 'function'
      ? false
      : window.matchMedia(DESKTOP_QUERY).matches;
  const [isDesktop, setIsDesktop] = useState(get);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(DESKTOP_QUERY);
    const onChange = (e) => setIsDesktop(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);

  return { isDesktop };
}
