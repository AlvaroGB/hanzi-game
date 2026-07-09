// ============================================================
// CURATED REGISTER / NEAR-SYNONYM PAIRS
// ============================================================
// Each item is a "which word actually fits here?" question built around the
// classic HSK 1–3 register, politeness and near-synonym confusions — the pairs
// that are translated the same in a dictionary but are NOT interchangeable in
// use (你/您, 二/两, 会/能/可以, 还是/或者, 一点儿/有点儿, 再/又, 几/多少…).
//
// Field meanings:
//   anchorHanzi   the in-scope vocab headword this item attaches to; the drill
//                 runner surfaces the item once this word has been studied.
//                 ALWAYS an existing HSK 1–3 hanzi in hsk-vocabulary.json.
//   context       a short, natural Chinese prompt with a ＿＿ blank showing the
//                 situation. Uses only HSK 1–3 characters. Exactly ONE option fits.
//   options       2–3 hanzi choices, ALL existing HSK 1–3 vocab, incl. the answer.
//   correctHanzi  the option that belongs (must be one of options).
//   note          one-line learner explanation of the register/usage distinction.
//
// Blank placeholder is ＿＿ (fullwidth), matching collocations.js.
// Notes are English-only, same as collocations.js.
// ============================================================

export const REGISTER_PAIRS = [

  // ── Politeness: 你 vs 您 ──────────────────────────────────────────────────
  {
    anchorHanzi: '您',
    context: '对老师说：“＿＿好！”',
    options: ['你', '您'],
    correctHanzi: '您',
    note: '您 = polite "you" (elders, teachers, strangers); 你 = plain "you" — addressing a teacher uses 您',
  },

  // ── Counting: 二 vs 两 ──────────────────────────────────────────────────────
  {
    anchorHanzi: '两',
    context: '我家有＿＿个人。',
    options: ['二', '两'],
    correctHanzi: '两',
    note: '两 = two before a measure word (两个, 两本); 二 is the bare digit — before 个 you must use 两',
  },
  {
    anchorHanzi: '两',
    context: '这个苹果＿＿块钱。',
    options: ['二', '两'],
    correctHanzi: '两',
    note: '两 goes before the money measure word 块 (两块钱); 二块 is wrong — quantities of currency use 两',
  },
  {
    anchorHanzi: '二',
    context: '他今年十＿＿岁。',
    options: ['二', '两'],
    correctHanzi: '二',
    note: '二 is the digit inside a compound number (十二 = twelve); 两 is only for "two of something" — 十两 is wrong',
  },

  // ── Ability & permission: 会 / 能 / 可以 ──────────────────────────────────
  {
    anchorHanzi: '会',
    context: '我姐姐＿＿开车。',
    options: ['会', '能'],
    correctHanzi: '会',
    note: '会 = can (a learned skill you acquired); 能 = can (circumstance allows) — driving is a learned skill, so 会',
  },
  {
    anchorHanzi: '能',
    context: '我今天太忙，不＿＿去。',
    options: ['会', '能'],
    correctHanzi: '能',
    note: '能 = can (circumstances permit); 会 = know how to — being free to go is a matter of circumstance, so 能',
  },
  {
    anchorHanzi: '可以',
    context: '你＿＿用我的电脑。',
    options: ['可以', '会'],
    correctHanzi: '可以',
    note: '可以 = may / be allowed to (permission); 会 = know how to (skill) — granting permission uses 可以',
  },

  // ── "Or": 还是 (questions) vs 或者 (statements) ────────────────────────────
  {
    anchorHanzi: '还是',
    context: '我们今天去＿＿明天去？',
    options: ['还是', '或者'],
    correctHanzi: '还是',
    note: '还是 = or (offering a choice inside a question); 或者 = or (in statements) — this is a question, so 还是',
  },
  {
    anchorHanzi: '或者',
    context: '晚上看电影＿＿看电视都行。',
    options: ['还是', '或者'],
    correctHanzi: '或者',
    note: '或者 = or (listing options in a statement); 还是 = or (in questions) — a statement of options uses 或者',
  },

  // ── Degree: 一点儿 vs 有点儿 ─────────────────────────────────────────────
  {
    anchorHanzi: '一点儿',
    context: '我想喝＿＿水。',
    options: ['一点儿', '有点儿'],
    correctHanzi: '一点儿',
    note: '一点儿 = a little (a small amount of something, before a noun); 有点儿 cannot introduce an object like this',
  },
  {
    anchorHanzi: '有点儿',
    context: '今天＿＿冷。',
    options: ['一点儿', '有点儿'],
    correctHanzi: '有点儿',
    note: '有点儿 + adj = a bit (often an unwelcome degree: 有点儿冷); 一点儿 follows the adj (冷一点儿), it cannot precede it',
  },

  // ── "Again": 再 (future) vs 又 (past) ─────────────────────────────────────
  {
    anchorHanzi: '再',
    context: '明天＿＿来吧。',
    options: ['再', '又'],
    correctHanzi: '再',
    note: '再 = again for an action still to come (future/suggested); 又 = again for something already repeated — a future invite uses 再',
  },
  {
    anchorHanzi: '又',
    context: '他昨天＿＿来了。',
    options: ['再', '又'],
    correctHanzi: '又',
    note: '又 = again for a repetition that already happened (with 了); 再 is for the future — a past repeat uses 又',
  },

  // ── Quantity questions: 几 vs 多少 ────────────────────────────────────────
  {
    anchorHanzi: '几',
    context: '你要买＿＿个苹果？',
    options: ['几', '多少'],
    correctHanzi: '几',
    note: '几 asks "how many" for small counts (usually under ten) and takes a measure word; 多少 is for larger/open amounts',
  },
  {
    anchorHanzi: '多少',
    context: '这些苹果＿＿钱？',
    options: ['几', '多少'],
    correctHanzi: '多少',
    note: '多少 asks "how much/many" for large or unknown amounts (and prices, no measure word); 几 is for small countable numbers',
  },

  // ── Date word: 号 (spoken date) vs the time word 点 ───────────────────────
  {
    anchorHanzi: '号',
    context: '今天是六月九＿＿。',
    options: ['号', '点'],
    correctHanzi: '号',
    note: '号 = day of the month in speech (六月九号); 点 = o\'clock (a time of day) — a calendar date uses 号',
  },
];
