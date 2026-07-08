import { useEffect, useRef } from 'react';
import { isTextTarget, isModifierChord } from './shortcuts.js';

// ============================================================
// useListNav — shared keyboard list navigation
// ------------------------------------------------------------
// One hook for every vertical list in the app (Library, Tales, the Home
// notification log) so they all navigate identically. Handles:
//   • ↑/↓ and j/k        move selection (movement keys may auto-repeat)
//   • Home / End         jump to first / last
//   • Enter              activate the highlighted item (onActivate)
//   • the text-field / contentEditable guard (never steals keys while typing)
//   • the ⌘/Ctrl/Alt chord bail (never hijacks a browser/OS shortcut)
//   • scroll-into-view of the newly-highlighted row
//
// State is owned by the caller (index / setIndex) so the component stays the
// single source of truth for what's selected. `index` may be -1 (nothing
// highlighted yet) — the first movement key then lands on item 0. Reads its
// inputs through a ref so the window listener never needs to re-subscribe as
// the list or selection changes (the codebase's refs-through-effect idiom).
//
// Params:
//   items       array being navigated (order === visual order)
//   index       current highlighted index (-1 = none)
//   setIndex    (nextIndex) => void
//   enabled     bind the listener only when true (e.g. desktop, no overlay)
//   onActivate  (item, index) => void  — fired on Enter (optional)
//   getRowEl    (item, index) => Element|null  — for scroll-into-view (optional)
// ============================================================
export function useListNav({ items, index, setIndex, enabled = true, onActivate, getRowEl }) {
  // Latest inputs, refreshed after every render so the single window listener
  // (subscribed once per `enabled` change) always reads current state without
  // re-binding — the codebase's refs-through-effect idiom.
  const ref = useRef({});
  useEffect(() => { ref.current = { items, index, setIndex, onActivate, getRowEl }; });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      const { items, index, setIndex, onActivate, getRowEl } = ref.current;
      if (!items || items.length === 0) return;
      if (isTextTarget(e.target)) return;   // typing — leave keys alone
      if (isModifierChord(e)) return;       // never hijack ⌘/Ctrl/Alt chords

      const k = e.key;
      const isDown = k === 'ArrowDown' || k === 'j';
      const isUp = k === 'ArrowUp' || k === 'k';
      const isHome = k === 'Home';
      const isEnd = k === 'End';
      const isActivate = k === 'Enter';
      if (!isDown && !isUp && !isHome && !isEnd && !isActivate) return;

      const hasSel = index != null && index >= 0 && index < items.length;
      const cur = hasSel ? index : -1;

      if (isActivate) {
        if (!hasSel) return;               // nothing highlighted → let it be
        if (e.repeat) { e.preventDefault(); return; } // one activation per press
        // Don't hijack Enter when a real control is tab-focused — let the
        // browser activate THAT (a button/link the user deliberately reached),
        // not our synthetic list selection.
        const ae = typeof document !== 'undefined' ? document.activeElement : null;
        if (ae && ae !== document.body && (ae.tagName === 'BUTTON' || ae.tagName === 'A')) return;
        e.preventDefault();
        onActivate?.(items[cur], cur);
        return;
      }

      let next;
      if (!hasSel) next = 0;               // first movement key selects the top
      else if (isDown) next = Math.min(items.length - 1, cur + 1);
      else if (isUp) next = Math.max(0, cur - 1);
      else if (isHome) next = 0;
      else next = items.length - 1;        // End

      e.preventDefault();
      if (next !== cur) setIndex?.(next);

      if (getRowEl) {
        const target = next;
        requestAnimationFrame(() => {
          const el = getRowEl(ref.current.items[target], target);
          el?.scrollIntoView?.({ block: 'nearest' });
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
