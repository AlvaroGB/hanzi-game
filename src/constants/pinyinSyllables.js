// ── Legal Mandarin pinyin syllables (toneless bases) ─────────────────────────
// Complete inventory of Putonghua syllable shapes: initial × final combinations
// that actually occur (standard teaching chart, ~400 bases before tones).
//
// Used by the Sounds tab full chart. Spelling follows common pinyin conventions
// (yi/wu/yu as surface y-/w- rows; ü as ü, üe as üe; iu/ui as taught).
//
// Linguistically y/w mark zero-initial + high vowel, but for a learner chart we
// list them as their own rows (scan for "wo" under w, "yi" under y). The ∅ row
// keeps only true open forms: a, o, e, er, ai, ei, ao, ou, an, en, ang, eng.

/** Display order for rows (initials). Empty string = open/zero (a, o, e…). */
export const PINYIN_INITIALS = [
  '', 'b', 'p', 'm', 'f',
  'd', 't', 'n', 'l',
  'g', 'k', 'h',
  'j', 'q', 'x',
  'zh', 'ch', 'sh', 'r',
  'z', 'c', 's',
  'y', 'w',
];

/**
 * Final groups for columns. Each group is a teaching column family.
 * Labels are the “open” form; actual cells use surface spellings.
 */
export const PINYIN_FINAL_GROUPS = [
  { key: 'a', finals: ['a', 'ia', 'ua'] },
  { key: 'o', finals: ['o', 'uo'] },
  { key: 'e', finals: ['e', 'ie', 'üe'] },
  { key: 'ai', finals: ['ai', 'uai'] },
  { key: 'ei', finals: ['ei', 'ui'] },
  { key: 'ao', finals: ['ao', 'iao'] },
  { key: 'ou', finals: ['ou', 'iu'] },
  { key: 'an', finals: ['an', 'ian', 'uan', 'üan'] },
  { key: 'en', finals: ['en', 'in', 'un', 'ün'] },
  { key: 'ang', finals: ['ang', 'iang', 'uang'] },
  { key: 'eng', finals: ['eng', 'ing'] },
  { key: 'ong', finals: ['ong', 'iong'] },
  { key: 'i', finals: ['i'] },
  { key: 'u', finals: ['u'] },
  { key: 'ü', finals: ['ü'] },
  { key: 'er', finals: ['er'] },
];

// Surface spellings that exist in Putonghua (no tone). Built as a Set for O(1).
// Source: standard initial–final chart (excl. rare/dialect-only forms).
const RAW = `
a o e ai ei ao ou an en ang eng er
ba bo bai bei bao ban ben bang beng bi bie biao bian bin bing bu
pa po pai pei pao pou pan pen pang peng pi pie piao pian pin ping pu
ma mo me mai mei mao mou man men mang meng mi mie miao miu mian min ming mu
fa fo fei fou fan fen fang feng fu
da de dai dei dao dou dan den dang deng dong di die diao diu dian ding du duo dui duan dun
ta te tai tei tao tou tan ten tang teng tong ti tie tiao tian ting tu tuo tui tuan tun
na ne nai nei nao nou nan nen nang neng nong ni nie niao niu nian nin niang ning nu nuo nuan nun nü nüe
la lo le lai lei lao lou lan lang leng long li lia lie liao liu lian lin liang ling lu luo luan lun lü lüe
ga ge gai gei gao gou gan gen gang geng gong gu gua guo guai gui guan gun guang
ka ke kai kei kao kou kan ken kang keng kong ku kua kuo kuai kui kuan kun kuang
ha he hai hei hao hou han hen hang heng hong hu hua huo huai hui huan hun huang
ji jia jie jiao jiu jian jin jiang jing jiong ju jue juan jun
qi qia qie qiao qiu qian qin qiang qing qiong qu que quan qun
xi xia xie xiao xiu xian xin xiang xing xiong xu xue xuan xun
zha zhe zhi zhai zhei zhao zhou zhan zhen zhang zheng zhong zhu zhua zhuo zhuai zhui zhuan zhun zhuang
cha che chi chai chao chou chan chen chang cheng chong chu chua chuo chuai chui chuan chun chuang
sha she shi shai shei shao shou shan shen shang sheng shu shua shuo shuai shui shuan shun shuang
re ri rao rou ran ren rang reng rong ru rua ruo rui ruan run
za ze zi zai zei zao zou zan zen zang zeng zong zu zuo zui zuan zun
ca ce ci cai cao cou can cen cang ceng cong cu cuo cui cuan cun
sa se si sai sao sou san sen sang seng song su suo sui suan sun
ya yo ye yao you yan yin yang ying yong yu yue yuan yun
wa wo wai wei wan wen wang weng wu
`.trim().split(/\s+/);

export const LEGAL_SYLLABLES = new Set(RAW);

/** All legal bases sorted. */
export const LEGAL_SYLLABLE_LIST = [...LEGAL_SYLLABLES].sort((a, b) => a.localeCompare(b));

/**
 * Build chart cells: for each initial row, list legal surface forms that start
 * with that initial. ∅ = open syllables only (no y-/w-); y and w are their own rows.
 */
export function syllableChartRows() {
  // True consonants that claim a syllable as non-open. y/w are separate rows.
  const CONSONANT_ONSET = new Set([
    'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
    'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's',
  ]);

  return PINYIN_INITIALS.map((initial) => {
    if (!initial) {
      // Open / zero: a, o, e, er, ai… — not y* or w*.
      const zero = LEGAL_SYLLABLE_LIST.filter((syl) => {
        if (syl.startsWith('zh') || syl.startsWith('ch') || syl.startsWith('sh')) return false;
        if (syl.startsWith('y') || syl.startsWith('w')) return false;
        if (CONSONANT_ONSET.has(syl[0])) return false;
        return true;
      });
      return { initial: '∅', initialKey: '', cells: zero };
    }
    const matched = LEGAL_SYLLABLE_LIST.filter((syl) => {
      if (initial === 'z' || initial === 'c' || initial === 's') {
        return syl.startsWith(initial) && !syl.startsWith(initial + 'h');
      }
      return syl.startsWith(initial);
    });
    return { initial, initialKey: initial, cells: matched };
  });
}

/** Tone-marked display helpers for a base (default tone 1 for play labels). */
const TONE_MARKS = {
  a: 'āáǎàa', e: 'ēéěèe', i: 'īíǐìi', o: 'ōóǒòo', u: 'ūúǔùu', ü: 'ǖǘǚǜü',
};

export function applyTone(base, tone = 1) {
  if (!base || tone < 1 || tone > 4) return base;
  // Standard tone mark placement
  const s = base.replace(/v/g, 'ü');
  let idx = -1;
  let vowel = null;
  if (s.includes('a')) { idx = s.indexOf('a'); vowel = 'a'; }
  else if (s.includes('e')) { idx = s.indexOf('e'); vowel = 'e'; }
  else if (s.includes('ou')) { idx = s.indexOf('o'); vowel = 'o'; }
  else if (s.includes('iu')) { idx = s.indexOf('u'); vowel = 'u'; }
  else {
    for (let i = s.length - 1; i >= 0; i--) {
      if ('aeiouü'.includes(s[i])) { idx = i; vowel = s[i]; break; }
    }
  }
  if (idx < 0 || !vowel) return s;
  const marks = TONE_MARKS[vowel];
  if (!marks) return s;
  return s.slice(0, idx) + marks[tone - 1] + s.slice(idx + 1);
}

/** ASCII-safe audio / ledger id for a base+tone (ü → v). e.g. ma1, nv3, lve4 */
export function syllableAudioId(base, tone = 1) {
  if (!base || tone < 1 || tone > 4) return '';
  const b = String(base).toLowerCase().replace(/ü/g, 'v').replace(/[^a-z]/g, '');
  return b ? `${b}${tone}` : '';
}

/**
 * Fold for search / filter: strip tone marks & digits, v→ü, keep ü distinct from u.
 * "mā"/"ma3"/"MA" → "ma"; "nǚ"/"nv3"/"lü" → "nü"/"lü".
 */
export function foldSyllableKey(s) {
  if (!s) return '';
  const TONE_OF = {
    ā: 'a', á: 'a', ǎ: 'a', à: 'a',
    ē: 'e', é: 'e', ě: 'e', è: 'e',
    ī: 'i', í: 'i', ǐ: 'i', ì: 'i',
    ō: 'o', ó: 'o', ǒ: 'o', ò: 'o',
    ū: 'u', ú: 'u', ǔ: 'u', ù: 'u',
    ǖ: 'ü', ǘ: 'ü', ǚ: 'ü', ǜ: 'ü',
    v: 'ü',
  };
  let out = '';
  for (const ch of String(s).toLowerCase()) out += TONE_OF[ch] || ch;
  // Drop tone digits and any leftover punctuation; keep a–z + ü.
  return out.replace(/[^a-zü]/g, '');
}

/**
 * Full bake list for generate-syllable-audio: every legal base × tones 1–4.
 * Prefer Tone-Gym SYLLABLES hanzi when present; else pinyin text for TTS.
 * @param {Record<string,{pinyin:string,hanzi:string,tone:number,base:string}>} [syllablesTable]
 */
// Grok TTS reads some bare pinyin as English (qū → "queue"). Always bake these
// with a real character so Tone Gym / the Sounds chart stay Mandarin.
const BAKE_HANZI = {
  qu1: '区',
  qu2: '渠',
  qu3: '取',
  qu4: '去',
};

export function legalSyllableBakeList(syllablesTable = {}) {
  const byBaseTone = new Map();
  for (const [id, s] of Object.entries(syllablesTable || {})) {
    if (!s?.base || !s.tone) continue;
    byBaseTone.set(`${s.base}:${s.tone}`, { id, hanzi: s.hanzi, pinyin: s.pinyin });
  }
  const out = [];
  for (const base of LEGAL_SYLLABLE_LIST) {
    for (let tone = 1; tone <= 4; tone++) {
      const id = syllableAudioId(base, tone);
      const hit = byBaseTone.get(`${base}:${tone}`);
      const pinyin = applyTone(base, tone);
      out.push({
        id: hit?.id || id,
        base,
        tone,
        pinyin: hit?.pinyin || pinyin,
        // Prefer real character for TTS quality; fall back to tone-marked pinyin.
        // Bare "qū" is read as English "queue" by TTS — force a Chinese character.
        hanzi: hit?.hanzi || BAKE_HANZI[id] || pinyin,
      });
    }
  }
  return out;
}
