// ── Tone Gym: unanchored ear-training data ──────────────────────────────────
// A dedicated, vocabulary-INDEPENDENT dataset for pure sound perception. Unlike
// the anchored Phonetics drill (which quizzes tones on real HSK words), this
// tests the raw building blocks: single syllables where the options differ by
// exactly ONE dimension — the tone, the initial consonant, or the final vowel.
//
// Each syllable carries a representative hanzi purely as the AUDIO SOURCE: it's
// what the TTS voice actually says (a real character voices far more reliably
// than bare pinyin). The learner never sees the hanzi — they hear the sound and
// pick from PINYIN options — so the exercise stays "unanchored": no vocabulary
// knowledge helps, only the ear. `scripts/generate-syllable-audio.mjs` bakes one
// recording per syllable (keyed by id) into public/audio/syllables/.
//
// Adding more is just data: drop syllables into SYLLABLES and reference their
// ids from a set. Keep each set's options a true minimal pair/group — same
// everything except the one contrast being trained.

// id → { pinyin (tone-marked, shown to the learner), hanzi (audio source only),
//        tone (1–4), base (toneless syllable) }
export const SYLLABLES = {
  // Tone quartets — same syllable across all four tones.
  ma1: { pinyin: 'mā', hanzi: '妈', tone: 1, base: 'ma' },
  ma2: { pinyin: 'má', hanzi: '麻', tone: 2, base: 'ma' },
  ma3: { pinyin: 'mǎ', hanzi: '马', tone: 3, base: 'ma' },
  ma4: { pinyin: 'mà', hanzi: '骂', tone: 4, base: 'ma' },

  yi1: { pinyin: 'yī', hanzi: '一', tone: 1, base: 'yi' },
  yi2: { pinyin: 'yí', hanzi: '姨', tone: 2, base: 'yi' },
  yi3: { pinyin: 'yǐ', hanzi: '椅', tone: 3, base: 'yi' },
  yi4: { pinyin: 'yì', hanzi: '义', tone: 4, base: 'yi' },

  wen1: { pinyin: 'wēn', hanzi: '温', tone: 1, base: 'wen' },
  wen2: { pinyin: 'wén', hanzi: '文', tone: 2, base: 'wen' },
  wen3: { pinyin: 'wěn', hanzi: '稳', tone: 3, base: 'wen' },
  wen4: { pinyin: 'wèn', hanzi: '问', tone: 4, base: 'wen' },

  tang1: { pinyin: 'tāng', hanzi: '汤', tone: 1, base: 'tang' },
  tang2: { pinyin: 'táng', hanzi: '糖', tone: 2, base: 'tang' },
  tang3: { pinyin: 'tǎng', hanzi: '躺', tone: 3, base: 'tang' },
  tang4: { pinyin: 'tàng', hanzi: '烫', tone: 4, base: 'tang' },

  fan1: { pinyin: 'fān', hanzi: '翻', tone: 1, base: 'fan' },
  fan2: { pinyin: 'fán', hanzi: '烦', tone: 2, base: 'fan' },
  fan3: { pinyin: 'fǎn', hanzi: '反', tone: 3, base: 'fan' },
  fan4: { pinyin: 'fàn', hanzi: '饭', tone: 4, base: 'fan' },

  shu1: { pinyin: 'shū', hanzi: '书', tone: 1, base: 'shu' },
  shu2: { pinyin: 'shú', hanzi: '熟', tone: 2, base: 'shu' },
  shu3: { pinyin: 'shǔ', hanzi: '鼠', tone: 3, base: 'shu' },
  shu4: { pinyin: 'shù', hanzi: '树', tone: 4, base: 'shu' },

  // Minimal-pair syllables — same tone, one contrasting initial or final.
  ba1: { pinyin: 'bā', hanzi: '八', tone: 1, base: 'ba' },
  pa1: { pinyin: 'pā', hanzi: '趴', tone: 1, base: 'pa' },
  da4: { pinyin: 'dà', hanzi: '大', tone: 4, base: 'da' },
  ta4: { pinyin: 'tà', hanzi: '踏', tone: 4, base: 'ta' },
  gan3: { pinyin: 'gǎn', hanzi: '敢', tone: 3, base: 'gan' },
  kan3: { pinyin: 'kǎn', hanzi: '砍', tone: 3, base: 'kan' },
  ji1: { pinyin: 'jī', hanzi: '鸡', tone: 1, base: 'ji' },
  qi1: { pinyin: 'qī', hanzi: '七', tone: 1, base: 'qi' },
  zha1: { pinyin: 'zhā', hanzi: '扎', tone: 1, base: 'zha' },
  cha1: { pinyin: 'chā', hanzi: '叉', tone: 1, base: 'cha' },
  zai4: { pinyin: 'zài', hanzi: '在', tone: 4, base: 'zai' },
  cai4: { pinyin: 'cài', hanzi: '菜', tone: 4, base: 'cai' },
  san1: { pinyin: 'sān', hanzi: '三', tone: 1, base: 'san' },
  shan1: { pinyin: 'shān', hanzi: '山', tone: 1, base: 'shan' },
  na4: { pinyin: 'nà', hanzi: '那', tone: 4, base: 'na' },
  la4: { pinyin: 'là', hanzi: '辣', tone: 4, base: 'la' },
  shang1: { pinyin: 'shāng', hanzi: '商', tone: 1, base: 'shang' },
  fen1: { pinyin: 'fēn', hanzi: '分', tone: 1, base: 'fen' },
  feng1: { pinyin: 'fēng', hanzi: '风', tone: 1, base: 'feng' },
  xin1: { pinyin: 'xīn', hanzi: '心', tone: 1, base: 'xin' },
  xing1: { pinyin: 'xīng', hanzi: '星', tone: 1, base: 'xing' },
  lu4: { pinyin: 'lù', hanzi: '路', tone: 4, base: 'lu' },
  lv4: { pinyin: 'lǜ', hanzi: '绿', tone: 4, base: 'lü' },
};

// Tone sets — the four tones of one base. The card picks a target and asks which
// tone was heard; beginner mode narrows to fewer options (see the card).
export const TONE_SETS = [
  { id: 'ma', options: ['ma1', 'ma2', 'ma3', 'ma4'] },
  { id: 'yi', options: ['yi1', 'yi2', 'yi3', 'yi4'] },
  { id: 'wen', options: ['wen1', 'wen2', 'wen3', 'wen4'] },
  { id: 'tang', options: ['tang1', 'tang2', 'tang3', 'tang4'] },
  { id: 'fan', options: ['fan1', 'fan2', 'fan3', 'fan4'] },
  { id: 'shu', options: ['shu1', 'shu2', 'shu3', 'shu4'] },
];

// Sound sets — minimal pairs that isolate one initial or final at a fixed tone.
// `note` labels the contrast for the debrief line after answering.
export const SOUND_SETS = [
  { id: 'b-p', contrast: 'initial', note: 'b vs p', options: ['ba1', 'pa1'] },
  { id: 'd-t', contrast: 'initial', note: 'd vs t', options: ['da4', 'ta4'] },
  { id: 'g-k', contrast: 'initial', note: 'g vs k', options: ['gan3', 'kan3'] },
  { id: 'j-q', contrast: 'initial', note: 'j vs q', options: ['ji1', 'qi1'] },
  { id: 'zh-ch', contrast: 'initial', note: 'zh vs ch', options: ['zha1', 'cha1'] },
  { id: 'z-c', contrast: 'initial', note: 'z vs c', options: ['zai4', 'cai4'] },
  { id: 's-sh', contrast: 'initial', note: 's vs sh', options: ['san1', 'shan1'] },
  { id: 'n-l', contrast: 'initial', note: 'n vs l', options: ['na4', 'la4'] },
  { id: 'an-ang', contrast: 'final', note: '-an vs -ang', options: ['shan1', 'shang1'] },
  { id: 'en-eng', contrast: 'final', note: '-en vs -eng', options: ['fen1', 'feng1'] },
  { id: 'in-ing', contrast: 'final', note: '-in vs -ing', options: ['xin1', 'xing1'] },
  { id: 'u-v', contrast: 'final', note: 'u vs ü', options: ['lu4', 'lv4'] },
];

// Every syllable id referenced by a set — the generation script's work list.
export const ALL_SYLLABLE_IDS = Object.keys(SYLLABLES);
