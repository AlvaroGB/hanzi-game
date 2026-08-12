/* eslint-env node */
// Guard auth-verification tests. Focused on verifyIdToken's admin-primary /
// REST-fallback contract via applyGuards, because that path caused a prod
// outage: EVERY signed-in call to /api/expand & /api/chat returned 401 when
// the REST web-API-key lookup failed server-side. All mocks are hermetic —
// no real network, no real firebase-admin init.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A minimal req/res pair. Origin + host match so the origin allow-list passes
// and we exercise the auth branch specifically. A bearer token is present by
// default (the client always sends one when signed in).
function makeReqRes({ authorization = 'Bearer token-abc' } = {}) {
  const req = {
    headers: {
      host: 'app.test',
      origin: 'https://app.test',
      authorization,
    },
    socket: { remoteAddress: '127.0.0.1' },
  };
  const res = {
    statusCode: null,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(k, v) { this.headers[k] = v; },
  };
  return { req, res };
}

const ADMIN_MODULE = './_lib/firebaseAdmin.js';

beforeEach(() => {
  vi.resetModules();
  delete process.env.REQUIRE_AUTH;
  delete process.env.FIREBASE_API_KEY;
  delete process.env.VITE_FIREBASE_API_KEY;
  delete process.env.GAME_PASSWORD;
  delete process.env.ALLOWED_ORIGINS;
});

afterEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('applyGuards — verifyIdToken (admin primary, REST fallback)', () => {
  it('admin verify succeeds → ok:true with uid/email, no 401 under REQUIRE_AUTH', async () => {
    process.env.REQUIRE_AUTH = '1';
    const verifyIdToken = vi.fn().mockResolvedValue({ uid: 'u123', email: 'owner@b.com' });
    vi.doMock(ADMIN_MODULE, () => ({ adminAuth: { verifyIdToken } }));

    const { applyGuards } = await import('./_guard.js');
    const { req, res } = makeReqRes();
    const out = await applyGuards(req, res, { limit: 20 });

    expect(out).toEqual({ ok: true, uid: 'u123', email: 'owner@b.com' });
    expect(res.statusCode).toBe(null); // never wrote a 401
    expect(verifyIdToken).toHaveBeenCalledWith('token-abc');
  });

  it('admin unavailable (no creds) → falls back to REST lookup and resolves uid/email', async () => {
    process.env.REQUIRE_AUTH = '1';
    process.env.FIREBASE_API_KEY = 'web-api-key';
    // Simulate firebaseAdmin.js throwing at import (missing FIREBASE_ADMIN_* creds).
    vi.doMock(ADMIN_MODULE, () => { throw new Error('Missing Firebase Admin credentials'); });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ users: [{ localId: 'rest-uid', email: 'rest@b.com' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { applyGuards } = await import('./_guard.js');
    const { req, res } = makeReqRes();
    const out = await applyGuards(req, res, { limit: 20 });

    expect(out).toEqual({ ok: true, uid: 'rest-uid', email: 'rest@b.com' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('accounts:lookup?key=web-api-key');
  });

  it('admin present but token rejected → uid null → 401 under REQUIRE_AUTH, no REST fallback', async () => {
    process.env.REQUIRE_AUTH = '1';
    process.env.FIREBASE_API_KEY = 'web-api-key'; // present, but must NOT be used
    const verifyIdToken = vi.fn().mockRejectedValue(new Error('token expired'));
    vi.doMock(ADMIN_MODULE, () => ({ adminAuth: { verifyIdToken } }));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { applyGuards } = await import('./_guard.js');
    const { req, res } = makeReqRes();
    const out = await applyGuards(req, res, { limit: 20 });

    expect(out).toEqual({ ok: false });
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Please sign in to use this feature.' });
    expect(fetchMock).not.toHaveBeenCalled(); // configured admin rejection is definitive
  });

  it('both admin and REST fail → uid null → 401 when REQUIRE_AUTH truthy', async () => {
    process.env.REQUIRE_AUTH = '1';
    // No FIREBASE_API_KEY set, and admin import throws → no way to resolve uid.
    vi.doMock(ADMIN_MODULE, () => { throw new Error('no creds'); });

    const { applyGuards } = await import('./_guard.js');
    const { req, res } = makeReqRes();
    const out = await applyGuards(req, res, { limit: 20 });

    expect(out).toEqual({ ok: false });
    expect(res.statusCode).toBe(401);
  });

  it('no auth resolvable but REQUIRE_AUTH off → ok:true with uid null (free-for-all preserved)', async () => {
    // REQUIRE_AUTH unset; admin import throws; no web key.
    vi.doMock(ADMIN_MODULE, () => { throw new Error('no creds'); });

    const { applyGuards } = await import('./_guard.js');
    const { req, res } = makeReqRes();
    const out = await applyGuards(req, res, { limit: 20 });

    expect(out.ok).toBe(true);
    expect(out.uid).toBe(null);
    expect(out.email).toBe(null);
    expect(res.statusCode).toBe(null);
  });

  it('rate-limits signed-in callers by uid, not shared IP', async () => {
    const verifyIdToken = vi.fn(async (token) => ({
      uid: token === 'token-b' ? 'uid-b' : 'uid-a',
      email: `${token}@b.com`,
    }));
    vi.doMock(ADMIN_MODULE, () => ({ adminAuth: { verifyIdToken } }));

    const { applyGuards } = await import('./_guard.js');

    const firstA = makeReqRes({ authorization: 'Bearer token-a' });
    const secondA = makeReqRes({ authorization: 'Bearer token-a' });
    const firstB = makeReqRes({ authorization: 'Bearer token-b' });

    await expect(applyGuards(firstA.req, firstA.res, { limit: 1 }))
      .resolves.toMatchObject({ ok: true, uid: 'uid-a' });
    await expect(applyGuards(secondA.req, secondA.res, { limit: 1 }))
      .resolves.toEqual({ ok: false });
    expect(secondA.res.statusCode).toBe(429);

    await expect(applyGuards(firstB.req, firstB.res, { limit: 1 }))
      .resolves.toMatchObject({ ok: true, uid: 'uid-b' });
    expect(firstB.res.statusCode).toBe(null);
  });
});
