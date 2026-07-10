import { useEffect, useRef } from 'react';
import { isTextTarget, isModifierChord, isActivatable, isKeyboardFocused } from './shortcuts.js';

// ============================================================
// useGlobalKeys — the ONE app-shell keyboard handler
// ------------------------------------------------------------
// Mounted once in MinimalApp. Owns the bare-key global shortcuts:
//   1–9   jump to the Nth visible nav tab (tabs, in order)
//   /     search the current screen, else open Quick find
//   ,     open Settings
//   ?     open the shortcuts overlay
//   Esc   the app-shell rung of the Esc ladder (non-Home tab → Home)
//
// It deliberately does NOT handle ⌘K (left to its own tiny effect) and NEVER
// touches ⌘/Ctrl/Alt chords, so it can't double-handle the command palette or
// browser/OS shortcuts.
//
// PRECEDENCE (encoded explicitly, top to bottom):
//   1. not `enabled` (mobile / onboarding)        → do nothing
//   2. `suspended` (a session or ANY modal open)  → STAND DOWN entirely, so the
//        drill runner and open dialogs keep sole ownership of the keyboard and
//        the Esc ladder never double-fires (dialogs close themselves; Study /
//        Bloom exit themselves).
//   3. a text field / contentEditable is focused  → leave every key alone
//        (Tea House chat, Library search, the palette input, …)
//   4. a ⌘/Ctrl/Alt chord                          → bail (Shift is allowed, `?`
//        needs it)
//   5. otherwise handle the bare-key shortcut.
//
// All callbacks are read through a ref so the single window listener never
// re-subscribes as app state changes (refs-through-effect idiom).
// ============================================================
export function useGlobalKeys({
  enabled = true,
  suspended = false,
  tabs = [],          // visible nav tab keys, in order (index 0 → key '1')
  activeTab,
  onSelectTab,        // (tabKey) => void
  onSearch,           // () => void   — '/'
  onOpenSettings,     // () => void   — ','
  onShowShortcuts,    // () => void   — '?'
  onEscape,           // () => void   — app-shell Esc (non-Home tab → Home)
  onSpace,            // () => void   — Space's context action (e.g. Home → Smart Mix)
}) {
  // Latest inputs, refreshed after every render so the single window listener
  // (subscribed once per `enabled` change) always reads current state without
  // re-binding — the codebase's refs-through-effect idiom.
  const ref = useRef({});
  useEffect(() => { ref.current = { suspended, tabs, activeTab, onSelectTab, onSearch, onOpenSettings, onShowShortcuts, onEscape, onSpace }; });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      const s = ref.current;
      if (s.suspended) return;              // (2) session / modal owns the keyboard
      if (isTextTarget(e.target)) return;   // (3) typing
      if (isModifierChord(e)) return;       // (4) never hijack chords

      const active = typeof document !== 'undefined' ? document.activeElement : null;

      // Space — kill the browser's default page/scroll-container scroll anywhere
      // in the app shell. Two carve-outs so we never break real input:
      //   • an editable field is focused → a space is a typed character
      //     (Tea House chat, the search box, the writing-drill input).
      //   • a button/link/role-widget is KEYBOARD-focused (:focus-visible) →
      //     Space must still activate it. Focus merely lingering from a mouse
      //     click does NOT count — otherwise one tap on a nav button leaves
      //     Space dead (it re-activates the stale button) until the user
      //     happens to click elsewhere. preventDefault on keydown also stops
      //     that stale button from being re-activated on keyup.
      // We don't gate on e.repeat: holding Space should keep the page from
      // scrolling, not scroll after the first tap. Drill reveal/continue lives in
      // Study.jsx behind its own window listener and runs while this hook is
      // suspended, so the two never fight over Space.
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (isTextTarget(active)) return;
        if (isActivatable(active) && isKeyboardFocused(active)) return;
        e.preventDefault();
        // Context action for a bare Space, if the screen defines one (Today →
        // start Smart Mix). Guarded by the same suspended/text/activatable gates
        // above, so it never fires under a modal, mid-session, or while typing.
        // Absent a handler, the preventDefault alone just kills the page scroll.
        s.onSpace?.();
        return;
      }

      if (e.repeat) return;                 // one action per physical tap

      const k = e.key;

      // ? — shortcuts overlay
      if (k === '?') { e.preventDefault(); s.onShowShortcuts?.(); return; }
      // / — search this screen, else Quick find
      if (k === '/') { e.preventDefault(); s.onSearch?.(); return; }
      // , — Settings
      if (k === ',') { e.preventDefault(); s.onOpenSettings?.(); return; }
      // Esc — app-shell rung: leave a non-Home tab for Home
      if (k === 'Escape') { e.preventDefault(); s.onEscape?.(); return; }
      // 1–9 — jump to the Nth visible tab. Never collides with the drill's 1–4
      // because drills run with `suspended` true (this handler is stood down).
      if (k >= '1' && k <= '9') {
        const i = k.charCodeAt(0) - 49; // '1' → 0
        const key = s.tabs[i];
        if (key != null) { e.preventDefault(); if (key !== s.activeTab) s.onSelectTab?.(key); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
