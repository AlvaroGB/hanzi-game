// Whole-phrase inventory for the Numbers & time drill (public/audio/tts/<text>.mp3).
// Mirrors EXACTLY the Chinese strings src/utils/numberDictation.js generates:
// numbers via numberToHanzi (二), times with 两点 for hour 2, dates with 二月二号,
// prices with 两块/两毛 for a quantity of 2. Ordered by tier so the baker can
// stop at a size budget: earlier tiers are the most commonly heard.
import { numberToHanzi } from '../utils/numberDictation.js';

export const NUMBER_PHRASE_VOICE = '33g9t0jl'; // Xia — same voice as the number pieces
export const NUMBER_PHRASE_DIR = 'tts';

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const qty = (n) => (n === 2 ? '两' : numberToHanzi(n));

export function numberPhraseTiers() {
  const hours = range(1, 12);
  const numbers = range(1, 100).map(numberToHanzi);
  const yuan = range(1, 99).map((n) => `${qty(n)}块`);
  const timeBasic = hours.flatMap((h) => [`${qty(h)}点`, `${qty(h)}点半`]);
  const dates = range(1, 12).flatMap((m) => range(1, 28).map((d) => `${numberToHanzi(m)}月${numberToHanzi(d)}号`));
  const timeMinutes = hours.flatMap((h) => range(1, 59).map((m) => `${qty(h)}点${m < 10 ? '零' : ''}${numberToHanzi(m)}分`));
  const jiao = range(1, 99).flatMap((n) => range(1, 9).map((j) => `${qty(n)}块${qty(j)}毛`));
  return [
    { name: 'numbers 1–100', phrases: numbers },
    { name: 'prices X块', phrases: yuan },
    { name: 'times o’clock/half', phrases: timeBasic },
    { name: 'dates', phrases: dates },
    { name: 'times with minutes', phrases: timeMinutes },
    { name: 'prices X块Y毛', phrases: jiao },
  ];
}
