// Sentence Bloom — progressive sentence-expansion drill.
// A learner starts from a seed word they're studying and a tiny sentence, then
// "blooms" it one increment at a time: simple → less simple → complex → ornate.
// Each step leans on vocabulary the learner already knows and introduces at most
// a word or two, so the sentence stays comprehensible while it grows.
//
// The whole arc is generated in ONE call (mode 'sequence'): the model plans all
// steps at once, so the progression is a deliberate simple→ornate arc instead of
// six independent guesses, and the UI can reveal each level instantly on tap with
// zero per-step waiting. A single-step path is kept for back-compat.
//
// Runs on DeepSeek's OpenAI-compatible chat API (same key as the Tea House:
// DEEPSEEK_API_KEY). Output is strict JSON so the UI can highlight exactly the
// newly-added span and animate it in.
import { applyGuards } from './_guard.js';

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

const SYSTEM_PROMPT = `You are a Chinese (Mandarin) tutor running a "sentence bloom" exercise.

GOAL: Grow ONE sentence progressively. The learner picks a seed word they're studying. Starting from the simplest possible sentence containing that word, each step expands the sentence by exactly ONE increment so it becomes gradually richer — adding a detail, a clause, a modifier, a reason, a time/place, an opinion. Think:
"我有一只狗。" → "我有一只狗，它叫小白。" → "我有一只狗，它叫小白，是我去年在朋友家旁边的宠物店买的。" → …

HARD RULES:
1. KEEP THE PREVIOUS SENTENCE RECOGNISABLE. Expand by extending/elaborating, not rewriting from scratch. The learner should clearly see what they already practiced still living inside the new, longer sentence. Append or insert; never replace the whole thing.
2. The seed word MUST remain present in every step.
3. STAY COMPREHENSIBLE — grow by RECOMBINING words the learner already knows (add a known time, place, reason, opinion, person, or conjunction) rather than reaching for new vocabulary. The learner should be able to read almost every word. Introduce AT MOST 1 new word this step, and prefer ZERO — a simpler sentence built from known words beats a fancier one that needs new vocabulary. Never dump unknown words.
4. Grow gradually. Each step adds roughly one clause or phrase. Do not jump from 5 characters to 40 in a single step.
5. Match the learner's HSK level for grammar complexity early on. LATER steps (near the limit) may become deliberately elaborate, over-engineered, or playfully exaggerated — that is welcome and fun.
6. Natural, idiomatic Mandarin. Use Chinese punctuation (，。、？！). The "hanzi" field contains ONLY Chinese characters and Chinese punctuation — never English, pinyin, or arrows.

OUTPUT — a single raw JSON object, no markdown, no code fences, no prose:
{"hanzi":"...","pinyin":"...","english":"...","added":"...","newWords":[{"zh":"...","py":"...","en":"..."}]}

FIELD SPEC:
- "hanzi": the full NEW sentence (the previous sentence plus this step's growth). Chinese only.
- "pinyin": exact tone-marked pinyin for EVERY character in "hanzi", in order (e.g. "Wǒ yǒu yì zhī gǒu."). Never abbreviate.
- "english": a natural English translation of the full new sentence.
- "added": the EXACT substring of "hanzi" that is NEW versus the previous sentence — i.e. the text that grew this step. It MUST be a verbatim contiguous substring of "hanzi". For the very first step (no previous sentence), "added" equals the entire "hanzi".
- "newWords": words used in "added" that are NOT in the learner's known list. Each {zh, py, en}. Often empty []. Max 2.`;

function buildExpandPrompt({ vocabContext, seed, sentence, step, maxSteps }) {
  const { knownWords = [], weakWords = [], hskLevel = 1, studiedCount = 0 } = vocabContext || {};
  const seedLine = seed
    ? `SEED WORD (must appear in every step): ${seed.hanzi}${seed.pinyin ? ` (${seed.pinyin}` : ''}${seed.english ? ` — ${seed.english})` : seed.pinyin ? ')' : ''}`
    : 'SEED WORD: (none — pick a simple common word)';

  const known = knownWords.slice(0, 200).join('、') || '(none yet — use only the most basic HSK 1 words)';
  const weak = weakWords.slice(0, 30).join('、');

  const ctx = `LEARNER CONTEXT:
- HSK level: ${hskLevel}
- Words studied: ${studiedCount}
- Known words (PREFER these): ${known}${weak ? `\n- Weak words (nice to reinforce): ${weak}` : ''}`;

  if (!sentence || step === 0) {
    return `${ctx}

${seedLine}

TASK: Produce STEP 1 of ${maxSteps} — the SIMPLEST possible complete sentence (aim 3–7 characters) that uses the seed word, using only very basic known vocabulary. This is the seed the learner will grow. Set "added" to the entire sentence.`;
  }

  return `${ctx}

${seedLine}

CURRENT SENTENCE (step ${step} of ${maxSteps}):
${sentence.hanzi}

TASK: Produce step ${step + 1} of ${maxSteps}. Expand the CURRENT SENTENCE by ONE increment per the rules — keep all of it recognisable, grow it by roughly one clause/phrase, lean on known words, at most 1–2 new words. ${step + 1 >= maxSteps ? 'This is the FINAL step — you may make it richly detailed or playfully over-engineered.' : ''} Set "added" to the exact new substring of the result.`;
}

// ── One-shot sequence generation ─────────────────────────────────────────────
// Generate the ENTIRE bloom arc (all steps) in a single call. The model plans
// the whole progression up front, so simple→ornate reads as one deliberate arc;
// the client then reveals one step per tap with no further latency.
const SEQUENCE_SYSTEM_PROMPT = `You are a Chinese (Mandarin) tutor running a "sentence bloom" exercise.

GOAL: Grow ONE sentence progressively across SEVERAL steps, and return the WHOLE arc at once. The learner picks a seed word they're studying. Starting from the simplest possible sentence containing that word, EACH step expands the SAME sentence by exactly ONE increment so it becomes gradually richer — adding a detail, a clause, a modifier, a reason, a time/place, an opinion. Think:
"我有一只狗。" → "我有一只狗，它叫小白。" → "我有一只狗，它叫小白，是我去年在朋友家旁边的宠物店买的。" → …

HARD RULES:
1. EACH STEP MUST CONTAIN THE PREVIOUS STEP, RECOGNISABLE INSIDE IT. Expand by extending/elaborating, never by rewriting from scratch. Step N+1 = step N plus one increment of growth. Append or insert; never replace.
2. The seed word MUST remain present in EVERY step.
3. STAY COMPREHENSIBLE — this is the most important rule. Grow the sentence by RECOMBINING words the learner already knows (add a known time, place, reason, opinion, person, or conjunction) rather than reaching for new vocabulary. The learner should be able to read ALMOST EVERY WORD of EVERY step. Across the ENTIRE arc introduce AT MOST 3 new words TOTAL — and most steps should introduce ZERO. Prefer a slightly simpler sentence built entirely from known words over a fancier one that needs new vocabulary. Never dump unknown words.
4. Grow gradually. Step 1 is the SIMPLEST complete sentence (aim 3–7 characters). Each later step adds roughly one clause or phrase — do not jump from 5 characters to 40 in one step.
5. Match the learner's HSK level for grammar early on. The LAST step or two may become deliberately elaborate, over-engineered, or playfully exaggerated — but built by stacking KNOWN words (more clauses, not rarer words), not by reaching for advanced vocabulary.
6. Natural, idiomatic Mandarin. Use Chinese punctuation (，。、？！). Every "hanzi" field contains ONLY Chinese characters and Chinese punctuation — never English, pinyin, or arrows.

OUTPUT — a single raw JSON object, no markdown, no code fences, no prose:
{"steps":[{"hanzi":"...","pinyin":"...","english":"...","added":"...","newWords":[{"zh":"...","py":"...","en":"..."}]}, ...]}

The "steps" array MUST have EXACTLY the requested number of steps, in growth order (step 1 first).

FIELD SPEC (per step):
- "hanzi": the full sentence AT THIS STEP (previous step's sentence plus this step's growth). Chinese only.
- "pinyin": exact tone-marked pinyin for EVERY character in "hanzi", in order (e.g. "Wǒ yǒu yì zhī gǒu."). Never abbreviate.
- "english": a natural English translation of this step's full sentence.
- "added": the EXACT substring of THIS step's "hanzi" that is NEW versus the PREVIOUS step — i.e. the text that grew this step. It MUST be a verbatim contiguous substring of this step's "hanzi". For step 1 (no previous), "added" equals the entire "hanzi".
- "newWords": words used in this step's "added" that are NOT in the learner's known list. Each {zh, py, en}. SHOULD usually be empty []. Max 2 per step, and at most 3 across the whole arc — if you would exceed that, rewrite the step to use known words instead.`;

function buildSequencePrompt({ vocabContext, seed, maxSteps }) {
  const { knownWords = [], weakWords = [], hskLevel = 1, studiedCount = 0 } = vocabContext || {};
  const seedLine = seed
    ? `SEED WORD (must appear in every step): ${seed.hanzi}${seed.pinyin ? ` (${seed.pinyin}` : ''}${seed.english ? ` — ${seed.english})` : seed.pinyin ? ')' : ''}`
    : 'SEED WORD: (none — pick a simple common word)';

  const known = knownWords.slice(0, 200).join('、') || '(none yet — use only the most basic HSK 1 words)';
  const weak = weakWords.slice(0, 30).join('、');

  const ctx = `LEARNER CONTEXT:
- HSK level: ${hskLevel}
- Words studied: ${studiedCount}
- Known words (PREFER these): ${known}${weak ? `\n- Weak words (nice to reinforce): ${weak}` : ''}`;

  return `${ctx}

${seedLine}

TASK: Produce the COMPLETE bloom arc of EXACTLY ${maxSteps} steps for this seed. Step 1 is the simplest possible complete sentence (3–7 characters) using only very basic known vocabulary. Each following step keeps everything before it recognisable and grows it by one clause/phrase built mostly from the KNOWN WORDS listed above. Across the whole arc introduce at most 3 new words total (most steps: zero) — the learner should be able to read almost every word. The final step may be long and playfully over-engineered, but by stacking known words, not rare ones. Return all ${maxSteps} steps in the "steps" array, in order.`;
}

// Normalise a single raw step object: strip non-Chinese, repair `added` to a real
// substring (so the UI can highlight the growth), relative to the previous step.
function normalizeStep(raw, prevHanzi) {
  const hanzi = sanitizeHanzi(raw?.hanzi);
  let added = sanitizeHanzi(raw?.added) || hanzi;
  if (!hanzi.includes(added)) {
    if (prevHanzi && hanzi.startsWith(prevHanzi)) added = hanzi.slice(prevHanzi.length);
    else added = hanzi; // animate the whole thing rather than nothing
  }
  return {
    hanzi,
    pinyin: raw?.pinyin || '',
    english: raw?.english || '',
    added,
    newWords: Array.isArray(raw?.newWords) ? raw.newWords.slice(0, 2) : [],
  };
}

export async function generateSequence({ seed, maxSteps = 6, vocabContext }) {
  const userPrompt = buildSequencePrompt({ vocabContext, seed, maxSteps });

  const resp = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      max_tokens: 2200, // whole arc: ~6 steps × (hanzi+pinyin+english+newWords)
      temperature: 1.0, // a little variety so repeated runs of the same seed differ
      messages: [
        { role: 'system', content: SEQUENCE_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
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
  const parsed = parseModelJson(text);
  const rawSteps = Array.isArray(parsed?.steps) ? parsed.steps : null;
  if (!rawSteps || rawSteps.length === 0 || !rawSteps[0]?.hanzi) {
    const err = new Error('Bloom: could not parse a sentence arc from the model.');
    err.status = 502;
    throw err;
  }

  // Normalise each step, recomputing `added` against the PREVIOUS kept step so
  // highlighting stays correct even if the model's per-step diff drifted. Drop
  // any step that sanitises down to nothing.
  const steps = [];
  for (const raw of rawSteps.slice(0, maxSteps)) {
    const prev = steps.length ? steps[steps.length - 1].hanzi : null;
    const s = normalizeStep(raw, prev);
    if (s.hanzi) steps.push(s);
  }
  if (steps.length === 0) {
    const err = new Error('Bloom: the model returned no usable sentences.');
    err.status = 502;
    throw err;
  }
  return steps;
}

// Robust JSON extraction shared shape with chat.js's parser.
function parseModelJson(text) {
  let parsed;
  try {
    const clean = text.replace(/^```json?\s*/i, '').replace(/\s*```$/i, '').trim();
    parsed = JSON.parse(clean);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) { try { parsed = JSON.parse(m[0]); } catch { /* fall through */ } }
  }
  return parsed || null;
}

// Strip anything non-Chinese from the sentence field (defence in depth).
function sanitizeHanzi(s) {
  return (s || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/[{}"[\]]/g, '')
    .replace(/[a-zA-Z]/g, '')
    .replace(/→/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function generateExpansion({ seed, sentence, step = 0, maxSteps = 6, vocabContext }) {
  const userPrompt = buildExpandPrompt({ vocabContext, seed, sentence, step, maxSteps });

  const resp = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      max_tokens: 400,
      temperature: 1.0, // a little variety so repeated runs of the same seed differ
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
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
  const parsed = parseModelJson(text);
  if (!parsed || !parsed.hanzi) {
    const err = new Error('Bloom: could not parse a sentence from the model.');
    err.status = 502;
    throw err;
  }

  const hanzi = sanitizeHanzi(parsed.hanzi);
  let added = sanitizeHanzi(parsed.added) || hanzi;
  // The UI relies on `added` being a real substring to highlight the growth.
  // If the model's `added` drifted, fall back to a longest-common-prefix diff.
  if (!hanzi.includes(added)) {
    if (sentence?.hanzi && hanzi.startsWith(sentence.hanzi)) {
      added = hanzi.slice(sentence.hanzi.length);
    } else {
      added = hanzi; // animate the whole thing rather than nothing
    }
  }

  return {
    hanzi,
    pinyin: parsed.pinyin || '',
    english: parsed.english || '',
    added,
    newWords: Array.isArray(parsed.newWords) ? parsed.newWords.slice(0, 2) : [],
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Abuse guard — origin allow-list, rate limit, optional Firebase auth.
  const guard = await applyGuards(req, res, { limit: 20 });
  if (!guard.ok) return;

  if (!process.env.DEEPSEEK_API_KEY) {
    return res.status(500).json({ error: 'DEEPSEEK_API_KEY not configured' });
  }

  try {
    const { seed, sentence, step, maxSteps, vocabContext, mode } = req.body || {};
    if (!vocabContext) {
      return res.status(400).json({ error: 'Missing vocabContext' });
    }
    // One-shot arc: generate every step at once so the client can reveal each
    // level instantly with no per-tap wait.
    if (mode === 'sequence') {
      const steps = await generateSequence({ seed, maxSteps, vocabContext });
      return res.status(200).json({ steps });
    }
    const parsed = await generateExpansion({ seed, sentence, step, maxSteps, vocabContext });
    return res.status(200).json(parsed);
  } catch (err) {
    console.error('Expand API error:', err?.status, err?.message || err);
    const status = err?.status || 500;
    const msg = (err?.status === 401 || err?.status === 402)
      ? 'DeepSeek auth/billing error — check DEEPSEEK_API_KEY and that the account has credit'
      : err?.status === 429 ? 'Rate limited — try again in a moment'
      : err?.message || 'Failed to expand the sentence';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  }
}
