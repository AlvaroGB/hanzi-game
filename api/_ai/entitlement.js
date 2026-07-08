/* global process */
// Server-side Pro/trial gate + daily fair-use caps for the paid AI endpoints
// (chat, expand, tts). This is the real money protection: the client-side
// paywall only hides buttons, but anyone who finds /api/chat can spend the
// DeepSeek/xAI budget directly. This module ties spend to an entitled account.
//
// DORMANT BY DEFAULT. The whole check is a no-op unless AI_REQUIRE_PRO is set,
// so a stock deploy (no Stripe, no Firebase Admin) keeps the AI features free
// for everyone and makes zero Firestore calls. Turn it on in prod alongside the
// billing env vars (see the prod runbook). When enabled it:
//   1. requires a verified Firebase uid for the LLM ops (chat, expand). TTS is
//      the exception — it's free for EVERYONE, signed-out guests included: the
//      study drills' sentence playback rides the same op, and gating it (even
//      just behind sign-in) silently downgrades every guest/free learner to the
//      browser's Web Speech voice (src/minimal/audio.js falls back on any
//      /api/tts error). TTS is cheap per call and is instead protected by the
//      guard's origin allow-list + per-minute rate limit; a per-user daily cap
//      still applies when a uid is present.
//   2. reads the user's access profile and requires hasPaidAccess (active
//      subscription OR active 7-day trial) — for the LLM ops (chat, expand)
//      only. TTS is exempt from the Pro check for the same reason.
//   3. enforces a per-user, per-UTC-day call cap per op so even an entitled
//      account can't run the bill to the moon (skipped for anonymous tts, which
//      has no per-user key — origin + rate limit cover it).
//
// firebase-admin is imported lazily so this file never breaks module load on an
// environment without admin credentials (the dormant case).

const truthy = (v) => v === '1' || v === 'true' || v === 'yes';

export function aiGatingEnabled() {
  return truthy(process.env.AI_REQUIRE_PRO);
}

// Generous daily ceilings — a typical learner never comes close. Tunable via env
// so we can dial them without a redeploy. TTS fans out a few short calls per
// Tea House reply, so it gets the highest ceiling.
function capFor(op) {
  const caps = {
    chat: Number(process.env.AI_DAILY_CHAT_CAP || 80),
    expand: Number(process.env.AI_DAILY_EXPAND_CAP || 30),
    tts: Number(process.env.AI_DAILY_TTS_CAP || 240),
  };
  return caps[op] ?? 80;
}

// UTC day bucket so the counter resets at a predictable, timezone-stable instant.
function dayKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10); // YYYY-MM-DD
}

/**
 * @param {object} opts
 * @param {string|null} opts.uid    verified Firebase uid from the request guard
 * @param {string|null} opts.email  verified email from the guard (for admin bypass)
 * @param {string} opts.op          'chat' | 'expand' | 'tts'
 * @returns {Promise<{ok:true}|{ok:false,status:number,error:string}>}
 */
export async function checkAiEntitlement({ uid, email, op }) {
  // Dormant: feature is free for everyone, no Firestore involved.
  if (!aiGatingEnabled()) return { ok: true };

  // TTS is free for EVERYONE — including signed-out guests. Study-drill sentence
  // playback rides this op, and requiring sign-in silently downgrades every
  // guest/free learner to the browser's Web Speech voice (src/minimal/audio.js
  // falls back on any /api/tts error). With no uid there's no per-user key to
  // count against, so we skip Firestore entirely and rely on the guard's origin
  // allow-list + per-minute rate limit. A verified uid still gets the admin
  // bypass + per-user daily cap below.
  if (op === 'tts' && !uid) {
    return { ok: true };
  }

  if (!uid) {
    return { ok: false, status: 401, error: 'Please sign in to use this feature.' };
  }

  let adminDb;
  let FieldValue;
  let normalizeAccessProfile;
  let hasPaidAccess;
  let isAdminEmail;
  try {
    ({ adminDb, FieldValue } = await import('../_lib/firebaseAdmin.js'));
    ({ normalizeAccessProfile, hasPaidAccess } = await import('../../src/utils/access.js'));
    ({ isAdminEmail } = await import('../_lib/access.js'));
  } catch (err) {
    // Gating was explicitly turned on but the admin SDK can't initialise (missing
    // creds). Fail CLOSED — better to error than to give the paid tier away.
    console.error('AI entitlement: admin SDK unavailable —', err?.message || err);
    return { ok: false, status: 503, error: 'Service temporarily unavailable. Please try again shortly.' };
  }

  // Owner/admin accounts bypass the paywall entirely — the operator must never be
  // locked out of their own Pro features regardless of their billing doc (mirrors
  // the admin bypass in api/classes/create.js). Skips the Pro check AND the daily
  // cap. isAdminEmail is a pure env/allow-list check (api/_lib/access.js).
  if (isAdminEmail(email)) return { ok: true };

  // Pro/trial requirement — LLM ops only. TTS stays available to every learner
  // (see the header comment) and skips the profile read entirely (the daily-cap
  // transaction below is its only Firestore traffic for a signed-in tts call).
  if (op !== 'tts') {
    let profile;
    try {
      const snap = await adminDb.collection('users').doc(uid).get();
      profile = normalizeAccessProfile(snap.exists ? snap.data() : {});
    } catch (err) {
      console.error('AI entitlement: profile read failed —', err?.message || err);
      return { ok: false, status: 503, error: 'Service temporarily unavailable. Please try again shortly.' };
    }

    if (!hasPaidAccess(profile)) {
      return {
        ok: false,
        status: 402,
        error: 'This is a Pro feature. Start your free trial to unlock Tea House and Sentence Bloom.',
      };
    }
  }

  // Per-user daily cap, enforced atomically so concurrent calls can't overshoot.
  const cap = capFor(op);
  const day = dayKey();
  const usageRef = adminDb.collection('users').doc(uid).collection('aiUsage').doc(day);
  try {
    const allowed = await adminDb.runTransaction(async (tx) => {
      const doc = await tx.get(usageRef);
      const data = doc.exists ? doc.data() : {};
      const used = Number(data[op] || 0);
      if (used >= cap) return false;
      tx.set(
        usageRef,
        {
          [op]: (FieldValue && FieldValue.increment) ? FieldValue.increment(1) : used + 1,
          day,
          updatedAt: Date.now(),
        },
        { merge: true },
      );
      return true;
    });
    if (!allowed) {
      return {
        ok: false,
        status: 429,
        error: `You've hit today's ${op} limit. It resets at midnight UTC — see you tomorrow!`,
      };
    }
  } catch (err) {
    // Don't punish a paying user for a transient Firestore hiccup on the COUNTER
    // (entitlement already passed). Log and let the call through.
    console.error('AI entitlement: usage counter failed (allowing call) —', err?.message || err);
  }

  return { ok: true };
}
