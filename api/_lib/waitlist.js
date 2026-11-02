/* eslint-env node */
/* global Buffer */
// Waitlist signup (duomian.app while the app is closed). Pure validation +
// a handler factory so tests can inject a fake Firestore — no real writes.
export const MAX_BODY_BYTES = 2048;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignup(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'invalid' };
  if (body.website) return { ok: true, honeypot: true }; // bots fill the hidden field
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return { ok: false, error: 'invalid_email' };
  if (body.consent !== true) return { ok: false, error: 'consent_required' };
  const lang = typeof body.lang === 'string' ? body.lang.slice(0, 16) : 'en';
  return { ok: true, doc: { email, consent: true, lang, source: 'duomian.app' } };
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') {
    if (Buffer.byteLength(JSON.stringify(req.body)) > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
    return req.body;
  }
  let raw = '';
  if (typeof req.body === 'string') raw = req.body;
  else {
    for await (const chunk of req) {
      raw += chunk;
      if (Buffer.byteLength(raw) > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
    }
  }
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('bad_json'), { status: 400 }); }
}

// getStore() → { add(doc) } ; only called for a valid, non-honeypot signup.
export function createWaitlistHandler(getStore) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return send(res, 405, { ok: false, error: 'method_not_allowed' });
    }
    if (Number(req.headers?.['content-length'] || 0) > MAX_BODY_BYTES) return send(res, 413, { ok: false, error: 'too_large' });
    let body;
    try { body = await readBody(req); } catch (e) { return send(res, e.status || 400, { ok: false, error: e.message }); }
    const v = validateSignup(body);
    if (!v.ok) return send(res, 400, { ok: false, error: v.error });
    if (v.honeypot) return send(res, 200, { ok: true });
    try {
      const store = await getStore();
      await store.add(v.doc);
      return send(res, 200, { ok: true });
    } catch {
      return send(res, 500, { ok: false, error: 'server_error' });
    }
  };
}
