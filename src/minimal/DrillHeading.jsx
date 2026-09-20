// Shared drill header. In Study it portals into `#mn-drill-head-slot` at the
// top of the paper card so name + instruction never jump. Standalone surfaces
// render the same chrome inline when no slot exists.
import { createPortal } from 'react-dom';

export default function DrillHeading({ label, color, note }) {
  const body = (
    <div className="mn-drill-head" style={{ '--mn-head-tint': color || 'var(--mn-tint)' }}>
      <div className="mn-drill-head-name">{label}</div>
      {note ? <div className="mn-drill-head-note">{note}</div> : null}
    </div>
  );
  if (typeof document === 'undefined') return body;
  const slot = document.getElementById('mn-drill-head-slot');
  if (slot) return createPortal(body, slot);
  return body;
}
