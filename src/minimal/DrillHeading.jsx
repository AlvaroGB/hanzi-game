// Shared drill header. In Study, cards register label+note via context and
// return null — the runner paints them in a fixed slot at the top of the card
// (useLayoutEffect, before paint). Standalone surfaces render the same chrome
// inline. Never portal with getElementById: during CardSwap the old slot can
// still be in the document and steal the new heading for a frame.
import { createContext, useContext, useLayoutEffect, useMemo } from 'react';

export const DrillHeadContext = createContext({ inStudy: false, setHead: () => {} });

export function StudyDrillHeadProvider({ setHead, children }) {
  const value = useMemo(() => ({ inStudy: true, setHead }), [setHead]);
  return (
    <DrillHeadContext.Provider value={value}>
      {children}
    </DrillHeadContext.Provider>
  );
}

export function DrillHeadChrome({ label, color, note }) {
  if (!label && !note) return null;
  return (
    <div className="mn-drill-head" style={{ '--mn-head-tint': color || 'var(--mn-tint)' }}>
      {label ? <div className="mn-drill-head-name">{label}</div> : null}
      {note ? <div className="mn-drill-head-note">{note}</div> : null}
    </div>
  );
}

export default function DrillHeading({ label, color, note }) {
  const { inStudy, setHead } = useContext(DrillHeadContext);
  useLayoutEffect(() => {
    if (!inStudy) return undefined;
    setHead({ label, color, note });
    return () => setHead(null);
  }, [inStudy, label, color, note, setHead]);
  if (inStudy) return null;
  return <DrillHeadChrome label={label} color={color} note={note} />;
}
