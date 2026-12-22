/** True when an example sentence only repeats the word (e.g. 不客气！ for 不客气). */
export function isWordOnlyExample(zh, hanzi) {
  if (!zh || !hanzi) return false;
  let n = 0;
  for (const ch of String(zh)) if (/\p{Script=Han}/u.test(ch)) n += 1;
  return n <= hanzi.length && String(zh).includes(hanzi);
}
