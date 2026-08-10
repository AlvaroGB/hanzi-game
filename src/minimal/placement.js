// Higher-HSK placement is a curriculum guide, never evidence. Its result can
// schedule a gentle prerequisite bridge, but it never writes SRS or knowledge.

export function placementSpec(focusLevel) {
  if (Number(focusLevel) === 2) return [{ level: 1, count: 12 }];
  if (Number(focusLevel) === 3) return [{ level: 1, count: 6 }, { level: 2, count: 6 }];
  return [];
}

export function placementOutcome(correct) {
  const score = Math.max(0, Math.min(12, Number(correct) || 0));
  if (score >= 9) return { kind: 'normal', bridgePaths: 0, recheck: false };
  if (score >= 6) return { kind: 'short-bridge', bridgePaths: 7, recheck: false };
  return { kind: 'strong-bridge', bridgePaths: 10, recheck: true };
}

// Deterministic sampling keeps a resumed check stable without storing answers.
export function buildPlacementCheck(vocab, focusLevel, seed = 0) {
  const source = Array.isArray(vocab) ? vocab : [];
  const selected = [];
  for (const { level, count } of placementSpec(focusLevel)) {
    const band = source.filter((word) => word.hsk === level && word.english);
    for (let index = 0; index < Math.min(count, band.length); index += 1) {
      selected.push(band[(Math.abs(seed) + index * 17 + level * 29) % band.length]);
    }
  }
  return selected;
}

export function placementRecord({ focusLevel, correct, now = Date.now() }) {
  const outcome = placementOutcome(correct);
  return {
    focusLevel: Number(focusLevel),
    correct: Math.max(0, Math.min(12, Number(correct) || 0)),
    completedAt: now,
    ...outcome,
  };
}
