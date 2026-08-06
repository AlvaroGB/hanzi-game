// Hint-bar / overlay keycap. Shared by Study, Sentence Discovery, CommandPalette,
// and ShortcutsOverlay so every surface paints keys the same way.
// `active` = mid-press flash (runner tracks ~140 ms) — dips + tints the cap.

const KBD_REDUCED_MOTION = typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

export default function Kbd({ children, active = false }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 20, height: 20, padding: '0 5px', marginRight: 4,
      borderRadius: 4,
      // 14%: caps sit ON the tinted `.mn-kbd-bar` strip; at 10% they smudge into it.
      background: active
        ? 'color-mix(in oklab, var(--mn-tint) 42%, transparent)'
        : 'color-mix(in oklab, var(--mn-text) 14%, transparent)',
      // Caps spell words ("Space", "Backspace") — keep at/above the 12px floor.
      fontFamily: 'var(--mn-font-mono)', fontSize: 12,
      color: active ? 'var(--mn-text)' : 'var(--mn-text-2)',
      transform: active && !KBD_REDUCED_MOTION ? 'scale(0.9)' : 'scale(1)',
      transition: KBD_REDUCED_MOTION
        ? 'background 120ms ease, color 120ms ease'
        : 'transform 140ms cubic-bezier(.2, 1.7, .5, 1), background 140ms ease, color 140ms ease',
      willChange: 'transform',
    }}>{children}</kbd>
  );
}
