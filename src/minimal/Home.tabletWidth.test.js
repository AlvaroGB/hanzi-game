/* @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import './__testReactGlobal.js';
import { isTabletWidth } from './Home.jsx';

const orig = window.innerWidth;
afterEach(() => { window.innerWidth = orig; });

describe('isTabletWidth', () => {
  it.each([[390, false], [699, false], [700, true], [820, true], [899, true], [900, false], [1440, false]])(
    '%ipx → %s', (w, want) => { window.innerWidth = w; expect(isTabletWidth()).toBe(want); },
  );
});
