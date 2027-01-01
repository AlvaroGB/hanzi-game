// Gapless number composer — step (2) of the speakSentence fallback chain.
//
// A sentence that is *only* a number, time, date, price, age, temperature,
// year or weekday is built from ~40 short stored clips (public/audio/numbers/,
// baked by scripts/generate-number-pieces-audio.mjs, silence-trimmed) and
// scheduled back-to-back on one Web Audio clock, so any value is playable
// without a live-TTS call and without audible seams.
//
// Layers:
//   1. Spoken-form builders (pure): numberToHanzi-style cardinals with the
//      二/两 rule, timeToHanzi, dateToHanzi, priceToHanzi, ageToHanzi,
//      temperatureToHanzi, yearToHanzi, weekdayToHanzi.
//   2. piecesForText (pure): hanzi → clip ids, resolving 一 sandhi (yī/yí/yì).
//      Returns null for anything that isn't 100% number vocabulary.
//   3. composeNumberSentence (Web Audio): fetch/decode/schedule/play.
//
// Contract of composeNumberSentence: resolve true only if the whole sentence
// was handled (played, or superseded by a newer tap); resolve false to let the
// chain continue to live TTS. Never throws.
import { mediaFetch } from '../utils/mediaHost.js';
import { numberToHanzi } from '../utils/numberDictation.js';
import { NUMBER_PIECES, NUMBER_PIECE_IDS } from '../constants/numberPieces.js';

// ── 1. spoken forms ──────────────────────────────────────────────────────────

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

// Cardinal integer → hanzi with the 二/两 rule: 两 leads 百/千/万 groups
// (两百, 一万两千, 两万) but 二 everywhere else (十二, 二十, 一百零二, 十二万).
// `quantity` additionally turns a bare 2 into 两 (两点, 两块, 两岁, 两度).
export function cardinalToHanzi(n, { quantity = false } = {}) {
  n = Math.trunc(Number(n));
  if (!Number.isFinite(n)) return '';
  if (n < 0) return '负' + cardinalToHanzi(-n, { quantity });
  if (n === 2) return quantity ? '两' : '二';
  return numberToHanzi(n).replace(/二(?=[百千])/g, '两').replace(/^二(?=万)/, '两');
}

// Any number (integer or decimal, number or numeric string): 3.14 → 三点一四.
export function numberToSpoken(value) {
  const str = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(str)) return '';
  const neg = str.startsWith('-');
  const [int, frac] = str.replace('-', '').split('.');
  let s = cardinalToHanzi(Number(int));
  if (frac) s += '点' + [...frac].map((d) => DIGITS[+d]).join('');
  return (neg ? '负' : '') + s;
}

// Years are read digit by digit (never 两): 2024 → 二零二四年.
export function yearToHanzi(y) {
  return [...String(Math.trunc(Number(y)))].map((d) => DIGITS[+d]).join('') + '年';
}

// 3:00 三点 · 3:30 三点半 · 3:05 三点零五分 · 3:20 三点二十分 · 2:00 两点.
// opts.quarters: 3:15 三点一刻 / 3:45 三点三刻. opts.sharp: 三点整.
export function timeToHanzi(h, m = 0, { quarters = false, sharp = false } = {}) {
  const hour = cardinalToHanzi(h, { quantity: true }) + '点';
  if (m === 0) return sharp ? hour + '整' : hour;
  if (m === 30) return hour + '半';
  if (quarters && m === 15) return hour + '一刻';
  if (quarters && m === 45) return hour + '三刻';
  return hour + (m < 10 ? '零' : '') + cardinalToHanzi(m) + '分';
}

// 6/9 → 六月九号 ; with a year, 二零二四年六月九号. Months/days are ordinal-like → 二, never 两.
export function dateToHanzi({ year, month, day }) {
  let s = year != null ? yearToHanzi(year) : '';
  if (month != null) s += cardinalToHanzi(month) + '月';
  if (day != null) s += cardinalToHanzi(day) + '号';
  return s;
}

// 12.5 → 十二块五毛 ; 2 → 两块 ; 0.5 → 五毛 ; 5.05 → 五块零五分 ; 200 → 两百块.
export function priceToHanzi(amount) {
  const cents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(cents) || cents < 0) return '';
  const yuan = Math.floor(cents / 100);
  const jiao = Math.floor((cents % 100) / 10);
  const fen = cents % 10;
  if (cents === 0) return '零块';
  let s = yuan > 0 ? cardinalToHanzi(yuan, { quantity: true }) + '块' : '';
  if (jiao > 0) s += cardinalToHanzi(jiao, { quantity: true }) + '毛';
  if (fen > 0) {
    if (jiao === 0 && yuan > 0) s += '零';
    s += cardinalToHanzi(fen, { quantity: true }) + '分';
  }
  return s;
}

export const ageToHanzi = (n) => cardinalToHanzi(n, { quantity: true }) + '岁';

// -5 → 零下五度 ; 2 → 两度 ; 36.5 → 三十六点五度.
export function temperatureToHanzi(t) {
  const n = Number(t);
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n);
  const body = Number.isInteger(abs) ? cardinalToHanzi(abs, { quantity: true }) : numberToSpoken(abs);
  return (n < 0 ? '零下' : '') + body + '度';
}

// 1–6 → 星期一…星期六 ; 7 (or 0) → 星期日 (星期天 with { tian: true }).
export function weekdayToHanzi(day, { tian = false } = {}) {
  const d = Number(day);
  if (d === 7 || d === 0) return tian ? '星期天' : '星期日';
  return d >= 1 && d <= 6 ? `星期${DIGITS[d]}` : '';
}

// ── 2. text → clip ids (with 一 sandhi) ──────────────────────────────────────

const ALL_TEXTS = Object.keys(NUMBER_PIECES).filter((id) => !/^yi\d$/.test(id));
const TOKENS_LONGEST_FIRST = [...ALL_TEXTS].sort((a, b) => b.length - a.length);
const NUMERIC = new Set([...DIGITS, '两', '十', '百', '千', '万']);
// Measure words / units that are 4th tone → 一 becomes yí. Anything else
// (1st/2nd/3rd tone: 毛 分 年 整 零下 星期 …) → yì.
const FOURTH_TONE = new Set(['块', '号', '岁', '度', '月', '刻', '半']);
// 一 stays yī (its citation tone) when it is a numeral or a date/clock label.
const YI1_BEFORE = new Set(['月', '号', '点']);

function tokenize(text) {
  const s = String(text || '').replace(/[\s，。！？、,.!?：:；;]/g, '');
  if (!s) return null;
  const out = [];
  for (let i = 0; i < s.length;) {
    const hit = TOKENS_LONGEST_FIRST.find((t) => s.startsWith(t, i));
    if (!hit) return null;
    out.push(hit);
    i += hit.length;
  }
  return out;
}

/** The reading of one 一 given its neighbours: '一' (yī) | 'yi2' (yí) | 'yi4' (yì). */
function yiReading(prev, next) {
  if (next === undefined) return '一'; // final: yī
  if (NUMERIC.has(prev) || NUMERIC.has(next)) return '一'; // inside a numeral / digit string
  if (YI1_BEFORE.has(next)) return '一'; // 一月 一号 一点 (labels, not quantities)
  if (prev === '点' && next === '分') return '一'; // 三点一分
  return FOURTH_TONE.has(next) ? 'yi2' : 'yi4';
}

/** Hanzi → ordered clip ids, or null if any part isn't number vocabulary. */
export function piecesForText(text) {
  const toks = tokenize(text);
  if (!toks) return null;
  return toks.map((t, i) => (t === '一' ? yiReading(toks[i - 1], toks[i + 1]) : t));
}

// ── 3. Web Audio composer ────────────────────────────────────────────────────

let manifestPromise = null;
const bufferCache = new Map(); // id -> Promise<AudioBuffer>
let sharedCtx = null;

function getContext() {
  if (sharedCtx && sharedCtx.state !== 'closed') return sharedCtx;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  sharedCtx = new Ctor();
  bufferCache.clear(); // buffers are cheap to rebuild; keep cache tied to ctx
  return sharedCtx;
}

function getManifest() {
  if (!manifestPromise) {
    manifestPromise = mediaFetch('/audio/numbers-manifest.json')
      .then((r) => { if (!r.ok) throw new Error('no number manifest'); return r.json(); })
      .catch((e) => { manifestPromise = null; throw e; });
  }
  return manifestPromise;
}

function loadPiece(ctx, id, manifest) {
  if (!bufferCache.has(id)) {
    const rel = manifest?.pieces?.[id];
    if (!rel) return Promise.reject(new Error(`missing piece ${id}`));
    const p = mediaFetch(`/audio/${encodeURI(rel)}`)
      .then((r) => { if (!r.ok) throw new Error(`piece ${id} ${r.status}`); return r.arrayBuffer(); })
      .then((ab) => ctx.decodeAudioData(ab))
      .catch((e) => { bufferCache.delete(id); throw e; });
    bufferCache.set(id, p);
  }
  return bufferCache.get(id);
}

/**
 * Audio-element-shaped handle for the playing run, so audio.js's exclusivity
 * and fade-out machinery (pause / volume / 'ended' | 'pause' | 'error') works
 * on it exactly like an <audio>.
 */
function createHandle(ctx, gain, sources) {
  const listeners = { ended: [], pause: [], error: [] };
  const fire = (type) => { listeners[type].splice(0).forEach((fn) => { try { fn(); } catch { /* listener */ } }); };
  const h = {
    paused: false,
    ended: false,
    get volume() { return gain.gain.value; },
    set volume(v) { gain.gain.value = v; },
    addEventListener(type, fn) { if (listeners[type]) listeners[type].push(fn); },
    pause() {
      if (h.paused || h.ended) return;
      h.paused = true;
      sources.forEach((s) => { try { s.stop(); } catch { /* not started / already stopped */ } });
      fire('pause');
    },
    _end() { if (!h.paused && !h.ended) { h.ended = true; fire('ended'); } },
  };
  void ctx;
  return h;
}

/**
 * Compose + play a number-only sentence gaplessly.
 *   rate     playbackRate for every piece (0.75 = the app's slow replay).
 *   wait     resolve only after playback finishes.
 *   onHandle(handle) lets audio.js register the run as the current audio.
 *   isStale()  true once a newer playback claimed the speaker (we then bail
 *              silently and report handled, so the chain doesn't double-play).
 */
export async function composeNumberSentence(text, { rate = 1, wait = false, onHandle, isStale } = {}) {
  try {
    const ids = piecesForText(text);
    if (!ids) return false;
    const ctx = getContext();
    if (!ctx) return false;
    const manifest = await getManifest();
    const unique = [...new Set(ids)];
    const decoded = await Promise.all(unique.map((id) => loadPiece(ctx, id, manifest)));
    const byId = new Map(unique.map((id, i) => [id, decoded[i]]));
    if (isStale?.()) return true;
    if (ctx.state === 'suspended') await ctx.resume();
    if (ctx.state !== 'running') return false;
    if (isStale?.()) return true;

    const r = Number(rate) > 0 ? Number(rate) : 1;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    const sources = [];
    let t = ctx.currentTime + 0.03; // tiny lead so the first piece isn't clipped
    for (const id of ids) {
      const buf = byId.get(id);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = r;
      src.connect(gain);
      src.start(t);
      sources.push(src);
      t += buf.duration / r; // back-to-back on the audio clock: no gaps
    }
    const handle = createHandle(ctx, gain, sources);
    const last = sources[sources.length - 1];
    const finished = new Promise((res) => {
      last.onended = () => { handle._end(); res(); };
      handle.addEventListener('pause', res);
    });
    onHandle?.(handle);
    if (wait) await finished;
    return true;
  } catch {
    return false;
  }
}

export { NUMBER_PIECE_IDS };
