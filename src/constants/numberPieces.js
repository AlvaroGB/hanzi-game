// Shared inventory of stored number-piece clips (public/audio/numbers/<id>.mp3).
// Used by scripts/generate-number-pieces-audio.mjs (what to bake) and by
// src/minimal/numberAudio.js (what the composer may reference).
//
// `text` is what Grok is asked to say. The three readings of 一 are baked from
// tone-marked pinyin so sandhi variants are distinct clips (bare 一 is always yī).

export const NUMBER_PIECE_VOICE = '33g9t0jl'; // Xia — one voice per composed utterance

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export const NUMBER_PIECES = (() => {
  const p = {};
  DIGITS.forEach((d) => { p[d] = d; });
  for (const c of ['十', '百', '千', '万', '两']) p[c] = c;
  p['yi2'] = 'yí'; // 一 before a 4th tone (一个)
  p['yi4'] = 'yì'; // 一 before 1st/2nd/3rd tone (一天, 一年, 一起)
  for (const c of ['点', '分', '半', '刻', '整', '月', '号', '块', '毛', '岁', '度', '零下', '年', '星期', '负']) p[c] = c;
  for (const d of ['一', '二', '三', '四', '五', '六', '日', '天']) p[`星期${d}`] = `星期${d}`;
  return p;
})();

export const NUMBER_PIECE_IDS = Object.keys(NUMBER_PIECES);
