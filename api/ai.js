// Consolidated LLM/TTS entrypoint for the Tea House + Sentence Bloom features.
//
// Vercel's Hobby plan caps a deployment at 12 Serverless Functions, and the
// schools/monetization backend already uses most of them. Rather than burn one
// slot each on chat, expand, and tts, this single function dispatches all three
// — the per-feature generation logic lives in api/_ai/* (an underscore dir, so
// Vercel does NOT count those files as functions).
//
// Routing: vercel.json rewrites map the original public paths onto this handler
// with an ?op query, so the client (and TTS callers) keep calling /api/chat,
// /api/expand, /api/tts unchanged:
//   /api/chat   -> /api/ai?op=chat
//   /api/expand -> /api/ai?op=expand
//   /api/tts    -> /api/ai?op=tts
//   /api/coach  -> /api/ai?op=coach
import { applyGuards } from './_guard.js';
import { checkAiEntitlement } from './_ai/entitlement.js';
import { generateYunReply } from './_ai/chat.js';
import { generateExpansion, generateSequence } from './_ai/expand.js';
import { synthesizeYun } from './_ai/tts.js';
import { getOrCreateCoachLine } from './_ai/coach.js';

// Map a thrown DeepSeek/xAI error to a user-facing message + HTTP status.
function errorResponse(err, fallback) {
  const status = err?.status || 500;
  const msg = (err?.status === 401 || err?.status === 402)
    ? 'AI auth/billing error — check the API key and that the account has credit'
    : err?.status === 429 ? 'Rate limited — try again in a moment'
    : err?.message || fallback;
  return { status: status >= 400 && status < 600 ? status : 500, msg };
}

// The owner host beta.duomian.app serves the trainer and TTS while the public
// site is closed behind the waitlist (see vercel.json redirects).
function isBetaOwnerHost(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  return host === 'beta.duomian.app';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const op = (req.query?.op || 'chat').toString();

  // TTS can fan out to several short calls per Tea House reply, so it gets a
  // higher rate-limit ceiling than the text endpoints. Coach can fire a few
  // times per rough drill stretch (one per missed card), so it sits a notch
  // above chat/expand — still bounded, and warm-cache misses never reach here.
  const limit = op === 'tts' ? 40 : op === 'coach' ? 30 : 20;
  const guard = await applyGuards(req, res, { limit });
  if (!guard.ok) return;

  // beta.duomian.app is a public URL that reaches TTS (other AI ops still
  // redirect there), so TTS always needs a verified Firebase user on that host.
  if (op === 'tts' && !guard.uid && isBetaOwnerHost(req)) {
    return res.status(401).json({ error: 'Please sign in to use this feature.' });
  }

  // Pro/trial entitlement + per-user daily cap. No-op unless AI_REQUIRE_PRO is
  // set, so the dormant (free-for-all) deploy is unaffected.
  const gate = await checkAiEntitlement({ uid: guard.uid, email: guard.email, op });
  if (!gate.ok) return res.status(gate.status).json({ error: gate.error });

  try {
    if (op === 'tts') {
      if (!process.env.XAI_API_KEY) {
        return res.status(500).json({ error: 'XAI_API_KEY not configured' });
      }
      const { text, speed = 1.0, voice } = req.body || {};
      if (!text) return res.status(400).json({ error: 'Missing text' });
      const audio = await synthesizeYun(text, speed, voice);
      res.setHeader('Content-Type', 'audio/mpeg');
      // Every retry came back cut off: play it, but the client must not cache it.
      if (audio.truncated) res.setHeader('X-TTS-Truncated', '1');
      res.setHeader('Cache-Control', 'public, max-age=86400'); // cache 24h
      return res.send(audio);
    }

    if (op === 'expand') {
      if (!process.env.DEEPSEEK_API_KEY) {
        return res.status(500).json({ error: 'DEEPSEEK_API_KEY not configured' });
      }
      const { seed, sentence, step, maxSteps, vocabContext, mode } = req.body || {};
      if (!vocabContext) return res.status(400).json({ error: 'Missing vocabContext' });
      // One-shot arc: generate every step at once so the client reveals each
      // level instantly with no per-tap wait.
      if (mode === 'sequence') {
        const steps = await generateSequence({ seed, maxSteps, vocabContext });
        return res.status(200).json({ steps });
      }
      const parsed = await generateExpansion({ seed, sentence, step, maxSteps, vocabContext });
      return res.status(200).json(parsed);
    }

    if (op === 'coach') {
      if (!process.env.DEEPSEEK_API_KEY) {
        return res.status(500).json({ error: 'DEEPSEEK_API_KEY not configured' });
      }
      const { target, wrong, mode, reason, tip } = req.body || {};
      // Need a concrete confusion pair with real ids to key the cache; anything
      // else is a client bug — reject rather than spend a call on a junk tuple.
      if (!target?.id || !target?.hanzi || !wrong?.id || !wrong?.hanzi) {
        return res.status(400).json({ error: 'Missing target/wrong word' });
      }
      const { line } = await getOrCreateCoachLine({ target, wrong, mode, reason, tip });
      return res.status(200).json({ line });
    }

    // Default: Tea House chat.
    if (!process.env.DEEPSEEK_API_KEY) {
      return res.status(500).json({ error: 'DEEPSEEK_API_KEY not configured' });
    }
    const { messages, vocabContext, gameMode } = req.body || {};
    if (!messages || !vocabContext) {
      return res.status(400).json({ error: 'Missing messages or vocabContext' });
    }
    if (messages.length > 60) {
      return res.status(400).json({ error: 'Conversation too long. Please start a new chat.' });
    }
    const parsed = await generateYunReply({ messages, vocabContext, gameMode });
    return res.status(200).json(parsed);
  } catch (err) {
    console.error(`AI API error (op=${op}):`, err?.status, err?.message || err);
    if (op === 'tts') {
      return res.status(err?.status || 500).json({ error: 'TTS generation failed' });
    }
    const { status, msg } = errorResponse(err, op === 'expand' ? 'Failed to expand the sentence' : 'Failed to generate response');
    return res.status(status).json({ error: msg });
  }
}
