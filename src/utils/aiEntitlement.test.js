/* global process */
// Contract tests for the server-side AI gate (api/_ai/entitlement.js).
//
// The gate protects the paid LLM/TTS endpoints. The key contract pinned here:
// tts is EXEMPT from BOTH the sign-in AND the Pro/trial requirements (study-drill
// sentence playback rides the same op, and gating it — even just behind sign-in —
// silently downgraded every guest/free learner to the browser Web Speech voice).
// Anonymous tts is allowed with zero Firestore traffic; a signed-in tts call still
// gets the admin bypass + per-user daily cap. chat/expand stay sign-in- and
// Pro-gated with a per-day cap.
//
// firebase-admin is mocked out entirely (the module lazily imports it), so
// these run under the src-only vitest include with no admin credentials.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { checkAiEntitlement } from '../../api/_ai/entitlement.js';
import { normalizeAccessProfile, hasPaidAccess } from './access.js';

const fake = vi.hoisted(() => ({
  profileDoc: {}, // raw users/{uid} doc returned by the profile read
  usageDoc: {},   // aiUsage/{day} doc returned inside the cap transaction
  usageWrites: [],
}));

vi.mock('../../api/_lib/firebaseAdmin.js', () => {
  const usageRef = { __usageRef: true };
  const adminDb = {
    collection: () => ({
      doc: () => ({
        get: async () => ({ exists: true, data: () => fake.profileDoc }),
        collection: () => ({ doc: () => usageRef }),
      }),
    }),
    runTransaction: async (fn) =>
      fn({
        get: async () => ({ exists: true, data: () => fake.usageDoc }),
        set: (ref, data) => { fake.usageWrites.push(data); },
      }),
  };
  return { adminDb, FieldValue: { increment: (n) => ({ __inc: n }) } };
});

// A doc that resolves to paid access (mirrors an active billing subscription).
const PRO_DOC = {
  accessTier: 'individual',
  accessPlan: 'pro_individual_monthly',
  accessStatus: 'active',
  grantSource: 'billing',
  subscriptionId: 'sub_test',
};

// A doc that resolves to FREE. The trial fields must be explicit and in the
// past: normalizeAccessProfile back-fills missing trial fields with a fresh
// 7-day trial starting "now", so a bare {} doc reads as PAID (active trial).
const DAY = 24 * 60 * 60 * 1000;
const FREE_DOC = {
  accessTier: 'free',
  accessPlan: 'free',
  accessStatus: 'trialing',
  grantSource: 'trial',
  trialStartedAt: Date.now() - 30 * DAY,
  trialEndsAt: Date.now() - 23 * DAY, // trial long expired
};

// The default owner allow-list in api/_lib/access.js (DEFAULT_ADMIN_EMAILS).
const ADMIN_EMAIL = 'alvaro.mieres@gmail.com';

describe('checkAiEntitlement', () => {
  beforeEach(() => {
    process.env.AI_REQUIRE_PRO = '1';
    fake.profileDoc = {};
    fake.usageDoc = {};
    fake.usageWrites = [];
  });

  afterEach(() => {
    delete process.env.AI_REQUIRE_PRO;
  });

  it('is a no-op (free for everyone) when AI_REQUIRE_PRO is unset', async () => {
    delete process.env.AI_REQUIRE_PRO;
    expect(await checkAiEntitlement({ uid: null, op: 'chat' })).toEqual({ ok: true });
    expect(await checkAiEntitlement({ uid: null, op: 'tts' })).toEqual({ ok: true });
  });

  it('requires sign-in for the LLM ops (chat, expand) when gating is on', async () => {
    for (const op of ['chat', 'expand']) {
      const gate = await checkAiEntitlement({ uid: null, op });
      expect(gate.ok).toBe(false);
      expect(gate.status).toBe(401);
    }
  });

  it('allows anonymous tts (no uid) with gating on — and touches no Firestore', async () => {
    const gate = await checkAiEntitlement({ uid: null, op: 'tts' });
    expect(gate).toEqual({ ok: true });
    // No uid means no per-user key: the cap transaction never runs.
    expect(fake.usageWrites).toHaveLength(0);
  });

  it('exempts tts from the Pro requirement so free signed-in users keep real drill audio', async () => {
    // Precondition: the fixture really is a FREE profile (guards against a
    // normalization change flipping it to Pro and voiding the test).
    expect(hasPaidAccess(normalizeAccessProfile(FREE_DOC))).toBe(false);

    fake.profileDoc = FREE_DOC;
    const gate = await checkAiEntitlement({ uid: 'free-user', op: 'tts' });
    expect(gate).toEqual({ ok: true });
    // The daily cap still counted the call.
    expect(fake.usageWrites).toHaveLength(1);
    expect(fake.usageWrites[0].tts).toEqual({ __inc: 1 });
  });

  it('still requires Pro for the LLM ops (chat, expand)', async () => {
    fake.profileDoc = FREE_DOC;
    for (const op of ['chat', 'expand']) {
      const gate = await checkAiEntitlement({ uid: 'free-user', op });
      expect(gate.ok).toBe(false);
      expect(gate.status).toBe(402);
    }
  });

  it('lets a paying user through the LLM ops', async () => {
    // Precondition: the fixture really resolves to paid access.
    expect(hasPaidAccess(normalizeAccessProfile(PRO_DOC))).toBe(true);

    fake.profileDoc = PRO_DOC;
    expect(await checkAiEntitlement({ uid: 'pro-user', op: 'chat' })).toEqual({ ok: true });
    expect(await checkAiEntitlement({ uid: 'pro-user', op: 'expand' })).toEqual({ ok: true });
  });

  it('still enforces the per-day tts cap for exempt (non-Pro) users', async () => {
    fake.usageDoc = { tts: 240 }; // default AI_DAILY_TTS_CAP
    const gate = await checkAiEntitlement({ uid: 'free-user', op: 'tts' });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(429);
  });

  // The owner/admin bug: the operator's own account was blocked by their paywall.
  it('grants the owner/admin email every op even with a FREE billing doc', async () => {
    fake.profileDoc = FREE_DOC;       // owner's doc is not marked paid...
    fake.usageDoc = { chat: 999, expand: 999, tts: 999 }; // ...and is over every cap
    for (const op of ['chat', 'expand', 'tts']) {
      const gate = await checkAiEntitlement({ uid: 'owner-uid', email: ADMIN_EMAIL, op });
      expect(gate).toEqual({ ok: true });
    }
    // Bypass happens before the cap transaction — no usage is written for admin.
    expect(fake.usageWrites).toHaveLength(0);
  });

  it('matches the admin email case-insensitively (verified emails may be mixed-case)', async () => {
    fake.profileDoc = FREE_DOC;
    const gate = await checkAiEntitlement({ uid: 'owner-uid', email: ADMIN_EMAIL.toUpperCase(), op: 'expand' });
    expect(gate).toEqual({ ok: true });
  });

  it('does NOT grant a non-admin email (bypass is not a blanket open door)', async () => {
    fake.profileDoc = FREE_DOC;
    const gate = await checkAiEntitlement({ uid: 'free-user', email: 'learner@example.com', op: 'expand' });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(402);
  });
});
