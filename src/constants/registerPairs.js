// ============================================================
// CURATED REGISTER / NEAR-SYNONYM PAIRS
// ============================================================
// Each item is a "which word actually fits here?" question built around the
// classic HSK 1–3 register, politeness and near-synonym confusions — the pairs
// that are translated the same in a dictionary but are NOT interchangeable in
// use (你/您, 二/两, 会/能/可以, 还是/或者, 一点儿/有点儿, 再/又, 几/多少, 就/才,
// 知道/认识, 没/不, 从/离, 的/地/得, 有/在, 请/让, 姓/叫…).
//
// THE BAR FOR ADDING AN ITEM: exactly ONE option may fit the context. A native
// speaker has to REJECT the other option(s) outright, not merely prefer the
// answer. If you can't build a context that forces the answer, the pair isn't
// a register question — it's two interchangeable words, and shipping it teaches
// the learner that a correct answer is wrong. Some distinctions only force in
// ONE direction (也/都: 我都是学生 is impossible, but 也 can slip into almost any
// 都 context) — those get a single item, not a symmetric pair.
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
  {
    anchorHanzi: '你',
    context: '对小朋友说：“＿＿叫什么名字？”',
    options: ['你', '您'],
    correctHanzi: '你',
    note: '你 = plain "you" for friends, children and people your own age; 您 is kept for elders and superiors — using 您 with a small child sounds wrong',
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
  {
    anchorHanzi: '两',
    context: '现在是＿＿点半。',
    options: ['二', '两'],
    correctHanzi: '两',
    note: 'Clock hours use 两 (两点 = 2 o\'clock); 二 only appears inside a longer number like 十二点 — 二点 is never said',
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
  {
    anchorHanzi: '会',
    context: '明天＿＿下雨吗？',
    options: ['会', '能'],
    correctHanzi: '会',
    note: '会 = will / is likely to happen (a prediction about the future); 能 = is able to — you predict rain with 会, never 能',
  },
  {
    anchorHanzi: '能',
    context: '我的手疼，不＿＿写字。',
    options: ['能', '会'],
    correctHanzi: '能',
    note: '不能 = can\'t right now (something is in the way); 不会写字 would mean "I never learned to write" — a hurt hand blocks the ability, so 不能',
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
  {
    anchorHanzi: '一点儿',
    context: '老师，请说慢＿＿。',
    options: ['一点儿', '有点儿'],
    correctHanzi: '一点儿',
    note: '一点儿 goes AFTER the adjective to soften a request (慢一点儿 = a bit slower); 有点儿 can only stand before an adjective',
  },
  {
    anchorHanzi: '有点儿',
    context: '这件衣服＿＿贵，我不买了。',
    options: ['有点儿', '一点儿'],
    correctHanzi: '有点儿',
    note: '有点儿 + adj flags something you are not happy about (有点儿贵 = a bit too pricey); 一点儿贵 is not said',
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
  {
    anchorHanzi: '再',
    context: '我没听清楚，请＿＿说一遍。',
    options: ['再', '又'],
    correctHanzi: '再',
    note: '再 = again for a repeat you are asking for (it hasn\'t happened yet); 又 can only report a repeat that already took place',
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
  {
    anchorHanzi: '多少',
    context: '你们班有＿＿学生？',
    options: ['多少', '几'],
    correctHanzi: '多少',
    note: '多少 can stand straight before the noun (多少学生); 几 always needs a measure word (几个学生), so bare 几学生 is wrong',
  },

  // ── Date word: 号 (spoken date) vs the time word 点 ───────────────────────
  {
    anchorHanzi: '号',
    context: '今天是六月九＿＿。',
    options: ['号', '点'],
    correctHanzi: '号',
    note: '号 = day of the month in speech (六月九号); 点 = o\'clock (a time of day) — a calendar date uses 号',
  },
  {
    anchorHanzi: '点',
    context: '我们下午三＿＿见。',
    options: ['点', '号'],
    correctHanzi: '点',
    note: '点 = o\'clock (三点 = 3:00); 号 is the day of the month — an appointment time takes 点',
  },

  // ── Sound-alikes: 在 (place / ongoing) vs 再 (again, later) ────────────────
  {
    anchorHanzi: '在',
    context: '爸爸＿＿家看电视。',
    options: ['在', '再'],
    correctHanzi: '在',
    note: '在 marks where something happens (在家 = at home); 再 means "again" and can never introduce a place',
  },
  {
    anchorHanzi: '再',
    context: '今天太晚了，我们明天＿＿去吧。',
    options: ['再', '在'],
    correctHanzi: '再',
    note: '再 = then/again for an action pushed to later (明天再去); 在 marks a location and carries no "later" meaning',
  },

  // ── Motion: 到 (arrive at) vs 去 (go) ──────────────────────────────────────
  {
    anchorHanzi: '到',
    context: '我每天六点＿＿家。',
    options: ['到', '去'],
    correctHanzi: '到',
    note: '到 = to arrive somewhere (到家 = get home); 去 is "go (away) to", and Chinese never says 去家 — it is 回家 or 到家',
  },
  {
    anchorHanzi: '去',
    context: '晚上我要＿＿买东西。',
    options: ['去', '到'],
    correctHanzi: '去',
    note: '去 + verb = go and do something (去买东西); 到 must be followed by a place, so it cannot sit straight before a verb',
  },

  // ── Knowing: 知道 (a fact) vs 认识 (a person) ──────────────────────────────
  {
    anchorHanzi: '知道',
    context: '你＿＿他家在哪儿吗？',
    options: ['知道', '认识'],
    correctHanzi: '知道',
    note: '知道 = to know a fact or piece of information; 认识 = to be acquainted with a person or a character, so it cannot take "where his home is"',
  },
  {
    anchorHanzi: '认识',
    context: '我和他是在学校＿＿的。',
    options: ['认识', '知道'],
    correctHanzi: '认识',
    note: '认识 = to get to know someone (it can happen at a time and place); 知道 only means knowing OF something and never describes meeting a person',
  },

  // ── Timing: 就 (earlier than expected) vs 才 (later than expected) ─────────
  {
    anchorHanzi: '才',
    context: '电影七点开始，他八点＿＿来。',
    options: ['才', '就'],
    correctHanzi: '才',
    note: '才 = only then, marking something as later than expected; 就 marks it as early — arriving after the film starts is late, so 才',
  },
  {
    anchorHanzi: '就',
    context: '电影八点开始，他六点＿＿来了。',
    options: ['就', '才'],
    correctHanzi: '就',
    note: '就 = as early as, marking something sooner than expected (and it takes 了); 才 would call him late, which six o\'clock is not',
  },
  {
    anchorHanzi: '才',
    context: '这本书我看了一个月＿＿看完。',
    options: ['才', '就'],
    correctHanzi: '才',
    note: 'After a long stretch of time, 才 says it took longer than it should have; 就 would mean it was quick, which a whole month is not',
  },
  {
    anchorHanzi: '就',
    context: '这本书我一天＿＿看完了。',
    options: ['就', '才'],
    correctHanzi: '就',
    note: 'After a short stretch of time, 就 says it went faster than expected; 才 claims it was slow, and 才 does not take 了 like this',
  },

  // ── Direction of learning: 教 (teach) vs 学 (learn) ────────────────────────
  {
    anchorHanzi: '教',
    context: '张老师＿＿我们中文。',
    options: ['教', '学'],
    correctHanzi: '教',
    note: '教 = to teach, and it takes both a learner and a subject (教我们中文); 学 = to learn and can never take a student as its object',
  },
  {
    anchorHanzi: '学',
    context: '我跟他＿＿中文。',
    options: ['学', '教'],
    correctHanzi: '学',
    note: '跟…学 = to learn from someone; 教 runs the other way (he teaches me), so 跟他教 is impossible',
  },

  // ── Apology register: 对不起 vs 不好意思 ──────────────────────────────────
  {
    anchorHanzi: '不好意思',
    context: '第一次唱歌，他有点儿＿＿。',
    options: ['不好意思', '对不起'],
    correctHanzi: '不好意思',
    note: '不好意思 also means "embarrassed" and works as an adjective after 有点儿; 对不起 is only an apology and cannot describe a feeling',
  },
  {
    anchorHanzi: '对不起',
    context: '他做错了事，对老师说：“＿＿。”',
    options: ['对不起', '不好意思'],
    correctHanzi: '对不起',
    note: '对不起 is the real apology for a real fault; 不好意思 is the light "excuse me / my bad" for small things and is too casual here',
  },

  // ── Asking politely: 请问 vs 问 ───────────────────────────────────────────
  {
    anchorHanzi: '请问',
    context: '＿＿，你们几点上课？',
    options: ['请问', '问'],
    correctHanzi: '请问',
    note: '请问 is the polite opener before asking a stranger something; 问 is the plain verb "to ask" and cannot open a sentence this way',
  },
  {
    anchorHanzi: '问',
    context: '他＿＿了我三个问题。',
    options: ['问', '请问'],
    correctHanzi: '问',
    note: '问 is the verb, so it takes 了 and objects (问了我三个问题); 请问 is a fixed polite phrase that never takes 了',
  },

  // ── Wanting: 要 (want / will) vs 想 (would like / miss) ────────────────────
  {
    anchorHanzi: '要',
    context: '我＿＿一杯水，谢谢。',
    options: ['要', '想'],
    correctHanzi: '要',
    note: '要 = to want something, so it takes a noun directly (要一杯水); 想 needs a verb after it (想喝一杯水) and cannot take a thing on its own',
  },
  {
    anchorHanzi: '想',
    context: '我很＿＿我妈妈。',
    options: ['想', '要'],
    correctHanzi: '想',
    note: '想 also means to miss someone, and like other feelings it takes 很; 要 is a plain "want" and never follows 很',
  },

  // ── Modals: 应该 (should / probably) vs 要 (will / need to) ────────────────
  {
    anchorHanzi: '应该',
    context: '他每天都来，今天＿＿也会来。',
    options: ['应该', '要'],
    correctHanzi: '应该',
    note: '应该 also means "should / probably" for a reasonable guess; 要 states a plan or a need and cannot stand before 也会 like this',
  },

  // ── Groups: 大家 (everyone) vs 我们 (we) ───────────────────────────────────
  {
    anchorHanzi: '大家',
    context: '老师说：“＿＿好，我们开始上课。”',
    options: ['大家', '我们'],
    correctHanzi: '大家',
    note: '大家 = everyone, the word you use to greet a group; 我们 = we (including yourself), so 我们好 is not a greeting',
  },
  {
    anchorHanzi: '我们',
    context: '＿＿两个人一起去。',
    options: ['我们', '大家'],
    correctHanzi: '我们',
    note: '我们 can be counted (我们两个人); 大家 already means "everybody" as a whole and never takes a number after it',
  },

  // ── Imminence: 就要 (takes a time word) vs 快要 (does not) ─────────────────
  {
    anchorHanzi: '就要',
    context: '他明天＿＿走了。',
    options: ['就要', '快要'],
    correctHanzi: '就要',
    note: '就要 can follow a stated time (明天就要走了); 快要 never takes one — 明天快要走了 is wrong',
  },

  // ── Adding vs sweeping: 也 (too) vs 都 (all) ──────────────────────────────
  {
    anchorHanzi: '也',
    context: '他是学生，我＿＿是学生。',
    options: ['也', '都'],
    correctHanzi: '也',
    note: '也 = too, adding one more person to the same fact; 都 = all and needs a plural subject, so 我都是学生 makes no sense',
  },

  // ── Question words: 怎么 (how + verb) vs 怎么样 (how is it?) ───────────────
  {
    anchorHanzi: '怎么',
    context: '这个字＿＿写？',
    options: ['怎么', '怎么样'],
    correctHanzi: '怎么',
    note: '怎么 asks HOW an action is done and comes before the verb (怎么写); 怎么样 cannot take a verb after it',
  },
  {
    anchorHanzi: '怎么样',
    context: '今天的天气＿＿？',
    options: ['怎么样', '怎么'],
    correctHanzi: '怎么样',
    note: '怎么样 asks "how is it?" and stands alone at the end of the question; 怎么 must be followed by a verb',
  },

  // ── Space: 离 (distance between) vs 从 (starting point) ────────────────────
  {
    anchorHanzi: '离',
    context: '我家＿＿学校很近。',
    options: ['离', '从'],
    correctHanzi: '离',
    note: '离 measures the gap between two places (离学校很近); 从 marks where movement starts and cannot express distance',
  },
  {
    anchorHanzi: '从',
    context: '＿＿我家到学校要走十分钟。',
    options: ['从', '离'],
    correctHanzi: '从',
    note: '从…到… traces a route from one point to another; 离 pairs with 近/远, never with 到',
  },

  // ── Negation: 没 (didn\'t happen) vs 不 (won\'t / doesn\'t) ────────────────
  {
    anchorHanzi: '没',
    context: '我昨天＿＿去学校。',
    options: ['没', '不'],
    correctHanzi: '没',
    note: '没 negates something that did not happen in the past; 不 negates the present, the future or a habit — 昨天不去 is wrong',
  },
  {
    anchorHanzi: '不',
    context: '我明天＿＿去学校。',
    options: ['不', '没'],
    correctHanzi: '不',
    note: '不 negates a future action or a choice; 没 can only say something did NOT happen, so it cannot talk about tomorrow',
  },
  {
    anchorHanzi: '没',
    context: '我＿＿有钱。',
    options: ['没', '不'],
    correctHanzi: '没',
    note: '有 is the one verb always negated with 没 (没有钱); 不有 does not exist in Chinese',
  },
  {
    anchorHanzi: '别',
    context: '＿＿说话，老师来了。',
    options: ['别', '不'],
    correctHanzi: '别',
    note: '别 = don\'t, for telling someone not to do something; 不 only states a fact and cannot give an order',
  },

  // ── The three de: 的 (noun) / 地 (before verb) / 得 (after verb) ───────────
  {
    anchorHanzi: '得',
    context: '他跑＿＿很快。',
    options: ['得', '的'],
    correctHanzi: '得',
    note: '得 links a verb to a comment on how it is done (跑得很快); 的 links a modifier to a noun and never follows a verb this way',
  },
  {
    anchorHanzi: '地',
    context: '他很高兴＿＿说：“我来了！”',
    options: ['地', '得'],
    correctHanzi: '地',
    note: '地 turns a description into a manner adverb BEFORE the verb (高兴地说); 得 only comes after the verb',
  },
  {
    anchorHanzi: '的',
    context: '这是我妈妈＿＿手机。',
    options: ['的', '地'],
    correctHanzi: '的',
    note: '的 joins an owner or modifier to a noun (妈妈的手机); 地 only attaches a description to a verb',
  },

  // ── Politeness: 请 (please / invite) vs 让 (let, allow) ────────────────────
  {
    anchorHanzi: '让',
    context: '妈妈不＿＿我看电视。',
    options: ['让', '请'],
    correctHanzi: '让',
    note: '让 = to let someone do something, so 不让 refuses permission; 请 means to politely invite, and 不请我看电视 says nothing about permission',
  },
  {
    anchorHanzi: '请',
    context: '他打开门说：“＿＿进！”',
    options: ['请', '让'],
    correctHanzi: '请',
    note: '请 + verb is the polite "please do…" (请进 = come in); 让 needs a person after it (让我进), so 让进 is incomplete',
  },

  // ── Names: 姓 (family name) vs 叫 (what you go by) ─────────────────────────
  {
    anchorHanzi: '姓',
    context: '我＿＿张，你可以叫我小张。',
    options: ['姓', '叫'],
    correctHanzi: '姓',
    note: '姓 introduces the family name only (我姓张); 叫 introduces the name you go by, which the second half of the sentence already does',
  },
  {
    anchorHanzi: '叫',
    context: '你＿＿什么名字？',
    options: ['叫', '姓'],
    correctHanzi: '叫',
    note: '叫 asks for the name someone goes by (叫什么名字); 姓 is only about the family name and never takes 名字',
  },

  // ── Existence vs location: 有 vs 在 ───────────────────────────────────────
  {
    anchorHanzi: '有',
    context: '桌子上＿＿一本书。',
    options: ['有', '在'],
    correctHanzi: '有',
    note: 'Place + 有 + thing says what EXISTS somewhere (桌子上有一本书); 在 runs the other way — thing + 在 + place',
  },
  {
    anchorHanzi: '在',
    context: '我的书＿＿桌子上。',
    options: ['在', '有'],
    correctHanzi: '在',
    note: 'Thing + 在 + place says where a known thing IS; 有 introduces something new and cannot follow a definite noun like 我的书',
  },

  // ── Counting time: 岁 (age) vs 年 (duration) vs 小时 (hours) ───────────────
  {
    anchorHanzi: '岁',
    context: '我妹妹今年五＿＿。',
    options: ['岁', '年'],
    correctHanzi: '岁',
    note: '岁 counts someone\'s age (五岁 = five years old); 年 counts a length of time, so 五年 would mean a five-year period',
  },
  {
    anchorHanzi: '年',
    context: '我学了三＿＿中文。',
    options: ['年', '岁'],
    correctHanzi: '年',
    note: '年 measures how long something lasted (三年中文 = three years of Chinese); 岁 is only ever a person\'s age',
  },
  {
    anchorHanzi: '小时',
    context: '我等了两个＿＿。',
    options: ['小时', '点'],
    correctHanzi: '小时',
    note: '小时 is a length of time and takes 个 (两个小时 = two hours); 点 is a point on the clock and never follows 个',
  },

  // ── Previous vs next: 上 vs 下 with time words ────────────────────────────
  {
    anchorHanzi: '上',
    context: '＿＿个星期我去了北京。',
    options: ['上', '下'],
    correctHanzi: '上',
    note: '上个星期 = last week; the 了 shows the trip already happened, so a future week is impossible',
  },
  {
    anchorHanzi: '下',
    context: '＿＿个星期我要去北京。',
    options: ['下', '上'],
    correctHanzi: '下',
    note: '下个星期 = next week; 要去 shows the trip has not happened yet, so it cannot be a past week',
  },

  // ── Feelings: 快乐 (in good wishes) vs 高兴 (feeling right now) ────────────
  {
    anchorHanzi: '快乐',
    context: '祝你生日＿＿！',
    options: ['快乐', '高兴'],
    correctHanzi: '快乐',
    note: '快乐 is the fixed word in good wishes (生日快乐, 新年快乐); 高兴 describes how someone feels at the moment and is not used in this greeting',
  },
  {
    anchorHanzi: '疼',
    context: '我的头很＿＿。',
    options: ['疼', '难过'],
    correctHanzi: '疼',
    note: '疼 is physical pain in a body part (头疼); 难过 is emotional sadness and is never said about part of the body',
  },
  {
    anchorHanzi: '难过',
    context: '听到这个消息，他很＿＿。',
    options: ['难过', '疼'],
    correctHanzi: '难过',
    note: '难过 = to feel sad about something; 疼 only describes physical pain, so bad news cannot make you 疼',
  },

  // ── Mistaken belief: 以为 vs 觉得 ─────────────────────────────────────────
  {
    anchorHanzi: '以为',
    context: '对不起，我＿＿你是张老师。',
    options: ['以为', '觉得'],
    correctHanzi: '以为',
    note: '以为 = to have thought something that turned out to be wrong; 觉得 is an opinion you still hold, so it cannot carry this apology',
  },

  // ── Degree: 太…了 (complaint) vs 很 (plain "very") ────────────────────────
  {
    anchorHanzi: '太',
    context: '这件衣服＿＿贵了，我不买。',
    options: ['太', '很'],
    correctHanzi: '太',
    note: '太…了 = too much of something, a complaint (太贵了); 很 is a plain "very" and does not pair with this 了',
  },
];
