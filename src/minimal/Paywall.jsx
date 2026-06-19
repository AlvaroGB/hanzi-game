import { useState } from 'react';
import { useViewport } from './useViewport.js';
import { PRO_PRICES, TRIAL_DAYS } from './plan.js';

// Pro upgrade surface. Shown when a not-Pro user opens a Pro feature (pass
// `feature`) or as an upgrade sheet from Settings (no `feature`).
//
// Two CTAs depending on sign-in state:
//   • Guest → "Start your 7-day free trial" = sign in. A new account lands in
//     the trial automatically (no card), so signing in IS starting it.
//   • Signed-in but not Pro (trial spent) → pick Monthly/Annual and subscribe
//     via Stripe Checkout.

const PRO_PERKS = [
  { glyph: '茶', title: 'Tea House', body: 'Unlimited chat with Yun — your patient Chinese friend.' },
  { glyph: '花', title: 'Sentence Bloom', body: 'Grow sentences from your own words, again and again.' },
  { glyph: '级', title: 'HSK 2 & 3', body: 'Every word, drill and tale across HSK 1–3, not just the basics.' },
  { glyph: '∞', title: 'Everything, always', body: 'New features as they land. One simple subscription.' },
];

export default function Paywall({
  feature, onClose, onStartTrial, onSubscribe, busy = false, user, error,
}) {
  const { isDesktop } = useViewport();
  const [interval, setInterval] = useState('annual'); // nudge toward annual

  const heading = feature === 'teahouse' ? 'Tea House is a Pro feature'
    : feature === 'bloom' ? 'Sentence Bloom is a Pro feature'
    : feature && feature.startsWith('hsk') ? 'Higher HSK levels are Pro'
    : 'Go Pro';

  const price = PRO_PRICES[interval];

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)', display: 'flex',
        alignItems: isDesktop ? 'center' : 'flex-end', justifyContent: 'center',
        zIndex: 30, animation: 'mn-fade-up 200ms ease-out', padding: isDesktop ? 24 : 0,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          background: 'var(--mn-surface)', width: '100%', maxWidth: 460, margin: '0 auto',
          borderTopLeftRadius: isDesktop ? 22 : 28, borderTopRightRadius: isDesktop ? 22 : 28,
          borderBottomLeftRadius: isDesktop ? 22 : 0, borderBottomRightRadius: isDesktop ? 22 : 0,
          padding: isDesktop ? '28px 28px 24px' : '12px 22px 28px',
          maxHeight: isDesktop ? '88vh' : '92vh', overflowY: 'auto',
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
          boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
        }}
      >
        {!isDesktop && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <div style={{ width: 36, height: 5, borderRadius: 3, background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
          </div>
        )}

        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div className="mn-hanzi" style={{
            width: 60, height: 60, borderRadius: 16, margin: '0 auto 14px',
            background: 'linear-gradient(135deg, var(--mn-tint), color-mix(in oklab, var(--mn-tint) 60%, #bf5af2))',
            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 30, fontWeight: 400,
          }}>侠</div>
          <div className="mn-title-1" style={{ marginBottom: 4 }}>{heading}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>
            {user
              ? 'Unlock the full Hanzi Samurai with Pro.'
              : `Try everything free for ${TRIAL_DAYS} days.`}
          </div>
        </div>

        <div className="mn-list" style={{ marginBottom: 20 }}>
          {PRO_PERKS.map(p => (
            <div key={p.title} className="mn-row">
              <div className="mn-hanzi" style={{
                width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
                color: 'var(--mn-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 19, fontWeight: 500,
              }}>{p.glyph}</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{p.title}</div>
                <div className="mn-caption" style={{ marginTop: 1 }}>{p.body}</div>
              </div>
            </div>
          ))}
        </div>

        {user ? (
          // Signed in, trial spent → choose a plan and subscribe.
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
              {['annual', 'monthly'].map(key => {
                const p = PRO_PRICES[key];
                const selected = interval === key;
                return (
                  <button
                    key={key}
                    onClick={() => setInterval(key)}
                    aria-pressed={selected}
                    className="mn-card"
                    style={{
                      flex: 1, textAlign: 'left', padding: '12px 14px', position: 'relative',
                      cursor: 'pointer',
                      borderColor: selected ? 'var(--mn-tint)' : undefined,
                      boxShadow: selected ? '0 0 0 1px var(--mn-tint)' : undefined,
                    }}
                  >
                    {p.badge && (
                      <span className="mn-pill" style={{
                        position: 'absolute', top: -10, right: 10, fontSize: 11, height: 20, padding: '0 8px',
                        background: 'var(--mn-tint)', color: '#fff', fontWeight: 600,
                      }}>{p.badge}</span>
                    )}
                    <div style={{ fontSize: 13, color: 'var(--mn-text-2)', fontWeight: 600 }}>{p.label}</div>
                    <div style={{ fontSize: 19, fontWeight: 700, marginTop: 2 }}>
                      {p.amount}<span style={{ fontSize: 13, fontWeight: 500, color: 'var(--mn-text-2)' }}>{p.cadence}</span>
                    </div>
                    {p.sub && <div className="mn-caption" style={{ marginTop: 2, fontSize: 11 }}>{p.sub}</div>}
                  </button>
                );
              })}
            </div>

            <button
              className="mn-cta"
              onClick={() => onSubscribe?.(interval)}
              disabled={busy}
              aria-busy={busy}
              style={{ opacity: busy ? 0.6 : 1 }}
            >
              {busy ? 'Opening checkout…' : `Subscribe — ${price.amount}${price.cadence}`}
            </button>
            <div className="mn-caption" style={{ textAlign: 'center', marginTop: 10 }}>
              Cancel anytime · billed in your local currency
            </div>
          </>
        ) : (
          // Guest → signing in starts the free trial (no card).
          <>
            <button
              className="mn-cta"
              onClick={onStartTrial}
              disabled={busy}
              aria-busy={busy}
              style={{ opacity: busy ? 0.6 : 1 }}
            >
              {busy ? 'Starting…' : `Start your ${TRIAL_DAYS}-day free trial`}
            </button>
            <div className="mn-caption" style={{ textAlign: 'center', marginTop: 10 }}>
              No card needed. After the trial, {PRO_PRICES.monthly.amount}/mo or {PRO_PRICES.annual.amount}/yr — cancel anytime.
            </div>
          </>
        )}

        <div aria-live="polite">
          {error && (
            <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-danger)', textAlign: 'center' }}>
              {error}
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          className="mn-callout"
          style={{ display: 'block', width: '100%', textAlign: 'center', color: 'var(--mn-text-2)', padding: 12, marginTop: 6 }}
        >
          {feature ? 'Maybe later' : 'Close'}
        </button>
      </div>
    </div>
  );
}
