// reading-overrides.mjs — Single source of truth for multi-pronunciation
// disambiguation, shared by the ElevenLabs baker (generate-audio.mjs) and the
// Grok baker (generate-word-audio-grok.mjs).
//
// Characters with multiple pronunciations where TTS picks the wrong reading.
//   collision=true  → needs a SEPARATE file in manifest.readings (shares its
//                     hanzi with another entry). The clip is synthesized from the
//                     PINYIN `ttsText` so the voice produces the correct
//                     non-default syllable instead of the hanzi's default reading.
//   collision=false → just (re)generate the existing manifest.words entry with a
//                     better TTS hint; keyed by the hanzi itself.
//
// CRITICAL: the collision entries MUST be synthesized from `ttsText` (pinyin),
// never the hanzi — both provider bakers rely on this map to route them.
export const READING_OVERRIDES = {
  // ── Single-char collisions: TTS picks the default reading, non-default entry is wrong ──
  // Use pinyin as TTS text so the voice produces just the target syllable
  '教_religion':  { ttsText: 'jiào',   pinyin: 'jiào',   collision: true },  // TTS default: jiāo
  '重_again':     { ttsText: 'chóng',  pinyin: 'chóng',  collision: true },  // TTS default: zhòng
  '少_young':     { ttsText: 'shào',   pinyin: 'shào',   collision: true },  // TTS default: shǎo
  '着_touch':     { ttsText: 'zháo',   pinyin: 'zháo',   collision: true },  // TTS default: zhe
  '地_de':        { ttsText: 'de',     pinyin: 'de',     collision: true },  // TTS default: dì
  '干_dry':       { ttsText: 'gān',    pinyin: 'gān',    collision: true },  // TTS default: gàn
  '还_return':    { ttsText: 'huán',   pinyin: 'huán',   collision: true },  // TTS default: hái
  '背_back':      { ttsText: 'bēi',    pinyin: 'bēi',    collision: true },  // TTS default: bèi
  '背_carry':     { ttsText: 'bēi',    pinyin: 'bēi',    collision: true },  // TTS default: bèi (same reading as _back)
  '为_act_as':    { ttsText: 'wéi',    pinyin: 'wéi',    collision: true },  // TTS default: wèi
  '发_hair':      { ttsText: 'fà',     pinyin: 'fà',     collision: true },  // TTS default: fā
  '只_mw':        { ttsText: 'zhī',    pinyin: 'zhī',    collision: true },  // TTS default: zhǐ
  '数_count':     { ttsText: 'shǔ',    pinyin: 'shǔ',    collision: true },  // TTS default: shù
  '倒_fall':      { ttsText: 'dǎo',    pinyin: 'dǎo',    collision: true },  // TTS default: dào
  '假_vacation':  { ttsText: 'jià',    pinyin: 'jià',    collision: true },  // TTS default: jiǎ
  '得_de':        { ttsText: 'de',     pinyin: 'de',     collision: true },  // TTS default: dé
  '长_grow':      { ttsText: 'zhǎng',  pinyin: 'zhǎng',  collision: true },  // TTS default: cháng
  '空_free_time': { ttsText: 'kòng',   pinyin: 'kòng',   collision: true },  // TTS default: kōng
  '种_plant':     { ttsText: 'zhòng',  pinyin: 'zhòng',  collision: true },  // TTS default: zhǒng
  '乐_music':     { ttsText: 'yuè',    pinyin: 'yuè',    collision: true },  // TTS default: lè

  // ── Non-collision wrong readings: just regenerate existing audio with hint ──
  '条':           { ttsText: 'tiáo',   pinyin: 'tiáo',   collision: false },
  '句':           { ttsText: 'jù',     pinyin: 'jù',     collision: false },
  '举':           { ttsText: 'jǔ',     pinyin: 'jǔ',     collision: false },
  '几':           { ttsText: 'jǐ',     pinyin: 'jǐ',     collision: false },
  '敢':           { ttsText: 'gǎn',    pinyin: 'gǎn',    collision: false },
  '推':           { ttsText: 'tuī',    pinyin: 'tuī',    collision: false },
  '赶紧':         { ttsText: 'gǎnjǐn', pinyin: 'gǎnjǐn', collision: false },
  '作为':         { ttsText: 'zuòwéi', pinyin: 'zuòwéi', collision: false },
  '吵':           { ttsText: 'chǎo',   pinyin: 'chǎo',   collision: false },
  '先进':         { ttsText: 'xiānjìn', pinyin: 'xiānjìn', collision: false },
  '现金':         { ttsText: 'xiànjīn', pinyin: 'xiànjīn', collision: false },
  '真是':         { ttsText: 'zhēnshi', pinyin: 'zhēnshi', collision: false },
  '真实':         { ttsText: 'zhēnshí', pinyin: 'zhēnshí', collision: false },
  '血':           { ttsText: 'xiě',    pinyin: 'xiě',    collision: false }, // TTS likely: xuè
  '大夫':         { ttsText: '大夫',       pinyin: 'dàifu',  collision: false }, // TTS may say dàfū
  '暖和':         { ttsText: '暖和',       pinyin: 'nuǎnhuo', collision: false },
  '便宜':         { ttsText: '便宜',       pinyin: 'piányi', collision: false },
  '头发':         { ttsText: '头发',       pinyin: 'tóufa',  collision: false },
  '折腾':         { ttsText: '折腾',       pinyin: 'zhēteng', collision: false },
  '萝卜':         { ttsText: '萝卜',       pinyin: 'luóbo',  collision: false },
  '好奇':         { ttsText: '好奇',       pinyin: 'hàoqí',  collision: false },
  '爱好':         { ttsText: '爱好',       pinyin: 'àihào',  collision: false },
  '的确':         { ttsText: '的确',       pinyin: 'díquè',  collision: false },
  '似的':         { ttsText: '似的',       pinyin: 'shìde',  collision: false },
  '空调':         { ttsText: '空调',       pinyin: 'kōngtiáo', collision: false },
  '调整':         { ttsText: '调整',       pinyin: 'tiáozhěng', collision: false },
  '要求':         { ttsText: '要求',       pinyin: 'yāoqiú', collision: false },
  '相机':         { ttsText: '相机',       pinyin: 'xiàngjī', collision: false },
  '照相':         { ttsText: '照相',       pinyin: 'zhàoxiàng', collision: false },
  '唱歌':         { ttsText: '唱歌',       pinyin: 'chànggē', collision: false },
  '尽量':         { ttsText: '尽量',       pinyin: 'jǐnliàng', collision: false },
  '尽管':         { ttsText: '尽管',       pinyin: 'jǐnguǎn', collision: false },
  '几乎':         { ttsText: '几乎',       pinyin: 'jīhū',   collision: false },
  '处理':         { ttsText: '处理',       pinyin: 'chǔlǐ',  collision: false },
};
