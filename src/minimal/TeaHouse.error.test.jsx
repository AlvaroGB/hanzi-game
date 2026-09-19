/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { friendlyTeaHouseError } from './TeaHouse.jsx';

describe('friendlyTeaHouseError', () => {
  it('never echoes raw API status lines', () => {
    const view = friendlyTeaHouseError('API 500');
    expect(view.title).not.toMatch(/API 500/);
    expect(view.body).not.toMatch(/API 500/);
    expect(view.action).toBe('retry');
  });

  it('maps timeout, busy, empty, and paywall to a next step', () => {
    expect(friendlyTeaHouseError('Yun took too long to reply').action).toBe('retry');
    expect(friendlyTeaHouseError('Yun is busy — wait a moment and try again').title).toMatch(/breath/);
    expect(friendlyTeaHouseError('Yun sent an empty reply').title).toMatch(/come through/);
    const paywall = friendlyTeaHouseError('Tea House is a Pro feature — sign in and start your free trial to chat with Yun.');
    expect(paywall.action).toBe('upgrade');
    expect(paywall.title).toMatch(/Pro/);
  });

  it('falls back to a retryable generic when the server dumps an unknown error', () => {
    const view = friendlyTeaHouseError('Missing STRIPE_SECRET_KEY');
    expect(view.action).toBe('retry');
    expect(`${view.title} ${view.body}`).not.toMatch(/STRIPE_SECRET_KEY/);
  });
});
