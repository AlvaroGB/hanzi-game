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

  // ── Expansion ───────────────────────────────────────────────────────────────
  // More tone quartets (ba/ji/qi reuse their tone-1 above), then extra syllables
  // for the added minimal pairs. Every syllable is a common HSK-range character so
  // the recording is a real native sound. Existing ids above are NEVER changed —
  // their baked audio must stay valid — so quartets that share a tone-1 with a
  // minimal pair (ba1, ji1, qi1) only add the missing tones here.
  ba2: { pinyin: 'bá', hanzi: '拔', tone: 2, base: 'ba' },
  ba3: { pinyin: 'bǎ', hanzi: '把', tone: 3, base: 'ba' },
  ba4: { pinyin: 'bà', hanzi: '爸', tone: 4, base: 'ba' },
  yao1: { pinyin: 'yāo', hanzi: '腰', tone: 1, base: 'yao' },
  yao2: { pinyin: 'yáo', hanzi: '摇', tone: 2, base: 'yao' },
  yao3: { pinyin: 'yǎo', hanzi: '咬', tone: 3, base: 'yao' },
  yao4: { pinyin: 'yào', hanzi: '要', tone: 4, base: 'yao' },
  fang1: { pinyin: 'fāng', hanzi: '方', tone: 1, base: 'fang' },
  fang2: { pinyin: 'fáng', hanzi: '房', tone: 2, base: 'fang' },
  fang3: { pinyin: 'fǎng', hanzi: '访', tone: 3, base: 'fang' },
  fang4: { pinyin: 'fàng', hanzi: '放', tone: 4, base: 'fang' },
  xi1: { pinyin: 'xī', hanzi: '西', tone: 1, base: 'xi' },
  xi2: { pinyin: 'xí', hanzi: '习', tone: 2, base: 'xi' },
  xi3: { pinyin: 'xǐ', hanzi: '洗', tone: 3, base: 'xi' },
  xi4: { pinyin: 'xì', hanzi: '系', tone: 4, base: 'xi' },
  wan1: { pinyin: 'wān', hanzi: '弯', tone: 1, base: 'wan' },
  wan2: { pinyin: 'wán', hanzi: '完', tone: 2, base: 'wan' },
  wan3: { pinyin: 'wǎn', hanzi: '晚', tone: 3, base: 'wan' },
  wan4: { pinyin: 'wàn', hanzi: '万', tone: 4, base: 'wan' },
  qing1: { pinyin: 'qīng', hanzi: '清', tone: 1, base: 'qing' },
  qing2: { pinyin: 'qíng', hanzi: '情', tone: 2, base: 'qing' },
  qing3: { pinyin: 'qǐng', hanzi: '请', tone: 3, base: 'qing' },
  qing4: { pinyin: 'qìng', hanzi: '庆', tone: 4, base: 'qing' },
  xiang1: { pinyin: 'xiāng', hanzi: '香', tone: 1, base: 'xiang' },
  xiang2: { pinyin: 'xiáng', hanzi: '详', tone: 2, base: 'xiang' },
  xiang3: { pinyin: 'xiǎng', hanzi: '想', tone: 3, base: 'xiang' },
  xiang4: { pinyin: 'xiàng', hanzi: '向', tone: 4, base: 'xiang' },
  ji2: { pinyin: 'jí', hanzi: '急', tone: 2, base: 'ji' },
  ji3: { pinyin: 'jǐ', hanzi: '几', tone: 3, base: 'ji' },
  ji4: { pinyin: 'jì', hanzi: '记', tone: 4, base: 'ji' },
  qi2: { pinyin: 'qí', hanzi: '骑', tone: 2, base: 'qi' },
  qi3: { pinyin: 'qǐ', hanzi: '起', tone: 3, base: 'qi' },
  qi4: { pinyin: 'qì', hanzi: '气', tone: 4, base: 'qi' },
  zhu1: { pinyin: 'zhū', hanzi: '猪', tone: 1, base: 'zhu' },
  zhu2: { pinyin: 'zhú', hanzi: '竹', tone: 2, base: 'zhu' },
  zhu3: { pinyin: 'zhǔ', hanzi: '主', tone: 3, base: 'zhu' },
  zhu4: { pinyin: 'zhù', hanzi: '住', tone: 4, base: 'zhu' },

  // Minimal-pair extras (the other half of each new pair below).
  zhi1: { pinyin: 'zhī', hanzi: '知', tone: 1, base: 'zhi' },
  chi1: { pinyin: 'chī', hanzi: '吃', tone: 1, base: 'chi' },
  shi1: { pinyin: 'shī', hanzi: '师', tone: 1, base: 'shi' },
  zhan4: { pinyin: 'zhàn', hanzi: '站', tone: 4, base: 'zhan' },
  zan4: { pinyin: 'zàn', hanzi: '赞', tone: 4, base: 'zan' },
  ca1: { pinyin: 'cā', hanzi: '擦', tone: 1, base: 'ca' },
  han4: { pinyin: 'hàn', hanzi: '汉', tone: 4, base: 'han' },
  re4: { pinyin: 'rè', hanzi: '热', tone: 4, base: 're' },
  le4: { pinyin: 'lè', hanzi: '乐', tone: 4, base: 'le' },
  dao4: { pinyin: 'dào', hanzi: '到', tone: 4, base: 'dao' },
  dou4: { pinyin: 'dòu', hanzi: '豆', tone: 4, base: 'dou' },
  xian1: { pinyin: 'xiān', hanzi: '先', tone: 1, base: 'xian' },

  // Consonant-density + final-contrast extras (added to complete the 21-initial
  // inventory and cover high-value final confusions). Each is a common, non-
  // polyphonic character so the recording is unambiguous.
  fa1: { pinyin: 'fā', hanzi: '发', tone: 1, base: 'fa' },   // f vs b (fā/bā)
  zhe4: { pinyin: 'zhè', hanzi: '这', tone: 4, base: 'zhe' }, // r vs zh (rè/zhè)
  ge1: { pinyin: 'gē', hanzi: '哥', tone: 1, base: 'ge' },   // -e vs -uo (gē/guō)
  guo1: { pinyin: 'guō', hanzi: '锅', tone: 1, base: 'guo' },
  xie2: { pinyin: 'xié', hanzi: '鞋', tone: 2, base: 'xie' }, // -ie vs -üe (xié/xué)
  xue2: { pinyin: 'xué', hanzi: '学', tone: 2, base: 'xue' },

  // ── Multi-frame variety (same contrast, different carrier syllables) ──────
  // Lets Tone Gym rotate bases so e.g. d–t is not always dà/tà. Each needs a
  // common mono-syllable character; audio is already baked for legal tones.
  // b–p
  bi1: { pinyin: 'bī', hanzi: '逼', tone: 1, base: 'bi' },
  pi1: { pinyin: 'pī', hanzi: '批', tone: 1, base: 'pi' },
  bu4: { pinyin: 'bù', hanzi: '不', tone: 4, base: 'bu' },
  pu4: { pinyin: 'pù', hanzi: '铺', tone: 4, base: 'pu' },
  ban1: { pinyin: 'bān', hanzi: '班', tone: 1, base: 'ban' },
  pan1: { pinyin: 'pān', hanzi: '攀', tone: 1, base: 'pan' },
  // Full bao/pao citation set — hanzi required for TTS (bare pinyin drops the
  // initial stop: bāo/pāo can voice as āo, making b–p contrasts unsolvable).
  bao1: { pinyin: 'bāo', hanzi: '包', tone: 1, base: 'bao' },
  bao2: { pinyin: 'báo', hanzi: '雹', tone: 2, base: 'bao' },
  bao3: { pinyin: 'bǎo', hanzi: '宝', tone: 3, base: 'bao' },
  bao4: { pinyin: 'bào', hanzi: '报', tone: 4, base: 'bao' },
  pao1: { pinyin: 'pāo', hanzi: '抛', tone: 1, base: 'pao' },
  pao2: { pinyin: 'páo', hanzi: '刨', tone: 2, base: 'pao' },
  pao3: { pinyin: 'pǎo', hanzi: '跑', tone: 3, base: 'pao' },
  pao4: { pinyin: 'pào', hanzi: '炮', tone: 4, base: 'pao' },
  // d–t
  di1: { pinyin: 'dī', hanzi: '低', tone: 1, base: 'di' },
  ti1: { pinyin: 'tī', hanzi: '梯', tone: 1, base: 'ti' },
  du1: { pinyin: 'dū', hanzi: '督', tone: 1, base: 'du' },
  tu1: { pinyin: 'tū', hanzi: '突', tone: 1, base: 'tu' },
  di4: { pinyin: 'dì', hanzi: '地', tone: 4, base: 'di' },
  ti4: { pinyin: 'tì', hanzi: '替', tone: 4, base: 'ti' },
  dao3: { pinyin: 'dǎo', hanzi: '导', tone: 3, base: 'dao' },
  tao3: { pinyin: 'tǎo', hanzi: '讨', tone: 3, base: 'tao' },
  dong1: { pinyin: 'dōng', hanzi: '东', tone: 1, base: 'dong' },
  tong1: { pinyin: 'tōng', hanzi: '通', tone: 1, base: 'tong' },
  // g–k
  gu3: { pinyin: 'gǔ', hanzi: '古', tone: 3, base: 'gu' },
  ku3: { pinyin: 'kǔ', hanzi: '苦', tone: 3, base: 'ku' },
  ke1: { pinyin: 'kē', hanzi: '科', tone: 1, base: 'ke' },
  gong1: { pinyin: 'gōng', hanzi: '工', tone: 1, base: 'gong' },
  kong1: { pinyin: 'kōng', hanzi: '空', tone: 1, base: 'kong' },
  // j–q
  ju1: { pinyin: 'jū', hanzi: '居', tone: 1, base: 'ju' },
  qu1: { pinyin: 'qū', hanzi: '区', tone: 1, base: 'qu' },
  jia1: { pinyin: 'jiā', hanzi: '家', tone: 1, base: 'jia' },
  qia1: { pinyin: 'qiā', hanzi: '掐', tone: 1, base: 'qia' },
  // zh–ch
  chu1: { pinyin: 'chū', hanzi: '出', tone: 1, base: 'chu' },
  che1: { pinyin: 'chē', hanzi: '车', tone: 1, base: 'che' },
  zhe1: { pinyin: 'zhē', hanzi: '遮', tone: 1, base: 'zhe' },
  zhang1: { pinyin: 'zhāng', hanzi: '张', tone: 1, base: 'zhang' },
  chang1: { pinyin: 'chāng', hanzi: '昌', tone: 1, base: 'chang' },
  // z–c
  zuo4: { pinyin: 'zuò', hanzi: '做', tone: 4, base: 'zuo' },
  cuo4: { pinyin: 'cuò', hanzi: '错', tone: 4, base: 'cuo' },
  zi4: { pinyin: 'zì', hanzi: '字', tone: 4, base: 'zi' },
  ci4: { pinyin: 'cì', hanzi: '次', tone: 4, base: 'ci' },
  zao3: { pinyin: 'zǎo', hanzi: '早', tone: 3, base: 'zao' },
  cao3: { pinyin: 'cǎo', hanzi: '草', tone: 3, base: 'cao' },
  // s–sh
  si1: { pinyin: 'sī', hanzi: '思', tone: 1, base: 'si' },
  su1: { pinyin: 'sū', hanzi: '苏', tone: 1, base: 'su' },
  sa1: { pinyin: 'sā', hanzi: '撒', tone: 1, base: 'sa' },
  sha1: { pinyin: 'shā', hanzi: '沙', tone: 1, base: 'sha' },
  // n–l
  ni3: { pinyin: 'nǐ', hanzi: '你', tone: 3, base: 'ni' },
  li3: { pinyin: 'lǐ', hanzi: '里', tone: 3, base: 'li' },
  nu3: { pinyin: 'nǔ', hanzi: '努', tone: 3, base: 'nu' },
  lu3: { pinyin: 'lǔ', hanzi: '鲁', tone: 3, base: 'lu' },
  niu2: { pinyin: 'niú', hanzi: '牛', tone: 2, base: 'niu' },
  liu2: { pinyin: 'liú', hanzi: '留', tone: 2, base: 'liu' },
  nei4: { pinyin: 'nèi', hanzi: '内', tone: 4, base: 'nei' },
  lei4: { pinyin: 'lèi', hanzi: '累', tone: 4, base: 'lei' },
  // an–ang / en–eng / in–ing
  bang1: { pinyin: 'bāng', hanzi: '帮', tone: 1, base: 'bang' },
  gan1: { pinyin: 'gān', hanzi: '干', tone: 1, base: 'gan' },
  gang1: { pinyin: 'gāng', hanzi: '刚', tone: 1, base: 'gang' },
  men2: { pinyin: 'mén', hanzi: '门', tone: 2, base: 'men' },
  meng2: { pinyin: 'méng', hanzi: '盟', tone: 2, base: 'meng' },
  ben3: { pinyin: 'běn', hanzi: '本', tone: 3, base: 'ben' },
  beng3: { pinyin: 'běng', hanzi: '绷', tone: 3, base: 'beng' },
  jin1: { pinyin: 'jīn', hanzi: '金', tone: 1, base: 'jin' },
  jing1: { pinyin: 'jīng', hanzi: '经', tone: 1, base: 'jing' },
  pin1: { pinyin: 'pīn', hanzi: '拼', tone: 1, base: 'pin' },
  ping1: { pinyin: 'pīng', hanzi: '乒', tone: 1, base: 'ping' },
  lin2: { pinyin: 'lín', hanzi: '林', tone: 2, base: 'lin' },
  ling2: { pinyin: 'líng', hanzi: '零', tone: 2, base: 'ling' },
  // u–ü
  nv3: { pinyin: 'nǚ', hanzi: '女', tone: 3, base: 'nv' },
  // ao–ou / ian–iang
  lao3: { pinyin: 'lǎo', hanzi: '老', tone: 3, base: 'lao' },
  lou3: { pinyin: 'lǒu', hanzi: '篓', tone: 3, base: 'lou' },
  hao3: { pinyin: 'hǎo', hanzi: '好', tone: 3, base: 'hao' },
  hou3: { pinyin: 'hǒu', hanzi: '吼', tone: 3, base: 'hou' },
  qian1: { pinyin: 'qiān', hanzi: '千', tone: 1, base: 'qian' },
  qiang1: { pinyin: 'qiāng', hanzi: '枪', tone: 1, base: 'qiang' },
  lian2: { pinyin: 'lián', hanzi: '连', tone: 2, base: 'lian' },
  liang2: { pinyin: 'liáng', hanzi: '良', tone: 2, base: 'liang' },
  // zh–z / ch–c
  zhao3: { pinyin: 'zhǎo', hanzi: '找', tone: 3, base: 'zhao' },
  cu1: { pinyin: 'cū', hanzi: '粗', tone: 1, base: 'cu' },
  // h–f / r–l / m–n / m–b / f–b / r–zh
  hu1: { pinyin: 'hū', hanzi: '呼', tone: 1, base: 'hu' },
  fu1: { pinyin: 'fū', hanzi: '夫', tone: 1, base: 'fu' },
  he2: { pinyin: 'hé', hanzi: '和', tone: 2, base: 'he' },
  fei1: { pinyin: 'fēi', hanzi: '飞', tone: 1, base: 'fei' },
  bei1: { pinyin: 'bēi', hanzi: '杯', tone: 1, base: 'bei' },
  ru4: { pinyin: 'rù', hanzi: '入', tone: 4, base: 'ru' },
  rao4: { pinyin: 'rào', hanzi: '绕', tone: 4, base: 'rao' },
  lao4: { pinyin: 'lào', hanzi: '烙', tone: 4, base: 'lao' },
  mi3: { pinyin: 'mǐ', hanzi: '米', tone: 3, base: 'mi' },
  bi3: { pinyin: 'bǐ', hanzi: '比', tone: 3, base: 'bi' },
  man4: { pinyin: 'màn', hanzi: '慢', tone: 4, base: 'man' },
  nan4: { pinyin: 'nàn', hanzi: '难', tone: 4, base: 'nan' },
  mo2: { pinyin: 'mó', hanzi: '磨', tone: 2, base: 'mo' },
  bo2: { pinyin: 'bó', hanzi: '伯', tone: 2, base: 'bo' },
  fu4: { pinyin: 'fù', hanzi: '父', tone: 4, base: 'fu' },
  // e–o / ie–üe
  huo2: { pinyin: 'huó', hanzi: '活', tone: 2, base: 'huo' },
  jie2: { pinyin: 'jié', hanzi: '结', tone: 2, base: 'jie' },
  jue2: { pinyin: 'jué', hanzi: '决', tone: 2, base: 'jue' },
  xu1: { pinyin: 'xū', hanzi: '需', tone: 1, base: 'xu' },

  // ── Extra high-value finals (expert pinyin curricula) ─────────────────────
  // an–en, ang–eng, ai–ei, uan–uang, eng–ong, iu–ou, iao–iu, un–ün.
  // Chart MP3s already ship under public/audio/syllables/; these entries give
  // Tone Gym display pinyin + a mono-syllable hanzi source for any re-bake.
  // an–en
  // (fan1/fen1, wan*/wen* already above)
  // ang–eng uses fang1/feng1 already above
  // ai–ei
  bai3: { pinyin: 'bǎi', hanzi: '百', tone: 3, base: 'bai' },
  bei3: { pinyin: 'běi', hanzi: '北', tone: 3, base: 'bei' },
  hai1: { pinyin: 'hāi', hanzi: '嗨', tone: 1, base: 'hai' },
  hei1: { pinyin: 'hēi', hanzi: '黑', tone: 1, base: 'hei' },
  mai3: { pinyin: 'mǎi', hanzi: '买', tone: 3, base: 'mai' },
  mei3: { pinyin: 'měi', hanzi: '美', tone: 3, base: 'mei' },
  // uan–uang
  guan1: { pinyin: 'guān', hanzi: '关', tone: 1, base: 'guan' },
  guang1: { pinyin: 'guāng', hanzi: '光', tone: 1, base: 'guang' },
  huan1: { pinyin: 'huān', hanzi: '欢', tone: 1, base: 'huan' },
  huang1: { pinyin: 'huāng', hanzi: '荒', tone: 1, base: 'huang' },
  wang1: { pinyin: 'wāng', hanzi: '汪', tone: 1, base: 'wang' },
  // eng–ong
  deng1: { pinyin: 'dēng', hanzi: '灯', tone: 1, base: 'deng' },
  leng3: { pinyin: 'lěng', hanzi: '冷', tone: 3, base: 'leng' },
  long3: { pinyin: 'lǒng', hanzi: '拢', tone: 3, base: 'long' },
  // iu–ou / iao–iu
  lou2: { pinyin: 'lóu', hanzi: '楼', tone: 2, base: 'lou' },
  jiao1: { pinyin: 'jiāo', hanzi: '交', tone: 1, base: 'jiao' },
  jiu1: { pinyin: 'jiū', hanzi: '纠', tone: 1, base: 'jiu' },
  you1: { pinyin: 'yōu', hanzi: '优', tone: 1, base: 'you' },
  // un–ün (spelling: after j/q/x, "un" is phonologically ün)
  cun1: { pinyin: 'cūn', hanzi: '村', tone: 1, base: 'cun' },
  qun2: { pinyin: 'qún', hanzi: '群', tone: 2, base: 'qun' },
  zun1: { pinyin: 'zūn', hanzi: '尊', tone: 1, base: 'zun' },
  jun1: { pinyin: 'jūn', hanzi: '军', tone: 1, base: 'jun' },
  xun1: { pinyin: 'xūn', hanzi: '熏', tone: 1, base: 'xun' },
  lun2: { pinyin: 'lún', hanzi: '轮', tone: 2, base: 'lun' },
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
  { id: 'ba', options: ['ba1', 'ba2', 'ba3', 'ba4'] },
  { id: 'yao', options: ['yao1', 'yao2', 'yao3', 'yao4'] },
  { id: 'fang', options: ['fang1', 'fang2', 'fang3', 'fang4'] },
  { id: 'xi', options: ['xi1', 'xi2', 'xi3', 'xi4'] },
  { id: 'wan', options: ['wan1', 'wan2', 'wan3', 'wan4'] },
  { id: 'qing', options: ['qing1', 'qing2', 'qing3', 'qing4'] },
  { id: 'xiang', options: ['xiang1', 'xiang2', 'xiang3', 'xiang4'] },
  { id: 'ji', options: ['ji1', 'ji2', 'ji3', 'ji4'] },
  { id: 'qi', options: ['qi1', 'qi2', 'qi3', 'qi4'] },
  { id: 'zhu', options: ['zhu1', 'zhu2', 'zhu3', 'zhu4'] },
];

// Sound sets — minimal pairs that isolate one initial or final at a fixed tone.
// `note` labels the contrast for the debrief line after answering.
// `options` is the canonical sample pair (Sound Map preview). Optional `frames`
// lists alternate same-contrast carriers so Tone Gym can rotate bases (e.g. d–t
// is not always dà/tà). When `frames` is omitted, the only frame is `options`.
export const SOUND_SETS = [
  {
    id: 'b-p', contrast: 'initial', note: 'b vs p', options: ['ba1', 'pa1'],
    frames: [['ba1', 'pa1'], ['bi1', 'pi1'], ['bu4', 'pu4'], ['ban1', 'pan1'], ['bao1', 'pao1']],
  },
  {
    id: 'd-t', contrast: 'initial', note: 'd vs t', options: ['da4', 'ta4'],
    frames: [['da4', 'ta4'], ['di1', 'ti1'], ['du1', 'tu1'], ['di4', 'ti4'], ['dao3', 'tao3'], ['dong1', 'tong1']],
  },
  {
    id: 'g-k', contrast: 'initial', note: 'g vs k', options: ['gan3', 'kan3'],
    frames: [['gan3', 'kan3'], ['gu3', 'ku3'], ['ge1', 'ke1'], ['gong1', 'kong1']],
  },
  {
    id: 'j-q', contrast: 'initial', note: 'j vs q', options: ['ji1', 'qi1'],
    frames: [['ji1', 'qi1'], ['ji4', 'qi4'], ['ju1', 'qu1'], ['jia1', 'qia1']],
  },
  {
    id: 'zh-ch', contrast: 'initial', note: 'zh vs ch', options: ['zha1', 'cha1'],
    frames: [['zha1', 'cha1'], ['zhu1', 'chu1'], ['zhe1', 'che1'], ['zhang1', 'chang1']],
  },
  {
    id: 'z-c', contrast: 'initial', note: 'z vs c', options: ['zai4', 'cai4'],
    frames: [['zai4', 'cai4'], ['zuo4', 'cuo4'], ['zi4', 'ci4'], ['zao3', 'cao3']],
  },
  {
    id: 's-sh', contrast: 'initial', note: 's vs sh', options: ['san1', 'shan1'],
    frames: [['san1', 'shan1'], ['su1', 'shu1'], ['sa1', 'sha1'], ['si1', 'shi1']],
  },
  {
    id: 'n-l', contrast: 'initial', note: 'n vs l', options: ['na4', 'la4'],
    frames: [['na4', 'la4'], ['ni3', 'li3'], ['nu3', 'lu3'], ['niu2', 'liu2'], ['nei4', 'lei4']],
  },
  {
    id: 'an-ang', contrast: 'final', note: '-an vs -ang', options: ['shan1', 'shang1'],
    frames: [['shan1', 'shang1'], ['ban1', 'bang1'], ['gan1', 'gang1'], ['fan1', 'fang1']],
  },
  {
    id: 'en-eng', contrast: 'final', note: '-en vs -eng', options: ['fen1', 'feng1'],
    frames: [['fen1', 'feng1'], ['men2', 'meng2'], ['ben3', 'beng3']],
  },
  {
    id: 'in-ing', contrast: 'final', note: '-in vs -ing', options: ['xin1', 'xing1'],
    frames: [['xin1', 'xing1'], ['jin1', 'jing1'], ['pin1', 'ping1'], ['lin2', 'ling2']],
  },
  {
    id: 'u-v', contrast: 'final', note: 'u vs ü', options: ['lu4', 'lv4'],
    frames: [['lu4', 'lv4'], ['nu3', 'nv3']],
  },
  // The palatal↔retroflex confusions (j/q/x vs zh/ch/sh) — the single hardest
  // initial contrast for most learners.
  {
    id: 'j-zh', contrast: 'initial', note: 'j vs zh', options: ['ji1', 'zhi1'],
    frames: [['ji1', 'zhi1'], ['ju1', 'zhu1']],
  },
  {
    id: 'q-ch', contrast: 'initial', note: 'q vs ch', options: ['qi1', 'chi1'],
    frames: [['qi1', 'chi1'], ['qu1', 'chu1']],
  },
  {
    id: 'x-sh', contrast: 'initial', note: 'x vs sh', options: ['xi1', 'shi1'],
    frames: [['xi1', 'shi1'], ['xu1', 'shu1']],
  },
  // Retroflex↔dental (zh/ch vs z/c) — the other classic tangle.
  {
    id: 'zh-z', contrast: 'initial', note: 'zh vs z', options: ['zhan4', 'zan4'],
    frames: [['zhan4', 'zan4'], ['zhao3', 'zao3']],
  },
  {
    id: 'ch-c', contrast: 'initial', note: 'ch vs c', options: ['cha1', 'ca1'],
    frames: [['cha1', 'ca1'], ['chu1', 'cu1']],
  },
  // h↔f and r↔l — frequent for many first-language backgrounds.
  {
    id: 'h-f', contrast: 'initial', note: 'h vs f', options: ['han4', 'fan4'],
    frames: [['han4', 'fan4'], ['hu1', 'fu1']],
  },
  {
    id: 'r-l', contrast: 'initial', note: 'r vs l', options: ['re4', 'le4'],
    frames: [['re4', 'le4'], ['ru4', 'lu4'], ['rao4', 'lao4']],
  },
  // Two more useful finals: the -ao/-ou back-vowel glide and the -ian/-iang nasal.
  {
    id: 'ao-ou', contrast: 'final', note: '-ao vs -ou', options: ['dao4', 'dou4'],
    frames: [['dao4', 'dou4'], ['lao3', 'lou3'], ['hao3', 'hou3']],
  },
  {
    id: 'ian-iang', contrast: 'final', note: '-ian vs -iang', options: ['xian1', 'xiang1'],
    frames: [['xian1', 'xiang1'], ['qian1', 'qiang1'], ['lian2', 'liang2']],
  },
  // Complete the 21-initial inventory: m was the only initial with no contrast
  // pair. m–n (the nasal pair) gives it coverage; m–b and f–b add bilabial/
  // labiodental density; r–zh is extra retroflex exposure (r was thin too).
  {
    id: 'm-n', contrast: 'initial', note: 'm vs n', options: ['ma4', 'na4'],
    frames: [['ma4', 'na4'], ['mi3', 'ni3'], ['man4', 'nan4']],
  },
  {
    id: 'm-b', contrast: 'initial', note: 'm vs b', options: ['ma1', 'ba1'],
    frames: [['ma1', 'ba1'], ['mi3', 'bi3'], ['mo2', 'bo2']],
  },
  {
    id: 'f-b', contrast: 'initial', note: 'f vs b', options: ['fa1', 'ba1'],
    frames: [['fa1', 'ba1'], ['fu4', 'bu4'], ['fei1', 'bei1']],
  },
  {
    id: 'r-zh', contrast: 'initial', note: 'r vs zh', options: ['re4', 'zhe4'],
    frames: [['re4', 'zhe4'], ['ru4', 'zhu4']],
  },
  // High-value final confusions. The two "i" sounds (buzzing apical -i after
  // sh/zh/ch/r/z/c/s vs the front "ee" -i after j/q/x) can't form a true minimal
  // pair — the vowel quality is bound to its initial — so this honestly pairs a
  // retroflex syllable against a palatal one to expose the two vowels.
  {
    id: 'i-retroflex', contrast: 'final', note: 'retroflex -i vs front -i', options: ['shi1', 'xi1'],
    frames: [['shi1', 'xi1'], ['zhi1', 'ji1'], ['chi1', 'qi1']],
  },
  {
    id: 'e-o', contrast: 'final', note: '-e vs -uo', options: ['ge1', 'guo1'],
    frames: [['ge1', 'guo1'], ['he2', 'huo2']],
  },
  {
    id: 'ie-ue', contrast: 'final', note: '-ie vs -üe', options: ['xie2', 'xue2'],
    frames: [['xie2', 'xue2'], ['jie2', 'jue2']],
  },
  // ── Expert-backed final gaps ───────────────────────────────────────────────
  // Pinyin curricula (front vs back nasals; compound glides) stress these next.
  // an–en / ang–eng: vowel quality inside the same n/ng family (beyond pure n↔ng).
  {
    id: 'an-en', contrast: 'final', note: '-an vs -en', options: ['fan1', 'fen1'],
    frames: [['fan1', 'fen1'], ['wan1', 'wen1'], ['wan2', 'wen2'], ['wan4', 'wen4']],
  },
  {
    id: 'ang-eng', contrast: 'final', note: '-ang vs -eng', options: ['fang1', 'feng1'],
    frames: [['fang1', 'feng1']],
  },
  // ai–ei: open vs close front diphthong (百/北, 黑/嗨).
  {
    id: 'ai-ei', contrast: 'final', note: '-ai vs -ei', options: ['bai3', 'bei3'],
    frames: [['bai3', 'bei3'], ['hai1', 'hei1'], ['mai3', 'mei3']],
  },
  // uan–uang: the u-glide n/ng pair (completes an/ang · ian/iang · uan/uang).
  {
    id: 'uan-uang', contrast: 'final', note: '-uan vs -uang', options: ['guan1', 'guang1'],
    frames: [['guan1', 'guang1'], ['huan1', 'huang1']],
  },
  // eng–ong: two back nasals English speakers collapse (灯/东, 冷/拢).
  {
    id: 'eng-ong', contrast: 'final', note: '-eng vs -ong', options: ['deng1', 'dong1'],
    frames: [['deng1', 'dong1'], ['leng3', 'long3']],
  },
  // iu–ou / iao–iu: high-front glide finals (楼/留, 交/纠).
  {
    id: 'iu-ou', contrast: 'final', note: '-iu vs -ou', options: ['liu2', 'lou2'],
    frames: [['liu2', 'lou2']],
  },
  {
    id: 'iao-iu', contrast: 'final', note: '-iao vs -iu', options: ['jiao1', 'jiu1'],
    frames: [['jiao1', 'jiu1']],
  },
  // un–ün: rounded back vs front nasal. True same-initial pairs are rare in the
  // chart (lün/nün thin); we use common carriers that isolate the vowel colour
  // (村 cūn vs 群 qún; 尊 zūn vs 军 jūn) — still the contrast every textbook drills.
  {
    id: 'un-un-front', contrast: 'final', note: '-un vs -ün', options: ['cun1', 'qun2'],
    frames: [['cun1', 'qun2'], ['zun1', 'jun1']],
  },
];

/** Distant pairs (fā/bā). Never auto-suggest; they make the daily path trivial. */
export const TRIVIAL_SOUND_SET_IDS = ['f-b', 'm-b'];

/** One hard contrast per initial so 边 doesn't inherit f vs b. */
export const CANONICAL_INITIAL_CONTRAST = {
  b: 'b-p', p: 'b-p',
  m: 'm-n', n: 'n-l',
  f: 'h-f', h: 'h-f',
  d: 'd-t', t: 'd-t',
  g: 'g-k', k: 'g-k',
  j: 'j-q', q: 'j-q', x: 'x-sh',
  zh: 'zh-z', z: 'zh-z',
  ch: 'ch-c', c: 'ch-c',
  sh: 's-sh', s: 's-sh',
  r: 'r-l', l: 'n-l',
};

/** Minimal-pair frames for a sound set (`frames` or a single `[options]`). */
export function soundSetFrames(set) {
  if (!set) return [];
  if (Array.isArray(set.frames) && set.frames.length > 0) return set.frames;
  return set.options ? [set.options] : [];
}

/** Every syllable id that appears in any frame of a set. */
export function soundSetAllIds(set) {
  return [...new Set(soundSetFrames(set).flat())];
}

// Every syllable id referenced by a set — the generation script's work list.
export const ALL_SYLLABLE_IDS = Object.keys(SYLLABLES);

// ── Tone-pair words: the advanced unit ──────────────────────────────────────
// Two-syllable HSK 1–2 words drilled for their TONE CONTOUR pattern. The learner
// hears the whole word and picks the contour pair (e.g. "dipping + falling"), not
// pinyin — so, like the single-syllable sets, no vocabulary knowledge helps, only
// the ear. Audio is one recording per word, keyed `pair-<id>` (see
// scripts/generate-syllable-audio.mjs).
//
// `pattern` is the CITATION tone pair (what the tones "are"), NOT the surface
// pronunciation: 你好 is '3-3' even though a 3-3 sequence is spoken 2-3 (third-tone
// sandhi). Words whose first third tone shifts get `sandhi: true` so the drill can
// explain it and the foil picker can avoid offering an audibly identical '2-3'.
//
// Every one of the 20 patterns (first tone 1–4 × second tone 1–4 or neutral 0) is
// covered by 2 words. Neutral-second words use genuinely toneless second
// syllables (妈妈, 朋友, 我们, 谢谢…). `id` is the lowercase, tone-stripped ascii.
export const TONE_PAIRS = [
  // 1-x
  { id: 'jintian', hanzi: '今天', pinyin: 'jīn tiān', pattern: '1-1' },
  { id: 'feiji', hanzi: '飞机', pinyin: 'fēi jī', pattern: '1-1' },
  { id: 'zhongguo', hanzi: '中国', pinyin: 'zhōng guó', pattern: '1-2' },
  { id: 'huanying', hanzi: '欢迎', pinyin: 'huān yíng', pattern: '1-2' },
  { id: 'shenti', hanzi: '身体', pinyin: 'shēn tǐ', pattern: '1-3' },
  { id: 'zhongwu', hanzi: '中午', pinyin: 'zhōng wǔ', pattern: '1-3' },
  { id: 'yiyuan', hanzi: '医院', pinyin: 'yī yuàn', pattern: '1-4' },
  { id: 'tianqi', hanzi: '天气', pinyin: 'tiān qì', pattern: '1-4' },
  { id: 'mama', hanzi: '妈妈', pinyin: 'mā ma', pattern: '1-0' },
  { id: 'gege', hanzi: '哥哥', pinyin: 'gē ge', pattern: '1-0' },
  // 2-x
  { id: 'mingtian', hanzi: '明天', pinyin: 'míng tiān', pattern: '2-1' },
  { id: 'fangjian', hanzi: '房间', pinyin: 'fáng jiān', pattern: '2-1' },
  { id: 'xuexi', hanzi: '学习', pinyin: 'xué xí', pattern: '2-2' },
  { id: 'huida', hanzi: '回答', pinyin: 'huí dá', pattern: '2-2' },
  { id: 'niunai', hanzi: '牛奶', pinyin: 'niú nǎi', pattern: '2-3' },
  { id: 'cidian', hanzi: '词典', pinyin: 'cí diǎn', pattern: '2-3' },
  { id: 'jieri', hanzi: '节日', pinyin: 'jié rì', pattern: '2-4' },
  { id: 'ranhou', hanzi: '然后', pinyin: 'rán hòu', pattern: '2-4' },
  { id: 'pengyou', hanzi: '朋友', pinyin: 'péng you', pattern: '2-0' },
  { id: 'shihou', hanzi: '时候', pinyin: 'shí hou', pattern: '2-0' },
  // 3-x
  { id: 'laoshi', hanzi: '老师', pinyin: 'lǎo shī', pattern: '3-1' },
  { id: 'shouji', hanzi: '手机', pinyin: 'shǒu jī', pattern: '3-1' },
  { id: 'qichuang', hanzi: '起床', pinyin: 'qǐ chuáng', pattern: '3-2' },
  { id: 'yuyan', hanzi: '语言', pinyin: 'yǔ yán', pattern: '3-2' },
  { id: 'nihao', hanzi: '你好', pinyin: 'nǐ hǎo', pattern: '3-3', sandhi: true },
  { id: 'shuiguo', hanzi: '水果', pinyin: 'shuǐ guǒ', pattern: '3-3', sandhi: true },
  { id: 'kaoshi', hanzi: '考试', pinyin: 'kǎo shì', pattern: '3-4' },
  { id: 'dasuan', hanzi: '打算', pinyin: 'dǎ suàn', pattern: '3-4' },
  { id: 'women', hanzi: '我们', pinyin: 'wǒ men', pattern: '3-0' },
  { id: 'xihuan', hanzi: '喜欢', pinyin: 'xǐ huan', pattern: '3-0' },
  // 4-x
  { id: 'shangban', hanzi: '上班', pinyin: 'shàng bān', pattern: '4-1' },
  { id: 'mianbao', hanzi: '面包', pinyin: 'miàn bāo', pattern: '4-1' },
  { id: 'daxue', hanzi: '大学', pinyin: 'dà xué', pattern: '4-2' },
  { id: 'lianxi', hanzi: '练习', pinyin: 'liàn xí', pattern: '4-2' },
  { id: 'diannao', hanzi: '电脑', pinyin: 'diàn nǎo', pattern: '4-3' },
  { id: 'hanyu', hanzi: '汉语', pinyin: 'hàn yǔ', pattern: '4-3' },
  { id: 'zaijian', hanzi: '再见', pinyin: 'zài jiàn', pattern: '4-4' },
  { id: 'xianzai', hanzi: '现在', pinyin: 'xiàn zài', pattern: '4-4' },
  { id: 'xiexie', hanzi: '谢谢', pinyin: 'xiè xie', pattern: '4-0' },
  { id: 'baba', hanzi: '爸爸', pinyin: 'bà ba', pattern: '4-0' },
];

// Tone-contour names (guides / long copy). Map + Gym tiles use TONE_ARROW instead.
export const CONTOUR = { 0: 'neutral', 1: 'high', 2: 'rising', 3: 'dipping', 4: 'falling' };

// Contour marks — Sounds map + Tone Gym pair options (no digits / no “falling + …”).
// 1 level →  2 rise ↗  3 dip ↺  4 fall ↘  0 light ·
export const TONE_ARROW = {
  0: '·',
  1: '→',
  2: '↗',
  3: '↺',
  4: '↘',
};

/** Arrow pair for a pattern like '4-2' → '↘ ↗'. Optional spoken sandhi (3-3 → 2-3). */
export function patternArrows(pattern, { spoken = false } = {}) {
  const parts = String(pattern).split('-').map((t) => Number(t));
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) {
    return String(pattern);
  }
  const [a, b] = parts;
  if (spoken && a === 3 && b === 3) {
    return `${TONE_ARROW[2]} ${TONE_ARROW[3]}`;
  }
  return parts.map((t) => TONE_ARROW[t] ?? t).join(' ');
}

// 'dipping + falling' from '3-4'. Kept for plain-language focus captions / guides.
// Unknown tones fall back to the raw digit.
export function patternLabel(pattern) {
  return String(pattern)
    .split('-')
    .map((t) => CONTOUR[t] ?? t)
    .join(' + ');
}

// The distinct patterns present in TONE_PAIRS (all 20). The pair-trial foil picker
// draws wrong-answer contours from here.
export const PAIR_PATTERNS = [...new Set(TONE_PAIRS.map((p) => p.pattern))];
