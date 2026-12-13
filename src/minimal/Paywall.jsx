import { useViewport } from './useViewport.js';
import { KOFI_URL, PRO_PRICES, TRIAL_DAYS } from './plan.js';
import { CHECKOUT_UNAVAILABLE_COPY } from './checkout.js';

// Pro upgrade surface. Shown when a not-Pro user opens a Pro feature (pass
// `feature`) or as an upgrade sheet from Settings (no `feature`).
//
//   • Guest → "Start your 7-day free trial" = sign in. A new account lands in
//     the trial automatically (no card).
//   • Signed-in but not Pro (trial spent) → Stripe Checkout. Ko-fi is only
//     offered if checkout 503s (no live keys / this build has no billing API).

const PRO_PERKS = [
  { glyph: '茶', title: 'Tea House', body: 'Unlimited chat with Yun — your patient Chinese friend.' },
  { glyph: '花', title: 'Sentence Bloom', body: 'Grow sentences from your own words, again and again.' },
  { glyph: '级', title: 'HSK 2 & 3', body: 'Every meaning, drill and tale across HSK 1–3, not just the basics.' },
  { glyph: '∞', title: 'Everything, always', body: 'New features as they land. One simple subscription.' },
];

function checkoutFallback(error) {
  const msg = String(error || '');
  return msg === CHECKOUT_UNAVAILABLE_COPY
    || /STRIPE_SECRET_KEY|isn't available|isn’t available/i.test(msg);
}

export default function Paywall({
  feature, onClose, onStartTrial, onSubscribe, busy = false, user, error,
}) {
  const { isDesktop } = useViewport();
  const monthly = PRO_PRICES.monthly;
  const annual = PRO_PRICES.annual;
  const showKofi = checkoutFallback(error);

  const heading = feature === 'teahouse' ? 'Tea House is a Pro feature'
    : feature === 'bloom' ? 'Sentence Bloom is a Pro feature'
    : feature && feature.startsWith('hsk') ? 'Higher HSK levels are Pro'
    : 'Go Pro';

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
        className={`mn-card-lg${isDesktop ? '' : ' mn-sheet'}`}
        style={{
          background: 'var(--mn-surface)', width: '100%', maxWidth: 460, margin: '0 auto',
          borderTopLeftRadius: isDesktop ? 22 : 28, borderTopRightRadius: isDesktop ? 22 : 28,
          borderBottomLeftRadius: isDesktop ? 22 : 0, borderBottomRightRadius: isDesktop ? 22 : 0,
          padding: isDesktop ? '28px 28px 24px' : undefined,
          maxHeight: isDesktop ? '88vh' : undefined, overflowY: isDesktop ? 'auto' : undefined,
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
          boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
        }}
      >
        {!isDesktop && (
          <div className="mn-sheet-chrome" style={{ position: 'relative', paddingLeft: 22, paddingRight: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: 36, height: 5, borderRadius: 3, background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
            </div>
            <button
              type="button"
              className="mn-sheet-close mn-pressable"
              onClick={onClose}
              aria-label="Close"
              style={{ position: 'absolute', right: 16, top: 8 }}
            >✕</button>
          </div>
        )}

        <div className={isDesktop ? undefined : 'mn-sheet-body'} style={isDesktop ? undefined : { paddingLeft: 22, paddingRight: 22 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div className="mn-hanzi" style={{
            width: 60, height: 60, borderRadius: 16, margin: '0 auto 14px',
            background: 'linear-gradient(135deg, var(--mn-tint), color-mix(in oklab, var(--mn-tint) 60%, #bf5af2))',
            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 23, fontWeight: 500,
          }}>多面</div>
          <div className="mn-title-1" style={{ marginBottom: 4 }}>{heading}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>
            {user
              ? 'Unlock the full DuōMiàn 多面 with Pro.'
              : `Try everything free for ${TRIAL_DAYS} days.`}
          </div>
          <div className="mn-caption" style={{ marginTop: 8 }}>
            <span style={{ fontSize: 18, fontWeight: 600, color: 'var(--mn-text)' }}>{monthly.amount}</span>
            <span style={{ color: 'var(--mn-text-2)' }}>{monthly.cadence}</span>
            <span style={{ color: 'var(--mn-text-3)' }}> · or {PRO_PRICES.annual.amount}/yr</span>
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
          <>
            <button
              className="mn-cta"
              onClick={() => onSubscribe?.('monthly')}
              disabled={busy}
              aria-busy={busy}
              data-testid="paywall-stripe-monthly"
              style={{ opacity: busy ? 0.6 : 1 }}
            >
              {busy ? 'Starting…' : `Continue with Stripe · ${monthly.amount}/mo`}
            </button>
            <button
              type="button"
              className="mn-pressable"
              onClick={() => onSubscribe?.('annual')}
              disabled={busy}
              data-testid="paywall-stripe-annual"
              style={{
                display: 'block', width: '100%', marginTop: 8, height: 44, minHeight: 44,
                borderRadius: 12, fontSize: 14, fontWeight: 650,
                background: 'var(--mn-surface-2)', color: 'var(--mn-text)',
                border: '0.5px solid var(--mn-divider)',
                opacity: busy ? 0.6 : 1,
              }}
            >
              {annual.amount}/year · save 36%
            </button>
            <div className="mn-caption" style={{ textAlign: 'center', marginTop: 10 }}>
              Pay with card. Pro unlocks as soon as Stripe confirms.
            </div>
            {showKofi && (
              <div className="mn-callout" style={{ marginTop: 12, padding: '12px 14px' }} data-testid="paywall-kofi-fallback">
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Card checkout isn’t live yet</div>
                <div className="mn-caption" style={{ lineHeight: 1.5, marginBottom: 10 }}>
                  You can join on Ko-fi{user?.email ? <> using <strong>{user.email}</strong></> : ' with the email you signed in with'}
                  {' '}as a fallback. I’ll unlock Pro within 24 hours.
                </div>
                <a
                  className="mn-cta"
                  href={KOFI_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  Join on Ko-fi instead
                </a>
              </div>
            )}
          </>
        ) : (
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
              No card needed. After the trial, keep Pro with Stripe ({monthly.amount}/mo).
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
          type="button"
          onClick={onClose}
          className="mn-callout"
          style={{ display: 'block', width: '100%', textAlign: 'center', color: 'var(--mn-text-2)', padding: 12, marginTop: 6 }}
        >
          {feature ? 'Maybe later' : 'Close'}
        </button>
        </div>
      </div>
    </div>
  );
}
