// Guarded reload for a new service worker (see public/sw.js). A tab reloads
// right away only when it is idle (Today/Home, landing). A tab in a sitting
// (drill, results, session complete, sentence audio, any non-Today screen)
// keeps running on the old version; the reload is deferred and applied when
// the app comes back to idle Today. One stale page is fine, a lost sitting is
// not. UI-only: never reads or writes saves or progress keys.
export function createReloadGuard(reload) {
  let idle = true; // landing and pre-mount trainer count as idle
  let pending = false;
  let done = false;
  const fire = () => { if (!done) { done = true; reload(); } };
  return {
    onControllerChange() { if (idle) fire(); else pending = true; },
    setIdle(next) {
      idle = !!next;
      if (idle && pending) { pending = false; fire(); }
    },
    isPending: () => pending,
  };
}

export const swReloadGuard = createReloadGuard(() => {
  if (typeof window !== 'undefined') window.location.reload();
});
