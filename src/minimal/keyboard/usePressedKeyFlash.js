import { useCallback, useEffect, useRef, useState } from 'react';

/** Brief (~140 ms) press id for lighting `<Kbd active>` chips in a KbdBar. */
export function usePressedKeyFlash() {
  const [pressedKey, setPressedKey] = useState(null);
  const timer = useRef(null);
  const flashKey = useCallback((id) => {
    setPressedKey(id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPressedKey(null), 140);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { pressedKey, flashKey };
}
