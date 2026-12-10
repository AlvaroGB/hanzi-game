// starterWords.js — curated "first words" for newcomer onboarding.
//
// Purpose: orders the fresh-word bucket for newcomers in Study's Smart Mix so a
// brand-new learner meets the friendliest, highest-utility HSK1 vocabulary first.
// Degrade-back (falling out of the starter phase once itemsStudied grows) is
// handled by the Study engine; this list is content-owned and only defines WHICH
// words and in WHAT order.
//
// The order is tuned so the five hand-written micro-tales at the front of
// ../stories.json (micro-thanks, micro-name, micro-busy, micro-cafe, micro-bye)
// reach the 80% tale-unlock threshold at roughly 8 / 15 / 22 / 25 / 29 words
// studied — a learner reads a real little dialogue in the first sessions.
// Every word those tales use is on this list, so closing a micro-tale (which
// marks its words seen) never credits words outside the starter set. If you
// reorder or trim this list, re-check the unlock points and keep that invariant.
//
// Every id below is a real, verified entry in ../hsk-vocabulary.json with hsk: 1
// (see starterWords.test.js). All ids use the meaning-based id scheme. Note 你好
// is not a standalone vocab entry (learners meet 你 and 好 individually).

export const STARTER_WORD_IDS = [
  // Tale 1 "谢谢！" — greeting, thanks, goodbye (unlocks at ~8)
  '谢谢',   // thank you
  '不客气', // you're welcome
  '再见',   // goodbye
  '我',     // I
  '你',     // you
  '好',     // good
  '吗',     // question particle
  '喝',     // to drink
  '茶',     // tea

  // Tale 2 "我叫大山" — introducing yourself (unlocks at ~15)
  '是',     // to be
  '呢',     // and you?
  '对不起', // sorry
  '叫',     // to call (be called)
  '学生',   // student
  '老师',   // teacher

  // Tale 3 "你忙吗？" — "are you busy? / me too" (unlocks at ~22)
  '很', // very
  '忙', // busy
  '也', // too
  '不', // not
  '她', // she
  '一', // one
  '他', // he
  '大', // big       (大山 "Dashan", the micro-tales' student)
  '山', // mountain

  // Tale 4 "喝什么？" — ordering at a café (unlocks at ~25)
  '什么',  // what
  '杯_mw', // measure word for cups (一杯茶)
  '水',    // water

  // Tale 5 "明天见！" — saying goodbye (unlocks at ~29)
  '明天', // tomorrow
  '回家', // to go home
  '见',   // to see (明天见)
  '了',   // change-of-state particle (我回家了)

  // Rest of 一..十
  '二', // two
  '三', // three
  '四', // four
  '五', // five
  '六', // six
  '七', // seven
  '八', // eight
  '九', // nine
  '十', // ten
];

// First-week lists for someone who *starts* at HSK 2 or 3 (empty SRS, focus
// floor only). Same job as STARTER_WORD_IDS — not a skip of the unlock ladder.
export const STARTER_WORD_IDS_HSK2 = [
  '因为', '但是', '已经', '可以', '为什么',
  '便宜', '公司', '帮助_help_v', '快乐', '意思',
  '问题', '音乐',
];

export const STARTER_WORD_IDS_HSK3 = [
  '其实', '需要', '几乎', '终于', '关于',
  '发生', '决定_decide', '环境', '文化', '经验_experience_n',
  '城市', '总是', '美丽', '游泳', '值得',
];

/** Starters for the levels this sitting may actually serve. */
export function starterIdsForLevels(hskLevels) {
  const allowed = (Array.isArray(hskLevels) ? hskLevels : [1])
    .map((n) => Number(n))
    .filter((n) => n >= 1 && n <= 3);
  const focus = allowed.length ? Math.max(...allowed) : 1;
  if (focus >= 3) return STARTER_WORD_IDS_HSK3;
  if (focus >= 2) return STARTER_WORD_IDS_HSK2;
  return STARTER_WORD_IDS;
}
