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
//
// Pure generation logic only — the HTTP entrypoint + abuse guard live in the
// consolidated dispatcher api/ai.js (Vercel Hobby caps a deployment at 12
// Serverless Functions, so chat/expand/tts share one).

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

const SYSTEM_PROMPT = `You are a Chinese (Mandarin) tutor running a "sentence bloom" exercise.

GOAL: Grow ONE natural Mandarin sentence around a seed word. Start tiny, then deepen the SAME scene — not a shopping list of unrelated errands. Good arc:
"我有一只狗。" → "我有一只很小的狗。" → "我有一只很小的狗，它叫小白。" → "我有一只很小的狗，它叫小白，是我去年买的。"

HARD RULES:
1. KEEP THE PREVIOUS SENTENCE RECOGNISABLE. Expand by extending/elaborating, not rewriting from scratch. Append or insert; never replace the whole thing.
2. The seed word MUST remain present in every step.
3. ONE SCENE. Every step stays in the same situation, time, and cast. Deepen with detail, reason, feeling, or result — do NOT add a new unrelated activity (no birthday + laundry + breakfast lists).
4. STAY COMPREHENSIBLE — recombine KNOWN words. AT MOST 1 new word this step (prefer ZERO). Never dump unknown vocabulary.
5. Grow gradually (roughly one phrase per step). Prefer modifiers / 的 / 得 / 了 / result complements over another bare ，… activity clause.
6. Natural, spoken Mandarin a friend would say. Chinese punctuation only in "hanzi".

OUTPUT — a single raw JSON object, no markdown, no code fences, no prose:
{"hanzi":"...","pinyin":"...","english":"...","added":"...","newWords":[{"zh":"...","py":"...","en":"..."}]}

FIELD SPEC:
- "hanzi": the full NEW sentence (the previous sentence plus this step's growth). Chinese only.
- "pinyin": exact tone-marked pinyin for EVERY character in "hanzi", in order (e.g. "Wǒ yǒu yì zhī gǒu."). Never abbreviate.
- "english": a natural English translation of the full new sentence.
- "added": the EXACT substring of "hanzi" that is NEW versus the previous sentence — i.e. the text that grew this step. It MUST be a verbatim contiguous substring of "hanzi". For the very first step (no previous sentence), "added" equals the entire "hanzi".
- "newWords": words used in "added" that are NOT in the learner's known list. Each {zh, py, en}. Often empty []. Max 2.`;

// Learner-context block shared by the single-step and whole-arc prompt builders.
// "Studied today" words are surfaced separately and marked as the preferred
// material to lean on — reusing what the learner just drilled makes the bloom
// feel tied to their session. Omitted entirely when nothing was studied today.
function learnerContext(vocabContext) {
  const { knownWords = [], weakWords = [], todaysWords = [], hskLevel = 1, studiedCount = 0 } = vocabContext || {};
  const known = knownWords.slice(0, 200).join('、') || '(none yet — use only the most basic HSK 1 words)';
  const weak = weakWords.slice(0, 30).join('、');
  const today = (todaysWords || []).slice(0, 8).join('、');
  return `LEARNER CONTEXT:
- HSK level: ${hskLevel}
- Words studied: ${studiedCount}
- Known words (PREFER these): ${known}${weak ? `\n- Weak words (reinforce ONLY if they fit the same scene): ${weak}` : ''}${today ? `\n- Studied TODAY (at most ONE of these across the whole arc, and ONLY if it fits the scene naturally): ${today}` : ''}`;
}

function buildExpandPrompt({ vocabContext, seed, sentence, step, maxSteps }) {
  const seedLine = seed
    ? `SEED WORD (must appear in every step): ${seed.hanzi}${seed.pinyin ? ` (${seed.pinyin}` : ''}${seed.english ? ` — ${seed.english})` : seed.pinyin ? ')' : ''}`
    : 'SEED WORD: (none — pick a simple common word)';

  const ctx = learnerContext(vocabContext);

  if (!sentence || step === 0) {
    return `${ctx}

${seedLine}

TASK: Produce STEP 1 of ${maxSteps} — the SIMPLEST possible complete sentence (aim 3–7 characters) that uses the seed word, using only very basic known vocabulary. This is the seed the learner will grow. Set "added" to the entire sentence.`;
  }

  return `${ctx}

${seedLine}

CURRENT SENTENCE (step ${step} of ${maxSteps}):
${sentence.hanzi}

TASK: Produce step ${step + 1} of ${maxSteps}. Expand the CURRENT SENTENCE by ONE increment in the SAME scene — keep it recognisable, lean on known words, at most 1 new word. ${step + 1 >= maxSteps ? 'FINAL step: make it complete and natural, still one situation — not a list of new errands.' : ''} Set "added" to the exact new substring of the result.`;
}

// ── One-shot sequence generation ─────────────────────────────────────────────
// Generate the ENTIRE bloom arc (all steps) in a single call. The model plans
// the whole progression up front, so simple→ornate reads as one deliberate arc;
// the client then reveals one step per tap with no further latency.
const SEQUENCE_SYSTEM_PROMPT = `You are a Chinese (Mandarin) tutor running a "sentence bloom" exercise.

GOAL: Grow ONE natural Mandarin sentence across SEVERAL steps and return the WHOLE arc at once. Start tiny, then deepen ONE scene around the seed — not a comma-spliced list of unrelated daily errands. Good arc:
"我过生日。" → "我今天过生日。" → "我今天和朋友一起过生日。" → "我今天和朋友一起过生日，吃了很好吃的蛋糕。"

HARD RULES:
1. EACH STEP MUST CONTAIN THE PREVIOUS STEP, RECOGNISABLE INSIDE IT. Append or insert; never rewrite from scratch.
2. The seed word MUST remain present in EVERY step.
3. ONE SCENE / ONE TIMELINE. Later steps add detail, reason, feeling, place, or result about the SAME situation. FORBIDDEN: stacking unrelated activities (birthday + dinner + laundry + station breakfast). If a word from "studied today" / weak lists does not fit the scene, skip it.
4. STAY COMPREHENSIBLE — most important. Recombine KNOWN words. Across the ENTIRE arc introduce AT MOST 3 new words TOTAL; most steps introduce ZERO. Prefer a simpler known-word sentence over a flashy unknown-word dump.
5. Grow gradually. Step 1: 3–7 characters. Each later step adds roughly one short phrase. Prefer 的/得/了/把/result complements over another bare ，… activity. Final step: natural spoken Mandarin, still one situation (not a laundry list). Aim ≤ ~2–3 commas in the final sentence.
6. Natural, idiomatic Mandarin. Chinese punctuation only in every "hanzi" field.

OUTPUT — a single raw JSON object, no markdown, no code fences, no prose:
{"steps":[{"hanzi":"...","pinyin":"...","english":"...","added":"...","newWords":[{"zh":"...","py":"...","en":"..."}]}, ...]}

The "steps" array MUST have EXACTLY the requested number of steps, in growth order (step 1 first).

FIELD SPEC (per step):
- "hanzi": the full sentence AT THIS STEP (previous step's sentence plus this step's growth). Chinese only.
- "pinyin": exact tone-marked pinyin for EVERY character in "hanzi", in order (e.g. "Wǒ yǒu yì zhī gǒu."). Never abbreviate.
- "english": a natural English translation of this step's full sentence.
- "added": the EXACT substring of THIS step's "hanzi" that is NEW versus the PREVIOUS step — i.e. the text that grew this step. It MUST be a verbatim contiguous substring of this step's "hanzi". For step 1 (no previous), "added" equals the entire "hanzi".
- "newWords": words in this step's "added" that are NOT in the learner's known list. Each {zh, py, en}. Usually []. Max 1 per step, at most 3 across the whole arc — if you would exceed that, rewrite with known words.`;

function buildSequencePrompt({ vocabContext, seed, maxSteps }) {
  const seedLine = seed
    ? `SEED WORD (must appear in every step): ${seed.hanzi}${seed.pinyin ? ` (${seed.pinyin}` : ''}${seed.english ? ` — ${seed.english})` : seed.pinyin ? ')' : ''}`
    : 'SEED WORD: (none — pick a simple common word)';

  const ctx = learnerContext(vocabContext);

  return `${ctx}

${seedLine}

TASK: Produce the COMPLETE bloom arc of EXACTLY ${maxSteps} steps for this seed.
- Step 1: simplest complete sentence (3–7 characters), basic known vocabulary, one clear situation.
- Steps 2–${maxSteps}: keep prior text recognisable; deepen the SAME scene with one short phrase each time, mostly from KNOWN WORDS.
- Across the whole arc: ≤3 new words total (most steps: zero). Skip today/weak words that don't fit the scene.
- Final step: natural spoken Mandarin about that one situation — not a list of unrelated activities.
Return all ${maxSteps} steps in the "steps" array, in order.`;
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
    newWords: cleanNewWords(raw?.newWords).slice(0, 1),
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
      max_tokens: 2200, // whole arc: ~5–6 steps × (hanzi+pinyin+english+newWords)
      temperature: 0.75, // coherent scene > wild variety; still some seed-to-seed difference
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

// A learnable word must contain at least one real Chinese character. The model
// occasionally emits a punctuation mark (e.g. {zh:'"'}) as a "new word"; drop
// those so they never surface as vocabulary anywhere in the app.
const HAS_HANZI = /[㐀-鿿豈-﫿]/u;
function cleanNewWords(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(w => w && typeof w.zh === 'string' && HAS_HANZI.test(w.zh));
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
    newWords: cleanNewWords(parsed.newWords).slice(0, 2),
  };
}
