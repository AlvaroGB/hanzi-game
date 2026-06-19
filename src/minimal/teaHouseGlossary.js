// Supplementary glossary for the Tea House (Yun) chat ONLY.
//
// A couple of words Yun uses in her persona aren't in the HSK 1–3 vocabulary
// dataset and shouldn't be — 成都 is a proper noun (her hometown) and 麻辣烫 is a
// niche regional dish — so they're not studiable course vocabulary. Without an
// entry the word segmenter can't see them as one word and splits them into lone
// characters (麻辣烫 → 麻 + 辣 + 烫), so they never surface as a coherent word with
// a meaning. These entries give the segmenter a word boundary + a gloss so Yun's
// replies highlight and explain cleanly. They always read as "new" since they're
// never in the learner's studied set — correct, they aren't part of the course.
//
// NOTE: ~19 other common conversational words that were originally a stopgap here
// (聊天, 火锅, 厉害, 视频, …) have since been promoted to REAL studiable vocabulary
// in src/hsk-vocabulary.json (HSK entries take precedence in glossDict anyway), so
// they were removed from this map. Add real words via the vocabulary-entries skill,
// not here; reserve this file for things that genuinely shouldn't be course vocab.
const TEA_HOUSE_GLOSSARY = {
  成都: { py: 'Chéngdū', en: 'Chengdu (city)' },
  麻辣烫: { py: 'málàtàng', en: 'malatang (spicy soup)' },
};

export default TEA_HOUSE_GLOSSARY;
