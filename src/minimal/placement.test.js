import { describe, expect, it } from 'vitest';
import { buildPlacementCheck, placementOutcome, placementSpec } from './placement.js';

describe('higher-HSK placement policy', () => {
  it('uses the agreed prerequisite split without treating it as study evidence', () => {
    expect(placementSpec(2)).toEqual([{ level: 1, count: 12 }]);
    expect(placementSpec(3)).toEqual([{ level: 1, count: 6 }, { level: 2, count: 6 }]);
  });

  it('maps scores to normal, short bridge, and stronger bridge paths', () => {
    expect(placementOutcome(9)).toMatchObject({ kind: 'normal', bridgePaths: 0 });
    expect(placementOutcome(6)).toMatchObject({ kind: 'short-bridge', bridgePaths: 7 });
    expect(placementOutcome(5)).toMatchObject({ kind: 'strong-bridge', bridgePaths: 10, recheck: true });
  });

  it('creates a deterministic, unscored prerequisite sample', () => {
    const vocab = Array.from({ length: 12 }, (_, index) => ({ id: `h1-${index}`, english: 'x', hsk: 1 }))
      .concat(Array.from({ length: 6 }, (_, index) => ({ id: `h2-${index}`, english: 'x', hsk: 2 })));
    expect(buildPlacementCheck(vocab, 3, 7)).toHaveLength(12);
    expect(buildPlacementCheck(vocab, 3, 7).map((word) => word.hsk)).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
  });
});
