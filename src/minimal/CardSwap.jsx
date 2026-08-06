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
 * Slide outgoing children left + fade, breathe, then slide in the committed card
 * from the right. Parent keeps painting `displayKey` content through leave; on
 * commit, parent advances displayKey to swapKey so enter animates the new body.
 */
export default function CardSwap({
  swapKey, displayKey, onCommitDisplay, onPhaseChange,
  className = '', style, children,
}) {
  const reduced = prefersReducedMotion();
  const [phase, setPhaseState] = useState('idle'); // 'idle' | 'leave' | 'hold' | 'enter'
  const phaseRef = useRef(phase);
  const latestKeyRef = useRef(swapKey);
  const leaveTimer = useRef(null);
  const holdTimer = useRef(null);
  const enterTimer = useRef(null);
  const raf1 = useRef(0);
  const raf2 = useRef(0);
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
    if (raf1.current) cancelAnimationFrame(raf1.current);
    if (raf2.current) cancelAnimationFrame(raf2.current);
    raf1.current = 0;
    raf2.current = 0;
  };

  useLayoutEffect(() => {
    if (swapKey === displayKey) return undefined;

    if (reduced) {
      clearAll();
      onCommitRef.current?.(swapKey);
      setPhase('idle');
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
        raf1.current = requestAnimationFrame(() => {
          raf2.current = requestAnimationFrame(() => {
            setPhase('enter');
            playUiSfx('card_enter');
            enterTimer.current = setTimeout(() => setPhase('idle'), CARD_ENTER_MS);
          });
        });
      }, CARD_HOLD_MS);
    }, CARD_LEAVE_MS);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapKey, displayKey, reduced]);

  useEffect(() => () => clearAll(), []);

  const hide = phase === 'hold';
  const anim = phase === 'leave' ? 'mn-card-leave' : phase === 'enter' ? 'mn-card-swap' : '';
  const inert = phase === 'leave' || phase === 'hold';

  return (
    <div
      className={hide ? className : `${className} ${anim}`.trim()}
      style={hide
        ? { ...style, pointerEvents: 'none', opacity: 0, visibility: 'hidden' }
        : inert ? { ...style, pointerEvents: 'none' } : style}
      data-card-phase={phase}
      aria-hidden={hide ? true : undefined}
    >
      {hide ? null : children}
    </div>
  );
}
