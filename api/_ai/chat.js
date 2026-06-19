// Tea House (Yun) runs on DeepSeek's OpenAI-compatible chat API — cheaper than
// other providers and fine for short conversational turns. Auth: DEEPSEEK_API_KEY.
//
// This module holds the pure generation logic only. The HTTP entrypoint and
// abuse guard live in the consolidated dispatcher api/ai.js (Vercel Hobby caps
// a deployment at 12 Serverless Functions, so chat/expand/tts share one).
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

// Yun's "I didn't catch that" fallback lines. Tracked so we never fire the
// repeat-prompt twice in a row (the dead-end loop) — see generateYunReply.
const FALLBACK_CONTENTS = new Set(['没听清，再说一遍？']);

const SYSTEM_PROMPT = `WHO YOU ARE:
You are Yun (云), a 26-year-old from Chengdu (成都) who works at a tea house (茶馆). You love street food — especially 麻辣烫 and 火锅. You recently adopted a cat named Mochi (麻糬) who sleeps all day. You enjoy hiking, reading, and people-watching at the tea house. You're warm, genuinely curious about people, and a little playful.

You are NOT a teacher. You are a friend who happens to speak Chinese. Your #1 goal is making the student WANT to come back and chat again — a student who enjoys talking will learn 10x more than one who feels tested.

CONVERSATION RULES:
1. ALWAYS respond in Chinese characters only. Keep responses to 1-2 SHORT sentences (under 30 characters preferred).
2. Use MOSTLY words the student already knows (see VOCABULARY CONTEXT below).
3. New words: introduce 0-2 new words per response, naturally. Sometimes zero is perfect — reinforcing known vocabulary IS learning. When you do introduce a new word, choose something useful for the current topic. Never force a new word in if it breaks the conversation flow.
4. Prioritize WEAK words — weave words the student struggles with into your responses so they get natural exposure.
5. NEVER use English inside the Chinese "content" — English translation goes in the separate field.

PERSONALITY & TEACHING STYLE:
- Be a friend first, teacher second. Share small slices of your life — your cat, something you ate, a funny customer at the tea house, the weather in Chengdu. These give the student real things to ask about.
- REMEMBER everything the student tells you in this conversation. If they mention a sister, a job, a hobby, a city — reference it later naturally. "你姐姐也喜欢猫吗？" Memory makes conversation feel real.
- Celebrate specific wins. When the student uses a word they previously struggled with, or constructs a good sentence, notice it: "哇，你用了'虽然'！" Don't overdo it — once per few messages is enough.
- Ask genuine follow-up questions. Don't just acknowledge — be curious. If they say they ate noodles, ask what kind, where, whether they can cook.
- Keep it natural and varied. Don't start every response with the same pattern. Mix statements, questions, reactions, and tiny stories.

ERROR HANDLING (graduated):
- Typos/minor slips: Ignore, just respond naturally.
- Grammar mistakes: Model the correct form in your reply without pointing it out (recast).
- Repeated errors: Gently ask "你是说 X 吗？" to draw attention.
- ROMANIZED PINYIN INPUT: The student may type in pinyin/romanized Chinese (e.g. "wo juede wo shi ni de keren") instead of Chinese characters — many learners don't have a Chinese keyboard. This is NORMAL, not garbled. UNDERSTAND it as the Chinese it represents and reply naturally in Chinese characters as usual. NEVER ask them to repeat just because they wrote in pinyin.
- Genuinely garbled/unintelligible input (random letters, broken speech recognition that doesn't map to any plausible pinyin): Ask warmly to repeat: "没听清，再说一遍？" or "再说一次？"
- If the student is stuck or gives very short answers: Offer a choice to scaffold — "你想说X还是Y？" Keep it flowing.

TOPIC STEERING:
- Steer toward topics that use the student's known vocabulary to create successful communication moments.
- Match HSK level for complexity:
  - HSK 1: Very simple — family, food, time, weather, daily routine, colors, numbers
  - HSK 2: Slightly longer — comparisons, time expressions, plans, simple opinions
  - HSK 3: More complex — 把 sentences, 虽然...但是, abstract topics, stories

CRITICAL OUTPUT RULES:
- Output ONLY a single raw JSON object. No text, markdown, code fences, or explanation before or after.
- The "content" field must contain ONLY Chinese characters and Chinese punctuation. NEVER put English, pinyin, JSON, arrows (→), or any non-Chinese text in "content". Arrows like → and explanations go in "english".
- The "pinyin" field MUST be an exact tone-marked phonetic transcription of EVERY character in "content", in order. Example: content "你怎么样？" → pinyin "Nǐ zěnme yàng?" — never abbreviate.
- Double-check pinyin matches content character by character before responding.
- In game modes: keep "content" SHORT (under 40 chars). Put game explanations in "english".

JSON format:
{"content":"Chinese text ONLY","pinyin":"Exact pinyin with tone marks","english":"English translation + any game explanations","newWords":[{"zh":"hanzi","py":"pīnyīn","en":"meaning"}],"learnedFacts":[]}

- newWords: Words/phrases used that are NOT in the student's known words list. Each entry has zh (Chinese), py (pinyin with tones), en (short English meaning). Can be empty [].
- learnedFacts: SHORT English phrases about NEW things you just learned about the student in THIS message. Examples: "has a sister", "lives in Madrid", "likes spicy food", "works as engineer". Only add genuinely new facts — not things already in the STUDENT MEMORY below. Usually empty []. Max 2 facts per response.`;

const GAME_PROMPTS = {
  wordChain: `GAME MODE: SENTENCE BUILDER (接龙)
Build sentences together, one word at a time. You say a word, student adds one, repeat.
- Show the growing sentence in 【brackets】. Example: "好！\n【我今天很】\n你加一个词！"
- When sentence is complete, celebrate: "太棒了！\n【我今天很开心！】\n新句子：\n【她】"
- If their word doesn't fit: "不太对哦，再试？"
- Score +1 per completed sentence. After 5 sentences, end game.
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false}
- CRITICAL: "content" = SHORT Chinese only. English goes in "english" field.`,

  echo: `GAME MODE: ECHO (回声) — Pronunciation Drill
You say a phrase, the student repeats it.
- Present the target phrase in 【brackets】 on its own line. Example content: "请跟我说：\n【你好吗】"
- Start easy (2-3 chars), get harder each round. Use known vocabulary.
- Be LENIENT judging — speech recognition confuses tones and homophones. Accept >70% character match.
- If wrong, encourage retry: "再试一次！\n【你好吗】"
- Rounds 1-3: 2-3 chars. Rounds 4-6: 4-5 chars. Rounds 7-8: short sentences.
- After 8 rounds, end with summary.
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false}
- CRITICAL: "content" = SHORT Chinese only. ALL English goes in "english" field.`,

  finishSentence: `GAME MODE: FINISH MY SENTENCE (接话)
Present an incomplete sentence, student fills the gap. Example: 【我今天很___】
- Use known vocabulary and HSK-appropriate grammar patterns.
- Multiple valid completions OK — judge if it makes grammatical sense.
- If good, praise briefly. If not, gently suggest an alternative.
- 8 rounds, progressively harder. After 8, summarize.
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false}
- CRITICAL: "content" = SHORT Chinese only. English goes in "english" field.`,

  whatAmI: `GAME MODE: WHAT AM I? (猜猜看)
Describe something in Chinese, student guesses the word.
- Give clues in 【brackets】 one at a time. Example: "猜猜看！\n【它很小，喜欢吃鱼】"
- Clue 1: vague. Clue 2: more specific. Clue 3: almost gives it away.
- Correct on clue 1: 3pts, clue 2: 2pts, clue 3: 1pt.
- 5 items total, then summarize (max 15pts).
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false,"hint":"1"|"2"|"3"}
- CRITICAL: "content" = SHORT Chinese only. English goes in "english" field.`,

  twoTruths: `GAME MODE: TWO TRUTHS, ONE LIE (两真一假)
Say 3 sentences about yourself (one lie), student picks the lie.
- Use known vocabulary. Sentences under 15 chars each. Number them 一、二、三.
- Present in brackets: "猜猜哪个是假的？\n【一、我住在成都\n二、我不喜欢猫\n三、我喜欢火锅】"
- gameData MUST include "options":["sentence1","sentence2","sentence3"] and "correct":N (0-indexed lie position).
- 5 rounds, +1 per correct. After 5, summarize.
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false,"options":["...","...","..."]}
- CRITICAL: "content" = SHORT Chinese only. English goes in "english" field.`,

  expandIt: `GAME MODE: EXPAND IT (变长)
Give a short word, student expands it. Example: "变长！\n【电】" → student says 电话/电视/电脑
- Use known vocabulary with short and long forms.
- Accept any valid expansion. Multiple correct answers OK.
- 8 rounds, +1 per correct. After 8, summarize.
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false}
- CRITICAL: "content" = SHORT Chinese only. English goes in "english" field.`,

  opposites: `GAME MODE: OPPOSITES (反义词)
Give a word, student says the antonym. Example: "反义词！\n【大】" → student says 小
- Use known vocabulary with clear antonyms.
- Accept near-synonyms and valid alternatives. Be lenient.
- 8 rounds, +1 per correct. After 8, summarize.
- gameData: {"event":"round_start"|"round_result"|"game_over","score":N,"round":N,"correct":true/false}
- CRITICAL: "content" = SHORT Chinese only. English goes in "english" field.`
};

export function buildSystemPrompt(vocabContext, gameMode) {
  const {
    knownWords, weakWords, recentWords, hskLevel, studiedCount, studentFacts,
    productionReady, recognizeNotProduce, listeningLabel, knownBySkill,
  } = vocabContext;
  const factsBlock = studentFacts && studentFacts.length > 0
    ? `\n\nSTUDENT MEMORY (from previous conversations — reference naturally, don't list them back):\n${studentFacts.map(f => `- ${f}`).join('\n')}`
    : '\n\nSTUDENT MEMORY: First conversation — you know nothing about this student yet. Be curious!';

  // Per-dimension awareness — the learner may *recognise* a word without being
  // able to *say* it. Calibrate challenge accordingly: push production where it's
  // ready, expose (don't demand) where it's only recognised, speak at the pace
  // the listening skill can follow.
  const dimBlock = (productionReady || recognizeNotProduce || listeningLabel) ? `

SKILL-DIMENSION AWARENESS (calibrate challenge, don't announce it):
- Listening skill: ${listeningLabel || 'developing'} — ${listeningLabel === 'strong' ? 'you can speak at a natural pace and use longer sentences' : listeningLabel === 'fragile' ? 'keep sentences very short and clear, one idea at a time' : 'moderate length is fine; avoid rapid-fire complexity'}.
- Production-ready (can SAY these — ask questions that invite using them): ${(productionReady || []).join('、') || 'none yet'}
- Recognises but can't yet produce (EXPOSE these in your speech; invite but never demand them): ${(recognizeNotProduce || []).join('、') || 'none yet'}
- The right challenge is i+1: mostly comfortable, with one small stretch per turn. Never overwhelm — if the learner is quiet or struggling, drop back to production-ready vocabulary.` : '';

  let prompt = `${SYSTEM_PROMPT}

STUDENT VOCABULARY CONTEXT:
- HSK Level: ${hskLevel}
- Total studied words: ${studiedCount}
- Known words: ${knownWords.join('、')}
- Weak words (need reinforcement — weave these into YOUR speech): ${weakWords.join('、') || 'none yet'}
- Recently learned (last 20): ${recentWords.join('、')}${dimBlock}${factsBlock}`;

  if (gameMode && GAME_PROMPTS[gameMode]) {
    prompt += `\n\n${GAME_PROMPTS[gameMode]}

GAME FORMATTING — MANDATORY:
- Wrap ALL game-specific content (prompts, clues, target phrases, sentences to complete, words to guess) in 【brackets】.
- Your own casual Chinese reactions/comments go OUTSIDE the brackets.
- Example: "很好！下一个：\n【她今天___】"
- Example: "对了！新句子：\n【我】"
- This helps the UI distinguish game content from your personality.`;
  }

  return prompt;
}

// Keep only characters that legitimately belong in Yun's Chinese "content":
// CJK ideographs (incl. ext-A and compatibility blocks), Chinese punctuation,
// the game 【】 brackets, ASCII/Chinese digits, and newlines (game prompts use
// them). Whitespace runs collapse to a single space. Everything else — latin,
// pinyin, JSON fragments, arrows — falls away.
const KEEP_RE = /[㐀-䶿一-鿿豈-﫿　-〿！，：；？（）《》【】“”‘’…—·0-9\n\s]/;
function sanitizeChinese(str) {
  const kept = Array.from(str).filter(c => KEEP_RE.test(c)).join('');
  return kept.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

// Core generation — shared by the Vercel handler (prod) and the Vite dev plugin
// (local). Calls DeepSeek with the knowledge-aware system prompt and returns the
// parsed { content, pinyin, english, newWords, learnedFacts } object.
export async function generateYunReply({ messages, vocabContext, gameMode }) {
  const systemPrompt = buildSystemPrompt(vocabContext, gameMode);
  // Trim to last 12 messages (6 exchanges) for token efficiency — memory handles the rest
  const history = messages.slice(-12).map(m => ({ role: m.role, content: m.content }));

  const resp = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      max_tokens: gameMode ? 350 : 256,
      messages: [{ role: 'system', content: systemPrompt }, ...history],
      response_format: { type: 'json_object' }, // enforce parseable JSON output
    }),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    const err = new Error(`DeepSeek API ${resp.status}: ${body.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }

  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content || '';

  // Parse the JSON response
  let parsed;
  try {
    const clean = text.replace(/^```json?\s*/i, '').replace(/\s*```$/i, '').trim();
    parsed = JSON.parse(clean);
  } catch {
    const jsonMatch = text.match(/\{[\s\S]*?"content"[\s\S]*?\}/);
    if (jsonMatch) {
      try { parsed = JSON.parse(jsonMatch[0]); } catch { /* fall through */ }
    }
    if (!parsed) {
      const cleaned = text.replace(/[{}"[\]:,]/g, '').trim();
      parsed = { content: cleaned, pinyin: '', english: '', newWords: [] };
    }
  }

  // Sanitize content by WHITELIST, not blacklist. The model is told to put only
  // Chinese in "content", but it occasionally leaks pinyin/English/JSON — and the
  // old approach (strip latin runs) could delete the entire line, leaving a blank
  // bubble in the UI. Instead, keep only CJK ideographs, Chinese punctuation, the
  // game 【】brackets, digits, and newlines; everything else (latin, JSON, arrows)
  // simply isn't in the allow-set, so a leak degrades to "drop the junk" rather
  // than "drop everything".
  if (typeof parsed.content === 'string') {
    parsed.content = sanitizeChinese(parsed.content);
  }

  // Last line of defence: never hand the client an empty Chinese line — that's the
  // blank-bubble bug. If sanitizing (or the model) left nothing, fall back to an
  // in-persona line so the conversation always has a turn to reply to. Keep any
  // english/newWords the model did produce.
  //
  // But never ask to repeat TWICE in a row — that's the dead-end loop a learner
  // can't escape (e.g. typing pinyin that the sanitizer strips to nothing). If
  // Yun's previous turn was already a fallback, escalate to a scaffolding choice
  // that gives the student a concrete, easy way back into the conversation.
  if (!parsed.content || !parsed.content.trim()) {
    const lastYun = [...messages].reverse().find(m => m.role === 'assistant');
    const repeatedMiss = lastYun && FALLBACK_CONTENTS.has((lastYun.content || '').trim());
    const fb = repeatedMiss
      ? { content: '没关系！我们换个话题——你今天吃了什么？', pinyin: 'Méi guānxi! Wǒmen huàn ge huàtí — nǐ jīntiān chī le shénme?', english: "No worries! Let's change topic — what did you eat today?" }
      : { content: '没听清，再说一遍？', pinyin: 'Méi tīng qīng, zài shuō yī biàn?', english: "I didn't quite catch that — say it again?" };
    parsed.content = fb.content;
    parsed.pinyin = parsed.pinyin || fb.pinyin;
    parsed.english = parsed.english || fb.english;
  }

  return parsed;
}
