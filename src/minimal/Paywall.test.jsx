/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

import Paywall from './Paywall.jsx';
import { CHECKOUT_UNAVAILABLE_COPY } from './checkout.js';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
});

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(node); });
  return container;
}

describe('Paywall Stripe CTA', () => {
  it('offers Stripe checkout to a signed-in user and hides Ko-fi until checkout fails', () => {
    const onSubscribe = vi.fn();
    const c = mount(
      <Paywall user={{ email: 'a@b.c' }} onSubscribe={onSubscribe} onClose={vi.fn()} />,
    );
    const annual = c.querySelector('[data-testid="paywall-stripe-annual"]');
    expect(annual.style.minHeight === '44px' || annual.style.height === '44px').toBe(true);
    expect(c.querySelector('[data-testid="paywall-stripe-monthly"]').textContent).toMatch(/Stripe/);
    expect(c.querySelector('[data-testid="paywall-kofi-fallback"]')).toBeNull();
    expect(c.textContent).not.toMatch(/Join the monthly membership on Ko-fi/);
    act(() => { c.querySelector('[data-testid="paywall-stripe-monthly"]').click(); });
    expect(onSubscribe).toHaveBeenCalledWith('monthly');
    act(() => { c.querySelector('[data-testid="paywall-stripe-annual"]').click(); });
    expect(onSubscribe).toHaveBeenCalledWith('annual');
  });

  it('shows Ko-fi only as an explicit fallback after checkout is unavailable', () => {
    const c = mount(
      <Paywall
        user={{ email: 'a@b.c' }}
        onSubscribe={vi.fn()}
        onClose={vi.fn()}
        error={CHECKOUT_UNAVAILABLE_COPY}
      />,
    );
    const kofi = c.querySelector('[data-testid="paywall-kofi-fallback"]');
    expect(kofi).toBeTruthy();
    expect(kofi.textContent).toMatch(/Ko-fi/);
    expect(kofi.querySelector('a[href*="ko-fi.com"]')).toBeTruthy();
  });

  it('keeps guest trial copy on Stripe, not Ko-fi', () => {
    const c = mount(
      <Paywall onStartTrial={vi.fn()} onClose={vi.fn()} />,
    );
    expect(c.textContent).toMatch(/7-day free trial/);
    expect(c.textContent).toMatch(/Stripe/);
    expect(c.textContent).not.toMatch(/Ko-fi/);
  });
});
