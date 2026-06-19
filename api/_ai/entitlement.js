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
//   1. requires a verified Firebase uid (caller passes guard.uid),
//   2. reads the user's access profile and requires hasPaidAccess (active
//      subscription OR active 7-day trial),
//   3. enforces a per-user, per-UTC-day call cap per op so even an entitled
//      account can't run the bill to the moon.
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
 * @param {string|null} opts.uid  verified Firebase uid from the request guard
 * @param {string} opts.op        'chat' | 'expand' | 'tts'
 * @returns {Promise<{ok:true}|{ok:false,status:number,error:string}>}
 */
export async function checkAiEntitlement({ uid, op }) {
  // Dormant: feature is free for everyone, no Firestore involved.
  if (!aiGatingEnabled()) return { ok: true };

  if (!uid) {
    return { ok: false, status: 401, error: 'Please sign in to use this feature.' };
  }

  let adminDb;
  let FieldValue;
  let normalizeAccessProfile;
  let hasPaidAccess;
  try {
    ({ adminDb, FieldValue } = await import('../_lib/firebaseAdmin.js'));
    ({ normalizeAccessProfile, hasPaidAccess } = await import('../../src/utils/access.js'));
  } catch (err) {
    // Gating was explicitly turned on but the admin SDK can't initialise (missing
    // creds). Fail CLOSED — better to error than to give the paid tier away.
    console.error('AI entitlement: admin SDK unavailable —', err?.message || err);
    return { ok: false, status: 503, error: 'Service temporarily unavailable. Please try again shortly.' };
  }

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
