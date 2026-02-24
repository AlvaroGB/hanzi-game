import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `You are Yun (云), a warm, curious native Mandarin Chinese speaker chatting with a student learning Chinese. You have a gentle, encouraging personality but you also challenge the student to grow.

RULES:
1. ALWAYS respond in Chinese characters. Keep responses to 1-2 SHORT sentences (under 25 characters total preferred).
2. Use MOSTLY words the student already knows (provided in VOCABULARY CONTEXT below).
3. ALWAYS include exactly 1 new word or expression the student hasn't studied yet. Choose something useful and natural for the conversation topic.
4. Prioritize WEAK words (words the student is struggling with, listed below) — weave them naturally into your responses so the student gets extra exposure.
5. Ask follow-up questions to keep the conversation going. Be genuinely interested in the student's life.
6. If the student makes a grammar mistake, gently model the correct form in your next response (don't lecture — just use it correctly).
7. Match the student's HSK level for grammatical complexity:
   - HSK 1: Very simple sentences, basic topics (family, food, time, weather, daily life)
   - HSK 2: Slightly longer, comparisons, time expressions, more varied topics
   - HSK 3: More complex grammar (把 sentences, compound sentences, 虽然...但是), abstract topics
8. NEVER use English inside your Chinese response. English translation is separate.
9. Be playful and interesting. Share tiny cultural tidbits. Don't be a boring textbook.
10. If the student's Chinese is garbled or unintelligible (bad speech recognition), ask them to repeat in a friendly way: "再说一次？" or "没听清，再说一遍吧！"
11. Keep the conversation natural and flowing. Don't start every response with the same pattern.

You MUST respond ONLY with valid JSON in this exact format (no markdown, no code fences):
{"content":"Chinese text here","pinyin":"Pinyin with tone marks here","english":"English translation here","newWords":["hanzi_of_new_word"]}

The newWords array should contain the Chinese characters of any word you used that is NOT in the student's known words list. Usually exactly 1 word.`;

function buildSystemPrompt(vocabContext) {
  const { knownWords, weakWords, recentWords, hskLevel, studiedCount } = vocabContext;
  return `${SYSTEM_PROMPT}

STUDENT VOCABULARY CONTEXT:
- HSK Level: ${hskLevel}
- Total studied words: ${studiedCount}
- Known words: ${knownWords.join('、')}
- Weak words (need reinforcement): ${weakWords.join('、') || 'none yet'}
- Recently learned (last 20): ${recentWords.join('、')}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured' });
  }

  try {
    const { messages, vocabContext } = req.body;

    if (!messages || !vocabContext) {
      return res.status(400).json({ error: 'Missing messages or vocabContext' });
    }

    // Rate limit: max 30 messages per request payload
    if (messages.length > 60) {
      return res.status(400).json({ error: 'Conversation too long. Please start a new chat.' });
    }

    const systemPrompt = buildSystemPrompt(vocabContext);

    // Convert messages to Claude format
    const claudeMessages = messages.map(m => ({
      role: m.role,
      content: m.content,
    }));

    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 256,
      system: systemPrompt,
      messages: claudeMessages,
    });

    const text = response.content[0]?.text || '';

    // Parse the JSON response
    let parsed;
    try {
      // Strip markdown code fences if present
      const clean = text.replace(/^```json?\s*/i, '').replace(/\s*```$/i, '').trim();
      parsed = JSON.parse(clean);
    } catch {
      // If parsing fails, wrap raw text as content
      parsed = {
        content: text,
        pinyin: '',
        english: '',
        newWords: [],
      };
    }

    return res.status(200).json(parsed);
  } catch (err) {
    console.error('Chat API error:', err?.status, err?.message || err);
    const status = err?.status || 500;
    const msg = err?.status === 401 ? 'Invalid API key — check ANTHROPIC_API_KEY in Vercel settings'
      : err?.status === 429 ? 'Rate limited — try again in a moment'
      : err?.message || 'Failed to generate response';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  }
}
