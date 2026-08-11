/* global process */
// "Why am I wrong?" micro-coach (B1) — one crisp discriminating line generated
// when a learner misses a multiple-choice card with a concrete wrong choice.
//
// COST DISCIPLINE (Tier B in docs/LLM_LEVERAGE_IDEAS.md). The explanation for a
// confusion pair is identical for every learner, so it is keyed on the finite
// tuple (targetId, drill-mode, wrongId) and cached in a SHARED, world-readable
// Firestore collection `coaching/{key}`. Flow on a miss:
//   1. client reads coaching/{key} directly (world-readable rule) — no LLM;
//   2. hit  → renders instantly, $0;
//   3. miss → POST /api/coach → this module re-checks the cache (Admin SDK, to
//      dedupe concurrent cold misses), else calls DeepSeek ONCE (~40 tokens),
//      write-throughs the result, and returns it.
// The tuple space is finite, so steady-state cost → ~0 (the Nth learner to
// confuse a pair pays nothing). Never blocks the drill: the client shows the
// line if/when it arrives and shows nothing otherwise.
//
// Pure generation logic + a thin cache wrapper only — the HTTP entrypoint and
// abuse/entitlement guards live in the consolidated dispatcher api/ai.js (Vercel
// Hobby's 12-function cap: chat/expand/tts/coach all share one function).

import { coachCacheKey } from '../../src/utils/coachCacheKey.js';

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

const SYSTEM_PROMPT = `You are a warm Chinese (Mandarin) tutor for HSK 1–3 beginners. Talk like a sharp friend who actually knows the language, not a dictionary or a textbook.

A learner just picked the WRONG option in a multiple-choice drill. Write a short coaching note in ENGLISH that helps them tell the two words apart next time.

HARD RULES:
1. One or two short sentences. Roughly 12–35 words total. No preamble ("Remember," "Here's the thing"), no lists, no line breaks, no wrapping quotes.
2. Reference the two words by their Chinese characters (hanzi). Pinyin only if a sound contrast is the point.
3. Be CONTRASTIVE and concrete. Name the real difference (usage, register, result vs action, visual form). Never "X = definition; Y = definition" dictionary form.
4. Sound human: a tiny example or a "when would I say this?" beat beats a formal gloss. No grammar jargon. No em dashes.
5. Output ONLY the note itself — no JSON, no markdown, no labels.

Examples of the target style:
- "您 is the polite you: teachers, elders, strangers. 你 is for equals and friends."
- "看 is the action: look! 看见 is the result: you saw it."
- "A language is something you learned. That's 会. 能 is more 'can I right now?'"`;

// Short human label for the drill context so the model tailors the contrast
// (a look-alike miss wants a visual cue; a meaning miss wants a sense cue).
const MODE_HINT = {
  'char-disc': 'the learner confused two look-alike characters — emphasise the visual/meaning difference',
  'char-pick': 'the learner picked the wrong character for a meaning — emphasise how the characters/meanings differ',
  antonym: 'the learner picked the wrong "opposite" — emphasise the meaning contrast',
  synonym: 'the learner picked a word that does NOT mean the same — emphasise how the meanings differ',
  context: 'the learner misread the word\'s meaning in a sentence — emphasise the meaning difference',
  'listen-choice': 'the learner misheard a sound-alike word — emphasise the sound (initial/final/tone) difference, not just meaning',
};

function fmtWord(w) {
  if (!w) return '(unknown)';
  const py = w.pinyin ? ` (${w.pinyin})` : '';
  const en = w.english ? ` — ${String(w.english).split(/[,;(]/)[0].trim()}` : '';
  return `${w.hanzi}${py}${en}`;
}

function buildUserPrompt({ target, wrong, mode, reason, tip }) {
  const lines = [
    `TARGET (the correct answer the learner was asked for): ${fmtWord(target)}`,
    `PICKED (what the learner wrongly chose): ${fmtWord(wrong)}`,
  ];
  const hint = MODE_HINT[mode];
  if (hint) lines.push(`CONTEXT: ${hint}.`);
  if (reason) lines.push(`WHY THEY'RE CONFUSABLE (hint, do not quote verbatim): ${reason}`);
  if (tip) lines.push(`A CURATED NOTE ON THE PAIR (hint, rephrase in your own words): ${tip}`);
  lines.push(`\nWrite the single coaching line that helps them distinguish ${target?.hanzi || 'the answer'} from ${wrong?.hanzi || 'their pick'}.`);
  return lines.join('\n');
}

// Collapse the model output to a single clean line: strip code fences / markdown
// bullets, join to one line, drop wrapping quotes, and clamp length. Defence in
// depth against the model padding with preamble despite the prompt.
function sanitizeLine(text) {
  let s = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*[-*•]\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Drop a single pair of wrapping quotes the model sometimes adds.
  s = s.replace(/^["“”'']\s*/, '').replace(/\s*["“”'']$/, '').trim();
  // One sentence: keep through the first terminal punctuation if the model ran on.
  if (s.length > 200) {
    const cut = s.slice(0, 200);
    const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('！'), cut.lastIndexOf('。'));
    s = (lastStop > 40 ? cut.slice(0, lastStop + 1) : cut).trim();
  }
  return s;
}

// Pure DeepSeek call — one short line out. Throws (with .status) on API error so
// the dispatcher can map it. Used directly by the Vite dev middleware too.
export async function generateCoachLine({ target, wrong, mode, reason, tip }) {
  const resp = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      max_tokens: 90, // short human note — hard ceiling on cold-miss spend
      temperature: 0.4, // crisp and consistent, not creative
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt({ target, wrong, mode, reason, tip }) },
      ],
    }),
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    const err = new Error(`DeepSeek API ${resp.status}: ${body.slice(0, 200)}`);
    err.status = resp.status;
    throw err;
  }

  const data = await resp.json();
  const line = sanitizeLine(data?.choices?.[0]?.message?.content || '');
  if (!line) {
    const err = new Error('Coach: model returned an empty line.');
    err.status = 502;
    throw err;
  }
  return line;
}

// Lazy Admin SDK so this module never breaks import on a deploy without admin
// creds (dev / dormant) — matching the entitlement + guard modules.
async function getAdminDb() {
  try {
    const { adminDb } = await import('../_lib/firebaseAdmin.js');
    return adminDb || null;
  } catch {
    return null; // no admin creds → cache is a no-op, we just generate
  }
}

// Cache-first: (defensively) re-check the shared cache with the Admin SDK, then
// generate + write-through. Returns { line, cached }. The client already did a
// world-readable read before calling us; the server re-check dedupes concurrent
// cold misses across users so a hot new pair is generated once, not N times.
export async function getOrCreateCoachLine({ target, wrong, mode, reason, tip }) {
  const key = coachCacheKey({ targetId: target?.id, mode, wrongId: wrong?.id });
  const adminDb = await getAdminDb();

  if (adminDb) {
    try {
      const snap = await adminDb.collection('coaching').doc(key).get();
      if (snap.exists) {
        const line = snap.data()?.line;
        if (line) return { line, cached: true };
      }
    } catch (err) {
      // A read hiccup shouldn't cost the learner their tip — fall through to gen.
      console.error('coach: cache read failed —', err?.message || err);
    }
  }

  const line = await generateCoachLine({ target, wrong, mode, reason, tip });

  if (adminDb) {
    // Write-through, best-effort. A failed write just means the next miss on this
    // pair regenerates — correctness holds, only the cost saving is deferred.
    adminDb
      .collection('coaching')
      .doc(key)
      .set(
        {
          line,
          targetId: target?.id || null,
          wrongId: wrong?.id || null,
          mode: mode || null,
          model: DEEPSEEK_MODEL,
          createdAt: Date.now(),
        },
        { merge: true },
      )
      .catch((err) => console.error('coach: cache write failed —', err?.message || err));
  }

  return { line, cached: false };
}
