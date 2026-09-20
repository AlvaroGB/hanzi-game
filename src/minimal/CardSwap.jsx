// Shared leave → hold → enter card handoff (Study + Tone Gym).
// CSS `.mn-card-leave` / `.mn-card-swap` durations MUST match cardTiming.js.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CARD_LEAVE_MS, CARD_HOLD_MS, CARD_ENTER_MS } from './cardTiming.js';
import { playUiSfx } from './uiSfx.js';

function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

/**
 * Leave the outgoing card, breathe, then enter the new one.
 * Parent keeps painting `displayKey` through leave; we commit `displayKey` to
 * `swapKey` in the SAME turn as the enter phase so crest, heading, and body
 * swap together (no one-frame of the previous card at full opacity).
 * Inner node is keyed by displayKey so the enter animation always starts from
 * `from`, not a recycled node that already sat at rest.
 */
export default function CardSwap({
  swapKey, displayKey, onCommitDisplay, onPhaseChange,
  className = '', style, children,
}) {
  const reduced = prefersReducedMotion();
  const [phase, setPhaseState] = useState('idle');
  const phaseRef = useRef(phase);
  const latestKeyRef = useRef(swapKey);
  const leaveTimer = useRef(null);
  const holdTimer = useRef(null);
  const enterTimer = useRef(null);
  const onCommitRef = useRef(onCommitDisplay);
  const onPhaseRef = useRef(onPhaseChange);
  onCommitRef.current = onCommitDisplay;
  onPhaseRef.current = onPhaseChange;
  latestKeyRef.current = swapKey;

  const setPhase = (p) => {
    phaseRef.current = p;
    setPhaseState(p);
    onPhaseRef.current?.(p);
  };

  const clearAll = () => {
    clearTimeout(leaveTimer.current);
    clearTimeout(holdTimer.current);
    clearTimeout(enterTimer.current);
  };

  useLayoutEffect(() => {
    if (reduced) {
      if (swapKey !== displayKey) {
        clearAll();
        onCommitRef.current?.(swapKey);
        setPhase('idle');
      }
      return undefined;
    }

    // Parent caught up after hold — mount the new body with the enter animation.
    if (swapKey === displayKey) {
      if (phaseRef.current === 'hold') {
        setPhase('enter');
        playUiSfx('card_enter');
        enterTimer.current = setTimeout(() => setPhase('idle'), CARD_ENTER_MS);
      }
      return undefined;
    }

    if (phaseRef.current === 'leave' || phaseRef.current === 'hold') {
      return undefined;
    }

    setPhase('leave');
    playUiSfx('card_leave');
    clearAll();
    leaveTimer.current = setTimeout(() => {
      setPhase('hold');
      holdTimer.current = setTimeout(() => {
        onCommitRef.current?.(latestKeyRef.current);
      }, CARD_HOLD_MS);
    }, CARD_LEAVE_MS);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapKey, displayKey, reduced]);

  useEffect(() => () => clearAll(), []);

  const leaving = phase === 'leave';
  const holding = phase === 'hold';
  const entering = phase === 'enter';
  const anim = leaving ? 'mn-card-leave' : entering ? 'mn-card-swap' : '';
  const inert = leaving || holding;

  return (
    <div
      className={className}
      style={inert ? { ...style, pointerEvents: 'none' } : style}
      data-card-phase={phase}
      aria-hidden={holding ? true : undefined}
    >
      <div
        key={displayKey}
        className={anim}
        style={holding ? { opacity: 0, visibility: 'hidden' } : undefined}
      >
        {children}
      </div>
    </div>
  );
}
