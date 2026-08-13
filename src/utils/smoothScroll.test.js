import { describe, expect, it } from 'vitest';
import { scrollTopToCenter } from './smoothScroll.js';

describe('scrollTopToCenter', () => {
  it('moves the scroller so the element’s midpoint matches the view midpoint', () => {
    // Element sits 200px below the view center → scroll down 200.
    expect(scrollTopToCenter({
      elTop: 400, elHeight: 80, viewTop: 0, viewHeight: 400, currentScroll: 0,
    })).toBe(240);
  });

  it('scrolls up when the line is below the fold the other way', () => {
    expect(scrollTopToCenter({
      elTop: 20, elHeight: 40, viewTop: 0, viewHeight: 400, currentScroll: 80,
    })).toBe(-80);
  });
});
