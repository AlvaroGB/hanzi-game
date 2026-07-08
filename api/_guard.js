// Shared request guard for the paid LLM/TTS endpoints (chat, expand, tts).
//
// These endpoints each cost real money per call (DeepSeek / xAI). Without a
// guard, anyone who finds the URL can POST in a loop and run up the bill. This
// module layers three defenses, all zero-dependency so they work on a stock
// Vercel deploy:
//
//   1. Origin allow-list   — reject browser calls from other sites and the
//      obvious "no Origin/Referer at all" script case. (Not a hard boundary —
//      a determined attacker can spoof Origin — but it stops opportunistic and
//      cross-site abuse for free.)
//   2. Rate limiting       — per-instance sliding window keyed by user/IP.
//      Best-effort on serverless (each warm instance has its own counter); set
//      UPSTASH_* and swap in a shared store for hard limits. Still stops a
//      single client hammering a warm instance.
//   3. Firebase ID-token   — when REQUIRE_AUTH is on, require a valid Firebase
//      auth token (verified via Google's Identity Toolkit REST API — no
//      firebase-admin dependency). Ties spend to real accounts and lets the
//      rate limiter key on uid. Off by default so guest play keeps working
//      until the paid tier lands. Callers may pass allowAnonymous to opt a
//      specific op out of this requirement (the tts op does — sentence audio
//      must work for guests; it leans on origin + rate limit instead). A token
//      is still verified and honored when present, even for anonymous ops.
//
// The dev server (vite.config.js) calls the generate* functions directly and
// never hits these handlers, so local development is unaffected.

const WINDOW_MS = 60_000;

// key -> number[] of request timestamps within the window
const _hits = new Map();

function rateLimit(key, max) {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;
  const arr = (_hits.get(key) || []).filter((t) => t > cutoff);
  arr.push(now);
  _hits.set(key, arr);
  // Opportunistic cleanup so the Map can't grow unbounded on a long-lived instance.
  if (_hits.size > 5000) {
    for (const [k, v] of _hits) {
      if (!v.length || v[v.length - 1] < cutoff) _hits.delete(k);
    }
  }
  const remaining = Math.max(0, max - arr.length);
  return { ok: arr.length <= max, remaining, retryAfter: Math.ceil(WINDOW_MS / 1000) };
}

function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

// Hosts allowed to call the API. Derived from the request's own host (so it
// works on any domain the app is actually served from — custom domain or
// *.vercel.app — with no config) plus an optional ALLOWED_ORIGINS env list.
function allowedHosts(req) {
  const set = new Set();
  if (req.headers.host) set.add(req.headers.host.toLowerCase());
  const extra = process.env.ALLOWED_ORIGINS || '';
  for (const o of extra.split(',')) {
    const t = o.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (t) set.add(t);
  }
  return set;
}

function originHost(req) {
  const raw = req.headers.origin || req.headers.referer || '';
  if (!raw) return null;
  try { return new URL(raw).host.toLowerCase(); } catch { return null; }
}

// Verify a Firebase ID token without the Admin SDK, via Google's public REST
// endpoint. Returns { uid, email } on success, null otherwise. The email lets
// downstream gates recognise the owner/admin account (see the AI entitlement
// bypass). Uses the (public) web API key — set FIREBASE_API_KEY in the env.
async function verifyIdToken(idToken) {
  const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!apiKey || !idToken) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const u = data?.users?.[0];
    if (!u?.localId) return null;
    return { uid: u.localId, email: u.email || null };
  } catch {
    return null;
  }
}

const truthy = (v) => v === '1' || v === 'true' || v === 'yes';

/**
 * Run all guards. On rejection, writes the response and returns { ok: false }.
 * On success returns { ok: true, uid }.
 *
 * @param {object} opts
 * @param {number}  opts.limit           max requests per 60s window for this endpoint
 * @param {boolean} opts.allowAnonymous  when true, skip ONLY the REQUIRE_AUTH 401
 *   (origin, GAME_PASSWORD, and rate-limit still run; a bearer token is still
 *   verified and uid/email returned when present). Used for the tts op, which is
 *   free for guests and defended by origin + rate limit instead of sign-in.
 */
export async function applyGuards(req, res, { limit = 20, allowAnonymous = false } = {}) {
  // 1. Origin allow-list
  const oh = originHost(req);
  const allowed = allowedHosts(req);
  if (!oh || !allowed.has(oh)) {
    res.status(403).json({ error: 'Forbidden' });
    return { ok: false };
  }

  // 2. Optional legacy shared-secret gate (defense-in-depth; off unless set)
  if (process.env.GAME_PASSWORD && req.headers['x-game-password'] !== process.env.GAME_PASSWORD) {
    res.status(401).json({ error: 'Unauthorized' });
    return { ok: false };
  }

  // 3. Firebase auth (token always honored if present; required only when on)
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const verified = bearer ? await verifyIdToken(bearer) : null;
  const uid = verified?.uid || null;
  const email = verified?.email || null;
  if (truthy(process.env.REQUIRE_AUTH) && !uid && !allowAnonymous) {
    res.status(401).json({ error: 'Please sign in to use this feature.' });
    return { ok: false };
  }

  // 4. Rate limit, keyed by uid when known (steadier than IP), else IP.
  const key = uid ? `u:${uid}` : `ip:${clientIp(req)}`;
  const rl = rateLimit(key, limit);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    res.status(429).json({ error: 'Too many requests — please slow down and try again shortly.' });
    return { ok: false };
  }

  return { ok: true, uid, email };
}
