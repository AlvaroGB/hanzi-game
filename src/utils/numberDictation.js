// ============================================================
// NUMBER / TIME DICTATION — pure generation for the Numbers & time drill
// ============================================================
// Turns an anchor vocab word (a number word, 点, 月/号, 块/毛, 星期, …) into a
// spoken-Chinese dictation item: the learner HEARS `chineseText` (via TTS) and
// types the normalized `expected` answer on a digit keypad. Everything here is
// pure and seedable (pass an rng) so it unit-tests deterministically.
//
// The Study runner owns gating/prereqs (NUMBER_TIME_ANCHORS in Study.jsx); this
// module owns (a) the integer → Chinese-numeral conversion and (b) building one
// item per category, degrading to a plain cardinal number when the anchor's
// richer category (time/date/price/weekday) isn't fully studied yet.
//
// ── Answer normalizations (documented so the card + tests agree) ──
//   number  : the Arabic integer, e.g. 三百四十五 → "345".
//   time    : H:MM, hour un-padded 1–12, minutes zero-padded, e.g. 四点半 → "4:30",
//             十二点零五分 → "12:05", 三点 → "3:00".
//   date    : M/D, month & day un-padded, e.g. 六月九号 → "6/9", 十月八号 → "10/8".
//   price   : yuan"."jiao when jiao present, else bare yuan, e.g. 十二块五毛 → "12.5",
//             五块 → "5".
//   weekday : a single digit 1–6 for 星期一…星期六, and 7 for 星期日, e.g. 星期三 → "3".
// The `display` field is the same string with every digit replaced by ＿ (the
// mask), so the card knows the answer length and which separator keys to show.

// Which anchor vocab id drives which category. Digits are keyed by their bare
// hanzi (their vocab id IS the hanzi); the richer anchors by their meaning id.
// Study.jsx imports this to build NUMBER_TIME_ANCHORS (adding the prereq ids).
export const NUMBER_TIME_DIGITS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

export const NUMBER_TIME_CATEGORY = (() => {
  const map = {};
  for (const d of [...NUMBER_TIME_DIGITS, '零', '百', '千', '万', '两']) map[d] = 'number';
  map['点_oclock'] = 'time';
  map['分_minute'] = 'time';
  map['半'] = 'time';
  map['月'] = 'date';
  map['号_date'] = 'date';
  map['块_mw'] = 'price';
  map['毛_mw'] = 'price';
  map['星期'] = 'weekday';
  map['年'] = 'year';
  map['度_degree'] = 'temperature';
  map['岁'] = 'age';
  return map;
})();

// Minimum viable prerequisites for the drill to produce ANY dictation item: the
// ten core digits 一–十. Every anchor (even a plain-number one) needs these studied
// before a numeral can be read — the richer categories (time/date/price/weekday)
// layer more words on top, owned by Study's NUMBER_TIME_ANCHORS, but a learner who
// has the digits can always be served the plain-number fallback. This is the ONE
// source of truth for "is the Numbers & time drill ready?": the picker's data-gate
// (drills.js `drillReady`) and pickPool's per-word render gate both derive from
// this same digit list, so the picker can never claim ready when generation can't.
export function numberTimeReady(studiedSet) {
  if (!studiedSet) return false;
  return NUMBER_TIME_DIGITS.every((d) => studiedSet.has(d));
}

// The additional words (beyond digits) each rich category needs before it can be
// generated. Mirrored in Study.jsx's prereq gate; kept here so generation can
// defensively fall back to a plain number when they aren't studied.
const CATEGORY_CORE = {
  number: [],
  time: ['点_oclock'],
  date: ['月', '号_date'],
  price: ['块_mw'],
  weekday: ['星期'],
  year: ['年'],
  temperature: ['度_degree'],
  age: ['岁'],
};

const DIGIT_HANZI = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const UNIT_HANZI = ['', '十', '百', '千'];

// Integer → Chinese numeral for 0…99999. Uses 二 throughout (pure counting); the
// 两 form is applied by the item builders where a measure word follows (两点,
// 两块). Handles the 零 infix for internal gaps (305 → 三百零五) and the leading-十
// elision (15 → 十五, not 一十五). Multiples of 万 up to 90000 get a simple 万 form.
export function numberToHanzi(n) {
  n = Math.trunc(n);
  if (n === 0) return '零';
  if (n < 0) return '负' + numberToHanzi(-n);
  if (n < 10000) return under10000(n);
  // Simple 万 support (round tens-of-thousands are the common HSK case).
  const wan = Math.floor(n / 10000);
  const rem = n % 10000;
  let s = (wan < 10000 ? under10000(wan) : String(wan)) + '万';
  if (rem === 0) return s;
  if (rem < 1000) s += '零'; // gap in the thousands place after 万
  return s + under10000(rem);
}

// Chinese reads YEARS digit-by-digit (never as a cardinal): 2024 → 二零二四,
// 1999 → 一九九九, 1949 → 一九四九. Each digit maps through DIGIT_HANZI (0 → 零, 2 → 二,
// never 两). Callers append 年.
export function yearToHanzi(y) {
  return [...String(Math.trunc(y))].map((d) => DIGIT_HANZI[+d]).join('');
}

function under10000(n) {
  const str = String(n);
  const len = str.length;
  let s = '';
  let zeroPending = false;
  for (let i = 0; i < len; i++) {
    const d = +str[i];
    const unit = len - 1 - i; // 千=3, 百=2, 十=1, 个=0
    if (d === 0) {
      zeroPending = true;
    } else {
      if (zeroPending) { s += '零'; zeroPending = false; }
      s += DIGIT_HANZI[d] + UNIT_HANZI[unit];
    }
  }
  // Leading-十 elision: only 10–19 build a leading 一十 (100+ lead with X百).
  if (s.startsWith('一十')) s = s.slice(1);
  return s;
}

// ── item builders ────────────────────────────────────────────────────────────

const randInt = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pad2 = (n) => String(n).padStart(2, '0');
const maskOf = (expected) => expected.replace(/[0-9]/g, '＿');
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const rangeArr = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
// 两 for a standalone 2 before a measure word (两点/两块), else the plain numeral.
const quantityHanzi = (n) => (n === 2 ? '两' : numberToHanzi(n));

// Cardinal-number magnitude scales with the place-value words the learner has
// actually studied — a beginner is never asked to write "4592". Knowing 一–十
// (the drill's baseline) covers 1–99; each of 百 / 千 / 万 unlocks the next band.
// We also guarantee every character of the spoken numeral is a studied word
// (including 零 for internal gaps), regenerating until it is — so the drill only
// ever voices numerals the learner can actually read. Falls back to a plain
// 1–99 number, always expressible with the required digits.
function numberItem(has, rng) {
  const allowed = new Set(NUMBER_TIME_DIGITS); // 一–十 are the drill's prerequisite
  for (const w of ['零', '百', '千', '万']) if (has(w)) allowed.add(w);

  const bands = [[1, 99]]; // 十 alone covers two-digit numbers
  if (has('百')) bands.push([100, 999]);
  if (has('千')) bands.push([1000, 9999]);
  if (has('万')) bands.push([10000, 99999]);

  const inVocab = (n) => [...numberToHanzi(n)].every((c) => allowed.has(c));
  let n = randInt(rng, 1, 99);
  for (let i = 0; i < 12; i++) {
    const [lo, hi] = bands[Math.floor(rng() * bands.length)];
    const cand = randInt(rng, lo, hi);
    if (inVocab(cand)) { n = cand; break; }
  }
  const expected = String(n);
  return { category: 'number', chineseText: numberToHanzi(n), expected, display: maskOf(expected) };
}

function timeItem(has, rng) {
  // 两点 is the idiom for 2 o'clock (never 二点); if 两 isn't studied, skip hour 2
  // rather than voice an unread character — the drill only speaks what's readable.
  const hours = has('两') ? rangeArr(1, 12) : rangeArr(1, 12).filter((n) => n !== 2);
  const h = pick(rng, hours);
  const hourHz = quantityHanzi(h);
  const styles = ['oclock'];
  if (has('半')) styles.push('half');
  if (has('分_minute')) styles.push('minutes');
  const style = pick(rng, styles);
  if (style === 'half') {
    const expected = `${h}:30`;
    return { category: 'time', chineseText: `${hourHz}点半`, expected, display: maskOf(expected) };
  }
  if (style === 'minutes') {
    // Minutes < 10 are spoken with a leading 零 (十二点零五分); if 零 isn't studied,
    // restrict to 10–59 so no unread 零 is voiced. (点/分/半 gate the style itself.)
    const m = randInt(rng, has('零') ? 1 : 10, 59);
    const minHz = m < 10 ? `零${numberToHanzi(m)}` : numberToHanzi(m);
    const expected = `${h}:${pad2(m)}`;
    return { category: 'time', chineseText: `${hourHz}点${minHz}分`, expected, display: maskOf(expected) };
  }
  const expected = `${h}:00`;
  return { category: 'time', chineseText: `${hourHz}点`, expected, display: maskOf(expected) };
}

function dateItem(rng) {
  const month = randInt(rng, 1, 12);
  const day = randInt(rng, 1, 28);
  const expected = `${month}/${day}`;
  return { category: 'date', chineseText: `${numberToHanzi(month)}月${numberToHanzi(day)}号`, expected, display: maskOf(expected) };
}

function priceItem(has, rng) {
  // 两块 / 两毛 are the idiom for a quantity of 2 (never 二块); if 两 isn't studied,
  // skip 2 in both the yuan and jiao slots so no unread character is voiced.
  const quantities = has('两') ? rangeArr(1, 99) : rangeArr(1, 99).filter((n) => n !== 2);
  const yuan = pick(rng, quantities);
  const yuanHz = quantityHanzi(yuan);
  if (has('毛_mw')) {
    const jiaoPool = has('两') ? rangeArr(1, 9) : rangeArr(1, 9).filter((n) => n !== 2);
    const jiao = pick(rng, jiaoPool);
    const expected = `${yuan}.${jiao}`;
    return { category: 'price', chineseText: `${yuanHz}块${quantityHanzi(jiao)}毛`, expected, display: maskOf(expected) };
  }
  const expected = `${yuan}`;
  return { category: 'price', chineseText: `${yuanHz}块`, expected, display: maskOf(expected) };
}

function weekdayItem(has, rng) {
  // 星期日 (day 7) uses 日; if 日 isn't studied, restrict to 1–6 so the drill never
  // voices an unread character. 星期天 is a synonym but 日 is the drill's form.
  const day = randInt(rng, 1, has('日') ? 7 : 6);
  const chineseText = day === 7 ? '星期日' : `星期${numberToHanzi(day)}`;
  const expected = String(day);
  return { category: 'weekday', chineseText, expected, display: maskOf(expected) };
}

// A calendar year, read digit-by-digit + 年 (二零二四年). Digits 1–9 are the drill's
// prerequisite, so the only character that can leak is 零 (the 0 digit) — if 零 isn't
// studied, restrict to years with no 0 digit (there are always some in the band, e.g.
// 1999), regenerating until valid, matching numberItem's studied-only guarantee. 年 is
// the anchor prereq so it's always studied here.
function yearItem(has, rng) {
  const inVocab = (y) => has('零') || !String(y).includes('0');
  let y = 1999; // safe fallback: no 0 digit, inside the band
  for (let i = 0; i < 24; i++) {
    const cand = randInt(rng, 1949, 2035);
    if (inVocab(cand)) { y = cand; break; }
  }
  const expected = String(y);
  return { category: 'year', chineseText: `${yearToHanzi(y)}年`, expected, display: maskOf(expected) };
}

// A temperature in 度. Positive: numberToHanzi(t)度 with the 两度 idiom for t=2 (never
// 二度) — so t=2 is skipped until 两 is studied, exactly like 两块. Negative (零下N度)
// only when 零下 is studied; expected carries a leading "-" (e.g. -5 → 零下五度), which
// the card's data-driven keypad surfaces as a fixed "-" key (like the "." in a price).
// 度_degree is the anchor prereq so it's always studied here; ranges are realistic
// (positive ~1–45, negative 零下 1–20).
function temperatureItem(has, rng) {
  const poolFor = (hi) => (has('两') ? rangeArr(1, hi) : rangeArr(1, hi).filter((n) => n !== 2));
  if (has('零下') && rng() < 0.4) {
    const t = pick(rng, poolFor(20));
    const expected = `-${t}`;
    return { category: 'temperature', chineseText: `零下${quantityHanzi(t)}度`, expected, display: maskOf(expected) };
  }
  const t = pick(rng, poolFor(45));
  const expected = `${t}`;
  return { category: 'temperature', chineseText: `${quantityHanzi(t)}度`, expected, display: maskOf(expected) };
}

// An age in 岁, e.g. 二十岁 → "20". 两岁 is the idiom for age 2 (never 二岁); if 两 isn't
// studied, skip 2 so no unread character is voiced. 岁 is the anchor prereq (always
// studied here); range ~1–80.
function ageItem(has, rng) {
  const pool = has('两') ? rangeArr(1, 80) : rangeArr(1, 80).filter((n) => n !== 2);
  const a = pick(rng, pool);
  const expected = `${a}`;
  return { category: 'age', chineseText: `${quantityHanzi(a)}岁`, expected, display: maskOf(expected) };
}

// Build one dictation item for an anchor word. `studiedIds` is the learner's
// studied-word Set (or null); it decides both the category fallback and which
// enrichment (minutes/half/jiao) is available. `rng` is seedable for tests.
export function generateNumberTimeItem(anchorWord, studiedIds, rng = Math.random) {
  const has = (id) => !!(studiedIds && studiedIds.has(id));
  let category = NUMBER_TIME_CATEGORY[anchorWord?.id] || 'number';
  // Defensive fallback: if the rich category's required words aren't studied yet,
  // drop to a plain cardinal number (safe once digits are studied).
  if ((CATEGORY_CORE[category] || []).some((id) => !has(id))) category = 'number';
  switch (category) {
    case 'time': return timeItem(has, rng);
    case 'date': return dateItem(rng);
    case 'price': return priceItem(has, rng);
    case 'weekday': return weekdayItem(has, rng);
    case 'year': return yearItem(has, rng);
    case 'temperature': return temperatureItem(has, rng);
    case 'age': return ageItem(has, rng);
    default: return numberItem(has, rng);
  }
}
