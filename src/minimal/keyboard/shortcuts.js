// ============================================================
// KEYBOARD SHORTCUTS — the single source of truth
// ------------------------------------------------------------
// One registry that BOTH the key handlers (useGlobalKeys / useListNav) and the
// `?` ShortcutsOverlay read from, so the keys that fire and the keys the overlay
// advertises can never drift apart. Grouped by `context`:
//   'global' — app-shell keys handled by useGlobalKeys (desktop only)
//   'list'   — list-navigation keys handled by useListNav
//   'drill'  — the drill runner's own keys (owned by Study.jsx). These are
//              STATIC documentation entries only — Study.jsx implements them; we
//              just describe them so the overlay can show the full picture.
//
// Each entry: { id, keys: string[], label, context, dynamic? }.
//   keys    — display tokens (e.g. '⌘', 'K', '↑', 'Esc'), rendered as <Kbd>.
//   dynamic — a hint the overlay uses to enrich a row at render time (e.g. the
//             live tab→number mapping, which depends on which tabs are visible).
// ============================================================

export const SHORTCUTS = [
  // ── Global (app shell) ────────────────────────────────────────────────────
  { id: 'palette',   keys: ['⌘', 'K'], label: 'Quick find — jump anywhere or search words', context: 'global' },
  { id: 'home-study', keys: ['Space'], label: 'On Today: start Smart Mix (review due meanings)', context: 'global' },
  { id: 'tabs',      keys: ['1', '–', '9'], label: 'Jump to a section', context: 'global', dynamic: 'tabs' },
  { id: 'search',    keys: ['/'], label: 'Search this screen (or open Quick find)', context: 'global' },
  { id: 'settings',  keys: [','], label: 'Open Settings', context: 'global' },
  { id: 'shortcuts', keys: ['?'], label: 'Show this shortcuts list', context: 'global' },
  { id: 'escape',    keys: ['Esc'], label: 'Close a dialog · exit a session · back to Today', context: 'global' },

  // ── In a list ─────────────────────────────────────────────────────────────
  { id: 'list-move',    keys: ['↑', '↓'], label: 'Move between items', context: 'list' },
  { id: 'list-movejk',  keys: ['j', 'k'], label: 'Move down / up', context: 'list' },
  { id: 'list-ends',    keys: ['Home', 'End'], label: 'Jump to first / last', context: 'list' },
  { id: 'list-open',    keys: ['↵'], label: 'Open the highlighted item', context: 'list' },

  // ── In a drill (owned by Study.jsx — documented here for the overlay) ──────
  // `row: 'audio'` groups the four playback keys into the overlay's top row,
  // behind a speaker icon; everything else falls to the row below it.
  { id: 'drill-word',      keys: ['Q'], label: 'word', context: 'drill', row: 'audio' },
  { id: 'drill-slow-word', keys: ['W'], label: 'slow word', context: 'drill', row: 'audio' },
  { id: 'drill-sentence',  keys: ['E'], label: 'sentence', context: 'drill', row: 'audio' },
  { id: 'drill-slow-sent', keys: ['R'], label: 'slow sentence', context: 'drill', row: 'audio' },
  { id: 'drill-reveal',    keys: ['Space'], label: 'reveal · continue', context: 'drill' },
  { id: 'drill-rate',      keys: ['1', '2', '3', '4'], label: 'rate', context: 'drill' },
  { id: 'drill-exit',      keys: ['Esc'], label: 'exit', context: 'drill' },
];

// The three groups the overlay renders, in order, with their human headings.
export const SHORTCUT_GROUPS = [
  { context: 'global', title: 'Anywhere' },
  { context: 'list',   title: 'In a list' },
  { context: 'drill',  title: 'In a drill' },
];

// Shared "is a text field the current target?" guard. Used by every keyboard
// handler so a shortcut never fires while the user is typing into an input,
// textarea, native <select>, or a contentEditable region (Tea House chat, etc.).
export function isTextTarget(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
}

// Bail on any command/OS chord (⌘/Ctrl/Alt). Shift is intentionally allowed —
// it's needed to type `?` (Shift+/) and never on its own hijacks a shortcut.
export function isModifierChord(e) {
  return !!(e.metaKey || e.ctrlKey || e.altKey);
}

// "Would the browser natively activate this element on Space?" — a focused
// button/link/summary or an ARIA-role widget that acts like one. Used by the
// global Space guard: when focus is on such a control we must NOT preventDefault,
// or Space would stop activating the focused button. (Text fields are handled
// separately by isTextTarget.)
export function isActivatable(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = el.tagName;
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null;
  if (role === 'button' || role === 'link' || role === 'checkbox'
      || role === 'switch' || role === 'radio' || role === 'tab' || role === 'menuitem') return true;
  return false;
}

// Did the user put focus here with the KEYBOARD (Tab/arrows), or is it just
// focus lingering from a mouse click? Browsers keep focus on a button after a
// click, so without this distinction one tap on any nav/menu button leaves the
// shell's Space action dead — Space silently re-activates the stale button
// instead. `:focus-visible` is exactly the browser's own answer to that
// question. If the engine can't evaluate it (old jsdom), err toward TRUE:
// deferring to the focused control is the safe, pre-existing behavior.
export function isKeyboardFocused(el) {
  if (!el || typeof el.matches !== 'function') return false;
  try { return el.matches(':focus-visible'); } catch { return true; }
}
