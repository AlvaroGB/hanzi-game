/* eslint-env node */
import { describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import { createWaitlistHandler, validateSignup } from './waitlist.js';

function call(handler, { method = 'POST', body, raw } = {}) {
  const payload = raw ?? (body === undefined ? '' : JSON.stringify(body));
  const req = Object.assign(Readable.from([payload]), { method, headers: {} });
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b ? JSON.parse(b) : null; } };
  return handler(req, res).then(() => res);
}

describe('validateSignup', () => {
  it('normalizes a valid signup to the exact stored shape', () => {
    expect(validateSignup({ email: '  Ana@Example.COM ', consent: true, lang: 'en' }))
      .toEqual({ ok: true, doc: { email: 'ana@example.com', consent: true, lang: 'en', source: 'duomian.app' } });
  });
  it('rejects bad email, long email and missing consent', () => {
    expect(validateSignup({ email: 'nope', consent: true }).ok).toBe(false);
    expect(validateSignup({ email: `${'a'.repeat(250)}@x.io`, consent: true }).ok).toBe(false);
    expect(validateSignup({ email: 'a@b.co', consent: 'true' }).error).toBe('consent_required');
    expect(validateSignup({ email: 'a@b.co' }).error).toBe('consent_required');
  });
});

describe('waitlist handler', () => {
  const setup = () => { const add = vi.fn().mockResolvedValue({}); return { add, h: createWaitlistHandler(async () => ({ add })) }; };

  it('stores a valid signup once and returns only {ok:true}', async () => {
    const { add, h } = setup();
    const res = await call(h, { body: { email: 'A@b.co', consent: true, lang: 'en' } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(add).toHaveBeenCalledWith({ email: 'a@b.co', consent: true, lang: 'en', source: 'duomian.app' });
  });
  it('refuses GET and never touches the store', async () => {
    const { add, h } = setup();
    expect((await call(h, { method: 'GET' })).statusCode).toBe(405);
    expect(add).not.toHaveBeenCalled();
  });
  it('rejects invalid shape, oversize bodies and bad JSON without writing', async () => {
    const { add, h } = setup();
    expect((await call(h, { body: { email: 'x', consent: true } })).statusCode).toBe(400);
    expect((await call(h, { body: { email: 'a@b.co', consent: false } })).statusCode).toBe(400);
    expect((await call(h, { raw: JSON.stringify({ email: 'a@b.co', consent: true, pad: 'x'.repeat(3000) }) })).statusCode).toBe(413);
    expect((await call(h, { raw: '{nope' })).statusCode).toBe(400);
    expect(add).not.toHaveBeenCalled();
  });
  it('silently accepts honeypot hits without writing', async () => {
    const { add, h } = setup();
    const res = await call(h, { body: { email: 'a@b.co', consent: true, website: 'spam' } });
    expect(res.statusCode).toBe(200);
    expect(add).not.toHaveBeenCalled();
  });
});
