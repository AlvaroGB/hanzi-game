export function chineseTargetLength(hanzi) {
  return [...String(hanzi || '').trim()].length;
}

export function chineseTargetLengthLabel(hanzi) {
  const count = chineseTargetLength(hanzi);
  const noun = count === 1 ? 'character' : 'characters';
  return `Chinese target: ${count} ${noun}`;
}
