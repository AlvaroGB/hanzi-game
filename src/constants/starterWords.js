// starterWords.js — curated "first words" for newcomer onboarding.
//
// Purpose: orders the fresh-word bucket for newcomers (itemsStudied < 15) in
// Study's Smart Mix so a brand-new learner meets the friendliest, highest-utility
// HSK1 vocabulary first — courtesy phrases, core pronouns, numbers 1–10, then
// concrete single-character high-frequency words, then a few very common concrete
// two-character words. Ordered easiest-first. Degrade-back (falling out of the
// starter phase once itemsStudied grows) is handled by the Study engine; this list
// is content-owned and only defines WHICH words and in WHAT order.
//
// Every id below is a real, verified entry in ../hsk-vocabulary.json with hsk: 1
// (see starterWords.test.js). All ids use the meaning-based id scheme. Note 你好
// is not a standalone vocab entry (learners meet 你 and 好 individually), so the
// list leads with 谢谢 / 再见 for greetings.

export const STARTER_WORD_IDS = [
  // Courtesy phrases (gentlest entry point)
  '谢谢',   // thank you
  '再见',   // goodbye
  '对不起', // sorry
  '不客气', // you're welcome

  // Core pronouns
  '我', // I
  '你', // you
  '他', // he
  '她', // she

  // Numbers 一..十
  '一', // one
  '二', // two
  '三', // three
  '四', // four
  '五', // five
  '六', // six
  '七', // seven
  '八', // eight
  '九', // nine
  '十', // ten

  // Concrete single-character high-frequency words
  '人', // person
  '大', // big
  '小', // small
  '好', // good
  '不', // not
  '是', // to be
  '有', // to have
  '水', // water
  '山', // mountain
  '吃', // to eat
  '喝', // to drink
  '看', // to look

  // Very common concrete nouns (single- and two-character)
  '茶',   // tea
  '饭',   // meal
  '书',   // book
  '家',   // home
  '老师', // teacher
  '学生', // student
  '朋友', // friend
  '名字', // name
];
