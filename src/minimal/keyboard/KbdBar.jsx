// Desktop shortcut strip — one quiet pill under drill actions.
// Always use this (or `className="mn-caption mn-kbd-bar"`) for key hints.
// Never invent loose caption shortcut text or bake digits into CTA labels.

export default function KbdBar({ children }) {
  return (
    <div className="mn-caption mn-kbd-bar">
      {children}
    </div>
  );
}
