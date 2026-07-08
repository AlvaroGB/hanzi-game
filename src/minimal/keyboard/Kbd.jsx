// A single small keycap chip, shared by the CommandPalette footer and the
// ShortcutsOverlay so both render keys identically. Extracted from
// CommandPalette.jsx (its original home) to avoid drift.
export default function Kbd({ children }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 18, height: 18, padding: '0 5px', marginRight: 4,
      borderRadius: 4,
      background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
      fontFamily: 'var(--mn-font-mono)', fontSize: 11,
      color: 'var(--mn-text-2)',
    }}>{children}</kbd>
  );
}
